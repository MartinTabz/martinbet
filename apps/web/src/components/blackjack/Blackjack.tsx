'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { Hand, Plus, ShieldCheck, Split, X } from 'lucide-react';
import {
  MAX_BET,
  MIN_BET,
  handLabel,
  handValue,
  isBlackjack,
  martins,
  parseMartin,
  randomClientSeed,
  toInput,
  type BjAction,
  type BjEvent,
  type BjGame,
  type BjHand,
  type BjResponse,
  type BjState,
  type Card,
} from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { holdMoney, setBalance, useGame } from '@/lib/game/store';
import { play } from '@/lib/sound';
import { Amount, Coin } from '@/components/ui/Coin';
import { PlayingCard } from './PlayingCard';

const BET_KEY = 'mb:bj-bet';
const STEP_MS = 420;

/** What is on the table right now (it trails the server state while cards are being dealt). */
interface Table {
  hands: BjHand[];
  dealer: (Card | null)[];
  active: number;
}

const CHIPS = [
  { value: 1, color: '#f3f3f5', ink: '#1b1c22' },
  { value: 5, color: '#d8343c', ink: '#fff' },
  { value: 10, color: '#2f6fe0', ink: '#fff' },
  { value: 25, color: '#1f9d5a', ink: '#fff' },
  { value: 100, color: '#26272d', ink: '#fff' },
  { value: 500, color: '#7b3fe4', ink: '#fff' },
];

/** The buttons are off while cards are moving. */
const NO_ACTIONS: BjGame['actions'] = { hit: false, stand: false, double: false, split: false, insurance: false };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Blackjack() {
  const status = useGame((s) => s.status);
  const balance = useGame((s) => s.balance);
  const pushToast = useGame((s) => s.pushToast);

  const [game, setGame] = useState<BjGame | null>(null);
  const [table, setTable] = useState<Table | null>(null);
  const [animating, setAnimating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('10');
  const tableRef = useRef<Table | null>(null);
  tableRef.current = table;
  const gameRef = useRef<BjGame | null>(null);
  gameRef.current = game;
  /** A move is on its way or its cards are being dealt: what it brings is newer than any reload. */
  const working = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    try {
      setInput(localStorage.getItem(BET_KEY) ?? '10');
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(BET_KEY, input);
    } catch {}
  }, [input]);

  /** Loads the running game from the server. It may know one we do not, or have finished ours (another tab, a lost answer). */
  const resync = useCallback(async () => {
    if (working.current) return;
    try {
      const st = await request<BjState>('bj:state');
      if (working.current) return;
      if (st.game) {
        setGame(st.game);
        setTable({ hands: st.game.hands, dealer: st.game.dealer, active: st.game.active });
      } else if (gameRef.current && gameRef.current.phase !== 'finished') {
        setGame(null);
        setTable(null);
        pushToast({ kind: 'info', text: 'Hra mezitím skončila. Výsledek najdeš v profilu.' });
      }
    } catch {
      // Tried again after a reconnect.
    }
  }, [pushToast]);
  useEffect(() => {
    if (status === 'online') void resync();
  }, [status, resync]);

  const amount = parseMartin(input);
  const validAmount = amount !== null && amount >= MIN_BET && amount <= MAX_BET;
  const inGame = game !== null && game.phase !== 'finished';
  const locked = busy || animating;
  const setCents = (c: number) => setInput(toInput(Math.max(0, Math.min(MAX_BET, Math.floor(c)))));

  /** Plays the server's events one by one onto the table, then shows the final state and the win. */
  async function animate(res: BjResponse, base: Table, showWin: () => void) {
    setAnimating(true);
    let t: Table = { hands: base.hands.map((h) => ({ ...h, cards: [...h.cards] })), dealer: [...base.dealer], active: base.active };
    for (const e of res.events) {
      if (!alive.current) break;
      t = applyEvent(t, e, res.game);
      setTable(t);
      if (e.type === 'reveal') play('cardflip');
      else if (e.type === 'split') play('chipstack');
      else play('deal', { rate: 0.95 + Math.random() * 0.1 });
      await sleep(e.type === 'split' ? 260 : STEP_MS);
    }
    showWin();
    if (!alive.current) return; // the player has left the page
    setGame(res.game);
    setTable({ hands: res.game.hands, dealer: res.game.dealer, active: res.game.active });
    if (res.game.phase === 'finished') outcomeSound(res.game);
    setAnimating(false);
  }

  /** Makes a move that costs `stake`, then deals its cards onto the table that `prepare` returns. */
  async function send(stake: number, move: () => Promise<BjResponse>, prepare: (res: BjResponse) => Table) {
    working.current = true;
    setBusy(true);
    const release = holdMoney(stake);
    let showWin = () => {};
    try {
      const res = await move();
      if (typeof res.balance === 'number') {
        // The server has taken the stake and maybe paid the hand already; the win stays hidden until the last card.
        if (res.game.phase === 'finished') showWin = holdMoney(res.game.payout);
        release();
        setBalance(res.balance);
      }
      const base = prepare(res);
      setBusy(false);
      await animate(res, base, showWin);
      working.current = false;
    } catch (e) {
      pushToast({ kind: 'error', text: (e as Error).message });
      setBusy(false);
      working.current = false;
      void resync();
    } finally {
      release();
      showWin();
    }
  }

  async function deal() {
    if (locked || working.current) return;
    if (!validAmount || amount === null) {
      pushToast({ kind: 'error', text: 'Zadej sázku od 1 do 100 000 Martinů.' });
      return;
    }
    if (amount > balance) {
      pushToast({ kind: 'error', text: 'Nemáš dost Martinů. Dobij si je ve Vkladu.' });
      return;
    }
    play('chipstack');
    await send(
      amount,
      () => request<BjResponse>('bj:start', { bet: amount, clientSeed: randomClientSeed() }),
      (res) => {
        const empty: Table = { hands: [{ cards: [], bet: amount, doubled: false, splitAces: false, done: false }], dealer: [], active: 0 };
        setGame({ ...res.game, phase: 'player', actions: NO_ACTIONS });
        setTable(empty);
        return empty;
      },
    );
  }

  async function act(action: BjAction) {
    if (locked || working.current || !game) return;
    const extra = action === 'double' || action === 'split' ? game.hands[game.active]!.bet : action === 'insurance' ? Math.floor(game.bet / 2) : 0;
    if (extra > balance) {
      pushToast({ kind: 'error', text: 'Na tohle nemáš dost Martinů.' });
      return;
    }
    play(extra > 0 ? 'chipstack' : 'click');
    const base = tableRef.current ?? { hands: game.hands, dealer: game.dealer, active: game.active };
    await send(
      extra,
      () => request<BjResponse>('bj:action', { action }),
      () => {
        setGame((g) => g && { ...g, actions: NO_ACTIONS });
        return base;
      },
    );
  }

  const a = game?.actions;
  const finished = game?.phase === 'finished' && !animating;
  const net = finished && game ? game.payout - game.totalBet : 0;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Blackjack</h1>
        <Link
          href={finished && game ? `/ferovost?blackjack=${game.id}` : '/ferovost'}
          className="flex items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-gold"
        >
          <ShieldCheck className="size-4" aria-hidden />
          {finished && game ? `Ověřit hru #${game.id}` : 'Férovost'}
        </Link>
      </header>

      <section className="card overflow-hidden" aria-label="Blackjack">
        {/* Table */}
        <div className="bj-table relative flex min-h-[25rem] flex-col justify-between overflow-hidden px-3 py-5 sm:min-h-[31rem] sm:px-6 sm:py-7">
          <div className="pointer-events-none absolute inset-x-[6%] inset-y-[10%] rounded-[50%] border border-line" aria-hidden />
          <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center gap-1.5" aria-hidden>
            <span className="bg-raised/60 px-6 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-dim [clip-path:polygon(4%_0,96%_0,100%_50%,96%_100%,4%_100%,0_50%)] sm:text-[11px]">
              Blackjack vyplácí 3 : 2
            </span>
            <span className="bg-raised/40 px-5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-dim [clip-path:polygon(0_0,100%_0,94%_100%,6%_100%)] sm:text-[11px]">
              Pojištění vyplácí 2 : 1
            </span>
          </div>
          <Shoe />

          {/* Dealer */}
          <div className="relative z-10 flex min-h-[calc(var(--bj-w)*1.4+1.75rem)] flex-col items-center gap-2">
            {table && table.dealer.length > 0 && (
              <>
                <Cards cards={table.dealer} from="dealer" keyPrefix="d" />
                <ValuePill cards={table.dealer.filter(Boolean) as Card[]} hidden={table.dealer.includes(null)} label="Dealer" />
              </>
            )}
          </div>

          {/* Result / insurance */}
          <div className="pointer-events-none absolute inset-x-0 top-1/2 z-20 flex -translate-y-1/2 justify-center px-4">
            {finished && game && <ResultBanner game={game} net={net} />}
            {game?.phase === 'insurance' && !animating && a?.insurance && (
              <div className="pointer-events-auto rounded-2xl border border-gold/50 bg-panel/95 px-5 py-4 text-center shadow-2xl motion-safe:animate-pop">
                <p className="text-sm font-bold">Dealer ukazuje eso. Pojistit se?</p>
                <p className="mt-0.5 text-xs text-muted">Pojištění stojí {martins(Math.floor(game.bet / 2))} a vyplácí 2 : 1.</p>
                <div className="mt-3 flex justify-center gap-2">
                  <button onClick={() => act('insurance')} disabled={locked} className="btn-gold rounded-lg px-4 py-2 text-sm">
                    Pojistit
                  </button>
                  <button onClick={() => act('noInsurance')} disabled={locked} className="btn-ghost rounded-lg px-4 py-2 text-sm">
                    Bez pojištění
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Player */}
          <div className="relative z-10 flex min-h-[calc(var(--bj-w)*1.4+1.75rem)] items-end justify-center gap-6 sm:gap-14">
            {table?.hands.map((h, i) =>
              h.cards.length > 0 ? (
                <div
                  key={i}
                  className={clsx(
                    'flex flex-col items-center gap-2 transition-opacity',
                    table.hands.length > 1 && inGame && i !== table.active && 'opacity-60',
                  )}
                >
                  <ValuePill cards={h.cards} result={finished ? h.result : undefined} active={table.hands.length > 1 && inGame && i === table.active} />
                  <Cards cards={h.cards} from="player" keyPrefix={`p${i}`} />
                  <span className="flex items-center gap-1 text-xs font-bold text-muted">
                    <Coin className="size-3.5" />
                    {martins(h.bet)}
                    {h.doubled && <span className="text-gold">· 2×</span>}
                  </span>
                </div>
              ) : null,
            )}
            {!table && <p className="pb-6 text-sm font-semibold text-dim">Vsaď a rozdej karty.</p>}
          </div>
        </div>

        {/* Controls */}
        <div className="space-y-3 border-t border-line bg-bg/50 p-3 sm:p-4">
          <div className="grid grid-cols-4 gap-2">
            <ActionButton label="Zdvojit" icon={<span className="text-sm font-extrabold text-gold">2×</span>} enabled={!!a?.double && !locked} onClick={() => act('double')} />
            <ActionButton label="Karta" icon={<Plus className="size-4" />} enabled={!!a?.hit && !locked} onClick={() => act('hit')} />
            <ActionButton label="Stát" icon={<Hand className="size-4" />} enabled={!!a?.stand && !locked} onClick={() => act('stand')} />
            <ActionButton label="Rozdělit" icon={<Split className="size-4" />} enabled={!!a?.split && !locked} onClick={() => act('split')} />
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className={clsx('flex items-center justify-center gap-1.5 sm:gap-2', inGame && 'pointer-events-none opacity-50')}>
              {CHIPS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => {
                    setCents((amount ?? 0) + c.value * 100);
                    play('click');
                  }}
                  aria-label={`Přidat ${c.value}`}
                  className="grid size-10 place-items-center rounded-full text-[11px] font-extrabold shadow-[0_3px_0_rgb(0_0_0/0.45)] transition-transform hover:-translate-y-0.5 active:translate-y-0 sm:size-11"
                  style={{
                    background: `radial-gradient(circle, ${c.color} 52%, transparent 53%), repeating-conic-gradient(${c.color} 0 22.5deg, #ffffffd0 22.5deg 45deg)`,
                    color: c.ink,
                  }}
                >
                  <span className="grid size-[70%] place-items-center rounded-full border border-dashed border-current/40">{c.value}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-1 items-center gap-2">
              <label className={clsx('flex h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-bg pl-3 pr-1 focus-within:border-gold/60', inGame && 'opacity-60')}>
                <Coin className="size-5" />
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value.replace(/[^\d,.\s]/g, ''))}
                  onFocus={(e) => e.currentTarget.select()}
                  disabled={inGame}
                  inputMode="decimal"
                  aria-label="Výše sázky v Martinech"
                  className={clsx('min-w-0 flex-1 bg-transparent text-base font-bold tabular-nums caret-gold outline-none', !validAmount && input && 'text-red-hi')}
                />
                <button type="button" disabled={inGame} onClick={() => { setCents((amount ?? 0) / 2); play('click'); }} className="btn-ghost h-9 w-10 rounded-lg text-sm">½</button>
                <button type="button" disabled={inGame} onClick={() => { setCents((amount ?? 0) * 2); play('click'); }} className="btn-ghost h-9 w-10 rounded-lg text-sm">2×</button>
                <button type="button" disabled={inGame} onClick={() => { setInput(''); play('ui'); }} className="grid h-9 w-8 place-items-center rounded-lg text-muted hover:text-fg disabled:opacity-40" aria-label="Vymazat sázku">
                  <X className="size-4" />
                </button>
              </label>
              <button onClick={deal} disabled={inGame || locked || status !== 'online'} className="btn-gold h-12 shrink-0 rounded-xl px-6 text-base sm:px-10">
                {busy && !inGame ? 'Rozdávám…' : 'Rozdat'}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function applyEvent(t: Table, e: BjEvent, final: BjGame): Table {
  const hands = t.hands.map((h) => ({ ...h, cards: [...h.cards] }));
  const dealer = [...t.dealer];
  switch (e.type) {
    case 'player':
      hands[e.hand] ??= { cards: [], bet: final.hands[e.hand]?.bet ?? 0, doubled: false, splitAces: false, done: false };
      hands[e.hand]!.cards.push(e.card);
      if (final.hands[e.hand]) hands[e.hand]!.bet = final.hands[e.hand]!.bet;
      return { hands, dealer, active: e.hand };
    case 'dealer':
      dealer.push(e.card);
      return { hands, dealer, active: t.active };
    case 'hole':
      dealer.push(null);
      return { hands, dealer, active: t.active };
    case 'reveal':
      dealer[1] = e.card;
      return { hands, dealer, active: t.active };
    case 'split': {
      const [c1, c2] = hands[0]!.cards;
      const bet = final.hands[0]?.bet ?? hands[0]!.bet;
      return {
        hands: [
          { ...hands[0]!, cards: [c1!], bet },
          { cards: [c2!], bet: final.hands[1]?.bet ?? bet, doubled: false, splitAces: false, done: false },
        ],
        dealer,
        active: 0,
      };
    }
  }
}

function outcomeSound(g: BjGame) {
  if (g.hands.some((h) => h.result === 'blackjack')) play('blackjack');
  else if (g.payout > g.totalBet) play(g.payout >= g.totalBet * 3 ? 'bigwin' : 'win');
  else if (g.payout === g.totalBet && g.payout > 0) play('land');
  else play('lose');
}

function Cards({ cards, from, keyPrefix }: { cards: (Card | null)[]; from: 'player' | 'dealer'; keyPrefix: string }) {
  return (
    <div className="flex">
      {cards.map((c, i) => (
        <div key={`${keyPrefix}-${i}`} className="[&:not(:first-child)]:-ml-[calc(var(--bj-w)*0.55)]" style={{ transform: `translateY(${-i * 4}px)` }}>
          <PlayingCard card={c} from={from} />
        </div>
      ))}
    </div>
  );
}

function ValuePill({ cards, hidden, result, active, label }: { cards: Card[]; hidden?: boolean; result?: BjHand['result']; active?: boolean; label?: string }) {
  if (cards.length === 0) return null;
  const bust = handValue(cards).total > 21;
  const tone =
    result === 'blackjack'
      ? 'border-gold bg-gold text-on-gold'
      : result === 'win'
        ? 'border-green bg-green text-white'
        : result === 'push'
          ? 'border-muted bg-raised text-fg'
          : result === 'lose' || result === 'bust' || bust
            ? 'border-red bg-red text-white'
            : active
              ? 'border-gold bg-raised text-gold-hi'
              : 'border-line bg-raised text-fg';
  const text = isBlackjack(cards) && !hidden ? 'Blackjack' : handLabel(cards);
  return (
    <span className={clsx('flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold tabular-nums shadow-lg transition-colors duration-300', tone)}>
      {label && <span className="font-bold opacity-70">{label}</span>}
      {text}
    </span>
  );
}

function ResultBanner({ game, net }: { game: BjGame; net: number }) {
  const bj = game.hands.some((h) => h.result === 'blackjack');
  const title = bj ? 'Blackjack!' : net > 0 ? 'Výhra' : net === 0 && game.payout > 0 ? 'Remíza' : 'Prohra';
  const tone = net > 0 ? 'border-gold text-gold-hi shadow-[0_0_60px_-10px_rgb(245_184_46/0.6)]' : net === 0 && game.payout > 0 ? 'border-line text-fg' : 'border-red/60 text-red-hi';
  return (
    <div className={clsx('rounded-2xl border-2 bg-panel/95 px-7 py-3.5 text-center motion-safe:animate-pop', tone)}>
      <p className="text-2xl font-extrabold sm:text-3xl">{title}</p>
      {game.payout > 0 && <Amount cents={game.payout} className="mt-1 justify-center text-base font-extrabold text-fg" coinClass="size-4" />}
      {game.insurance === 'taken' && (
        <p className="mt-1 text-xs font-semibold text-muted">{game.insurancePayout > 0 ? 'Pojištění vyplaceno' : 'Pojištění propadlo'}</p>
      )}
    </div>
  );
}

function ActionButton({ label, icon, enabled, onClick }: { label: string; icon: React.ReactNode; enabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!enabled}
      className="btn-ghost flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-xs disabled:opacity-35 sm:h-12 sm:flex-row sm:gap-2 sm:text-sm"
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function Shoe() {
  return (
    <div className="pointer-events-none absolute right-0 top-[18%] hidden h-28 w-14 sm:block" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="absolute right-0 h-24 w-12 rounded-l-lg border border-gold/40 bg-[linear-gradient(135deg,#2a2b31,#17181c)]"
          style={{ top: i * 3, right: -i * 3 }}
        />
      ))}
    </div>
  );
}
