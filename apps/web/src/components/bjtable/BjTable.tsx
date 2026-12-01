'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { Hand, Plus, ShieldCheck, Split, X } from 'lucide-react';
import {
  BJT_MAX_SEATS,
  MAX_BET,
  MIN_BET,
  bjtActions,
  bjtInsuranceCost,
  martins,
  parseMartin,
  toInput,
  type BjtAction,
  type BjtView,
  type Card,
} from '@martinbet/shared';
import { act, bet, insure, joinBjTable, sit, unseat, useBjTable } from '@/lib/game/bjtable';
import { serverNow, useGame } from '@/lib/game/store';
import { play } from '@/lib/sound';
import { Coin } from '@/components/ui/Coin';
import { Seat } from './Seat';
import { Cards, Seconds, TimerBar, ValuePill } from './parts';

const BET_KEY = 'mb:bjt-bet';

const CHIPS = [
  { value: 1, color: '#f3f3f5', ink: '#1b1c22' },
  { value: 5, color: '#d8343c', ink: '#fff' },
  { value: 10, color: '#2f6fe0', ink: '#fff' },
  { value: 25, color: '#1f9d5a', ink: '#fff' },
  { value: 100, color: '#26272d', ink: '#fff' },
  { value: 500, color: '#7b3fe4', ink: '#fff' },
];

/** Countdown beeps in the last 3 s of a timer that concerns me. */
function useCountdown(table: BjtView | null, meId: string | undefined) {
  const deadline = table?.deadline ?? null;
  const t = table;
  const concernsMe =
    !!t &&
    !!meId &&
    ((t.phase === 'betting' && t.seats.some((s) => s.user?.id === meId && s.bet === 0 && !s.leaving)) ||
      (t.phase === 'insurance' && t.seats.some((s) => s.user?.id === meId && s.insurance === 'offered')) ||
      (t.phase === 'playing' && !!t.turn && t.seats[t.turn.seat]?.user?.id === meId));
  useEffect(() => {
    if (!deadline || !concernsMe) return;
    const timers = [3, 2, 1].map((sec) => {
      const at = deadline - sec * 1000 - serverNow();
      return at > 0 ? setTimeout(() => play('count', { rate: sec === 1 ? 1.25 : 1 }), at) : null;
    });
    return () => timers.forEach((x) => x && clearTimeout(x));
  }, [deadline, concernsMe]);
}

export function BjTable() {
  const status = useGame((s) => s.status);
  const balance = useGame((s) => s.balance);
  const meId = useGame((s) => s.me?.id);
  const pushToast = useGame((s) => s.pushToast);
  const table = useBjTable((s) => s.table);
  const busy = useBjTable((s) => s.busy);

  const [input, setInput] = useState('10');
  /** Bet waiting for the next round (my seats are busy in the running one). */
  const [queued, setQueued] = useState<number | null>(null);

  useEffect(() => joinBjTable(), []);
  useCountdown(table, meId);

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

  const amount = parseMartin(input);
  const validAmount = amount !== null && amount >= MIN_BET && amount <= MAX_BET;
  const setCents = (c: number) => setInput(toInput(Math.max(0, Math.min(MAX_BET, Math.floor(c)))));

  const phase = table?.phase ?? 'idle';
  const seats = table?.seats ?? [];
  const mySeats = seats.filter((s) => s.user?.id === meId);
  const bettingOpen = phase === 'idle' || (phase === 'betting' && (table?.deadline ?? 0) > serverNow());
  const toBet = bettingOpen ? mySeats.filter((s) => s.bet === 0 && !s.leaving).map((s) => s.index) : [];
  const freeSeat = seats.find((s) => !s.user);
  const canSit = mySeats.length < BJT_MAX_SEATS;

  const turn = table?.turn ?? null;
  const turnSeat = turn ? seats[turn.seat] : undefined;
  const myTurn = phase === 'playing' && !!turn && !!table?.deadline && turnSeat?.user?.id === meId;
  const can = myTurn ? bjtActions(turnSeat!.hands[turn!.hand], turnSeat!.hands.length) : null;
  const myInsurance = phase === 'insurance' ? mySeats.filter((s) => s.insurance === 'offered') : [];

  function checkAmount(times = 1): number | null {
    if (!validAmount) {
      pushToast({ kind: 'error', text: 'Zadej sázku od 1 do 100 000 Martinů.' });
      return null;
    }
    if (amount * times > balance) {
      pushToast({ kind: 'error', text: 'Nemáš dost Martinů. Dobij si je ve Vkladu.' });
      return null;
    }
    return amount;
  }

  // A queued bet goes in as soon as the table is open for bets again.
  useEffect(() => {
    if (queued === null || !bettingOpen || toBet.length === 0) return;
    const a = queued;
    setQueued(null);
    void bet(toBet, a);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queued, bettingOpen, toBet.join()]);
  // Nothing to queue for once I have no seats.
  useEffect(() => {
    if (queued !== null && mySeats.length === 0) setQueued(null);
  }, [queued, mySeats.length]);

  const doAction = (a: BjtAction) => {
    if (!turn || !can?.[a] || busy) return;
    void act(turn.seat, a);
  };

  type Main = { label: React.ReactNode; onClick?: () => void; tone: 'gold' | 'ghost' | 'queued'; disabled?: boolean };
  let main: Main;
  if (status !== 'online' || !table) {
    main = { label: 'Připojuji…', tone: 'gold', disabled: true };
  } else if (mySeats.length === 0) {
    main = freeSeat
      ? { label: 'Sednout si ke stolu', tone: 'gold', onClick: () => void sit(freeSeat.index), disabled: busy }
      : { label: 'Stůl je plný', tone: 'ghost', disabled: true };
  } else if (toBet.length > 0) {
    main = {
      label: (
        <span className="flex flex-col items-center leading-tight">
          <span>Vsadit {validAmount ? martins(amount) : ''}</span>
          {toBet.length > 1 && <span className="text-xs font-bold opacity-75">na obě místa</span>}
        </span>
      ),
      tone: 'gold',
      onClick: () => {
        if (checkAmount(toBet.length) !== null) void bet(toBet, amount!);
      },
      disabled: busy,
    };
  } else if (myTurn) {
    main = { label: 'Jsi na tahu', tone: 'ghost', disabled: true };
  } else if (queued !== null) {
    main = {
      label: (
        <span className="flex flex-col items-center leading-tight">
          <span>Zrušit sázku</span>
          <span className="text-xs font-bold opacity-75">do dalšího kola · {martins(queued)}</span>
        </span>
      ),
      tone: 'queued',
      onClick: () => {
        setQueued(null);
        play('ui');
      },
    };
  } else if (phase === 'betting' || mySeats.some((s) => s.bet > 0 && phase !== 'settled')) {
    main = { label: phase === 'betting' ? 'Vsazeno · čeká se na ostatní' : 'Hraješ', tone: 'ghost', disabled: true };
  } else {
    main = {
      label: 'Vsadit do dalšího kola',
      tone: 'gold',
      onClick: () => {
        const a = checkAmount(mySeats.length);
        if (a === null) return;
        setQueued(a);
        play('chipstack', { volume: 0.6 });
      },
    };
  }

  // Keyboard: Space = main button, H/S/D/P = hit/stand/double/split.
  const keys = useRef({ main, doAction });
  keys.current = { main, doAction };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, [contenteditable]')) return;
      const k = keys.current;
      const map: Record<string, BjtAction> = { KeyH: 'hit', KeyS: 'stand', KeyD: 'double', KeyP: 'split' };
      if (map[e.code]) {
        k.doAction(map[e.code]!);
      } else if (e.code === 'Space' && !t.closest('button')) {
        e.preventDefault();
        if (!k.main.disabled) k.main.onClick?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const lastId = table?.phase === 'settled' ? table.roundId : table?.lastRoundId;

  return (
    <div className="space-y-3 [-webkit-tap-highlight-color:transparent] sm:space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Blackjack stůl</h1>
        <div className="flex shrink-0 items-center gap-3 text-xs font-semibold text-muted">
          {table?.roundId && <span className="hidden tabular-nums sm:inline">Kolo #{table.roundId}</span>}
          <Link
            href={lastId ? `/ferovost?bjstul=${lastId}` : '/ferovost'}
            className="flex items-center gap-1.5 rounded-md transition-colors hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
          >
            <ShieldCheck className="size-4" aria-hidden />
            {lastId ? (
              <>
                <span className="sm:hidden">#{lastId}</span>
                <span className="hidden sm:inline">Ověřit kolo #{lastId}</span>
              </>
            ) : (
              'Férovost'
            )}
          </Link>
        </div>
      </header>

      <section className="card overflow-hidden" aria-label="Blackjack stůl">
        {/* Felt */}
        <div className="bjt-felt relative flex min-h-[27rem] flex-col justify-between gap-4 px-2 pb-4 pt-5 sm:min-h-[33rem] sm:px-6 sm:pb-6">
          <div className="pointer-events-none absolute inset-x-[4%] -top-[30%] bottom-[18%] rounded-b-[50%] border-b border-line" aria-hidden />

          {/* Dealer */}
          <div className="relative z-10 flex min-h-[calc(50px*1.4+1.75rem)] flex-col items-center gap-2 sm:min-h-[calc(68px*1.4+1.75rem)] lg:min-h-[calc(76px*1.4+1.75rem)]">
            {table && table.dealer.length > 0 ? (
              <div className="bjt-dealer flex flex-col items-center gap-2">
                <Cards cards={table.dealer} from="dealer" keyPrefix={`d${table.roundId}`} />
                <span className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-dim">Dealer</span>
                  <ValuePill cards={table.dealer.filter(Boolean) as Card[]} hidden={table.dealer.includes(null)} />
                </span>
              </div>
            ) : (
              <p className="pt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-dim">Dealer</p>
            )}
          </div>

          {/* Status */}
          <div className="relative z-20 flex min-h-[4.5rem] flex-col items-center justify-center gap-2 px-2 text-center">
            <Status table={table} meId={meId} />
            {myInsurance.length > 0 && (
              <div className="w-full max-w-sm rounded-2xl border border-gold/50 bg-panel/95 px-4 py-3 shadow-2xl motion-safe:animate-pop">
                <p className="text-sm font-bold">Dealer ukazuje eso. Pojistit se?</p>
                <ul className="mt-2 space-y-2">
                  {myInsurance.map((s) => (
                    <li key={s.index} className="flex items-center justify-between gap-2">
                      <span className="text-left text-xs font-semibold text-muted">
                        {myInsurance.length > 1 || mySeats.length > 1 ? `Místo ${s.index + 1} · ` : ''}stojí {martins(bjtInsuranceCost(s.bet))}
                      </span>
                      <span className="flex gap-1.5">
                        <button onClick={() => void insure(s.index, true)} disabled={busy} className="btn-gold h-8 rounded-lg px-3 text-xs">
                          Pojistit
                        </button>
                        <button onClick={() => void insure(s.index, false)} disabled={busy} className="btn-ghost h-8 rounded-lg px-3 text-xs">
                          Ne
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Seats: left, middle, right – the outer ones sit a bit higher like around a round table. */}
          <div className="relative z-10 grid grid-cols-3 items-end gap-1.5 sm:gap-4">
            {seats.map((s) => (
              <div key={s.index} className={clsx(s.index !== 1 && 'sm:-translate-y-8')}>
                <Seat
                  seat={s}
                  table={table!}
                  meId={meId}
                  canSit={canSit && status === 'online'}
                  canBet={toBet.includes(s.index) && toBet.length > 1}
                  busy={busy}
                  onSit={() => void sit(s.index)}
                  onLeave={() => void unseat(s.index)}
                  onBet={() => {
                    if (checkAmount() !== null) void bet([s.index], amount!);
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Controls */}
        <div className="space-y-3 border-t border-line bg-bg/50 p-3 sm:p-4">
          <div className="grid grid-cols-4 gap-2">
            <ActionButton label="Zdvojit" hint="D" icon={<span className="text-sm font-extrabold text-gold">2×</span>} enabled={!!can?.double && !busy} onClick={() => doAction('double')} />
            <ActionButton label="Karta" hint="H" icon={<Plus className="size-4" />} enabled={!!can?.hit && !busy} onClick={() => doAction('hit')} />
            <ActionButton label="Stát" hint="S" icon={<Hand className="size-4" />} enabled={!!can?.stand && !busy} onClick={() => doAction('stand')} />
            <ActionButton label="Rozdělit" hint="P" icon={<Split className="size-4" />} enabled={!!can?.split && !busy} onClick={() => doAction('split')} />
          </div>
          {myTurn && table?.deadline && table.timerMs && <TimerBar deadline={table.deadline} total={table.timerMs} />}

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="flex items-center justify-center gap-1.5 sm:gap-2">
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

            <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
              <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-bg pl-3 pr-1 focus-within:border-gold/60">
                <Coin className="size-5" />
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value.replace(/[^\d,.\s]/g, ''))}
                  onFocus={(e) => e.currentTarget.select()}
                  inputMode="decimal"
                  aria-label="Výše sázky v Martinech"
                  className={clsx('min-w-0 flex-1 bg-transparent text-base font-bold tabular-nums caret-gold outline-none', !validAmount && input && 'text-red-hi')}
                />
                <button type="button" onClick={() => { setCents((amount ?? 0) / 2); play('click'); }} className="btn-ghost h-9 w-10 rounded-lg text-sm">½</button>
                <button type="button" onClick={() => { setCents((amount ?? 0) * 2); play('click'); }} className="btn-ghost h-9 w-10 rounded-lg text-sm">2×</button>
                <button type="button" onClick={() => { setInput(''); play('ui'); }} className="grid h-9 w-8 place-items-center rounded-lg text-muted hover:text-fg" aria-label="Vymazat sázku">
                  <X className="size-4" />
                </button>
              </label>
              <button
                onClick={main.onClick}
                disabled={main.disabled}
                className={clsx(
                  'h-12 w-full shrink-0 rounded-xl px-4 text-base sm:w-auto sm:min-w-[13rem] sm:px-6',
                  main.tone === 'gold' && 'btn-gold',
                  main.tone === 'ghost' && 'btn-ghost !opacity-100 text-muted',
                  main.tone === 'queued' && 'btn-ghost border-gold/50 text-gold',
                )}
              >
                {main.label}
              </button>
            </div>
          </div>
          <p className="hidden text-center text-xs text-dim lg:block">Mezerník = vsadit · H karta · S stát · D zdvojit · P rozdělit</p>
        </div>
      </section>

      <Rules />
    </div>
  );
}

function Status({ table, meId }: { table: BjtView | null; meId: string | undefined }) {
  if (!table) return <p className="text-sm font-semibold text-dim">Připojuji ke stolu…</p>;
  const { phase, deadline, timerMs, turn } = table;
  const seated = table.seats.filter((s) => s.user).length;
  const pill = 'rounded-full border border-line bg-panel/90 px-4 py-1.5 text-sm font-bold shadow-lg';

  switch (phase) {
    case 'idle':
      return (
        <p className="max-w-xs text-sm font-semibold text-dim">
          {seated === 0 ? 'Stůl je volný. Sedni si a vsaď.' : 'Kolo začne první sázkou, ostatní pak mají 10 s.'}
        </p>
      );
    case 'betting':
      return (
        <div className="w-48 space-y-1.5">
          <p className={pill}>
            Sázky · {deadline ? <Seconds deadline={deadline} /> : null}
          </p>
          {deadline && timerMs && <TimerBar deadline={deadline} total={timerMs} />}
        </div>
      );
    case 'locked':
      return <p className={pill}>Sázky uzavřeny…</p>;
    case 'dealing':
      return <p className={pill}>Rozdávám</p>;
    case 'insurance':
      return (
        <p className={pill}>
          Pojištění · {deadline ? <Seconds deadline={deadline} /> : null}
        </p>
      );
    case 'playing': {
      const s = turn ? table.seats[turn.seat] : undefined;
      if (!s?.user) return null;
      const mine = s.user.id === meId;
      return (
        <p className={clsx(pill, mine && 'border-gold/60 text-gold-hi')}>
          {mine ? 'Jsi na tahu' : `Hraje ${s.user.name}`}
          {s.hands.length > 1 ? ` · ruka ${turn!.hand + 1}` : ''}
          {deadline ? (
            <>
              {' · '}
              <Seconds deadline={deadline} />
            </>
          ) : null}
        </p>
      );
    }
    case 'dealer':
      return <p className={pill}>Dealer hraje</p>;
    case 'settled':
      return <p className={pill}>Kolo #{table.roundId} skončilo</p>;
  }
}

function ActionButton({ label, hint, icon, enabled, onClick }: { label: string; hint: string; icon: React.ReactNode; enabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!enabled}
      aria-keyshortcuts={hint}
      className="btn-ghost flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-xs disabled:opacity-35 sm:h-12 sm:flex-row sm:gap-2 sm:text-sm"
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function Rules() {
  return (
    <details className="card group px-4 py-3 text-sm">
      <summary className="cursor-pointer select-none font-bold text-muted transition-colors hover:text-fg">Pravidla stolu</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
        <li>3 místa, jeden hráč může hrát na dvou. Kdo nesedí, dívá se.</li>
        <li>Kolo začne první sázkou, ostatní pak mají 10 s. Kdo si sedne během kola, hraje až v dalším.</li>
        <li>Na každé rozhodnutí je 10 s, pak se automaticky stojí. Pojištění (dealer ukazuje eso) stojí polovinu sázky a vyplácí 2 : 1.</li>
        <li>Blackjack vyplácí 3 : 2, dealer stojí na všech 17, zdvojit jde na prvních dvou kartách, rozdělit jednou (esa dostanou jen jednu kartu).</li>
        <li>Odejít jde kdykoliv, se sázkou až po dohrání kola. Kdo je 20 s odpojený nebo 3 kola po sobě nevsadí, uvolní místo.</li>
      </ul>
    </details>
  );
}
