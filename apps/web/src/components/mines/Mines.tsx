'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { Shuffle, ShieldCheck } from 'lucide-react';
import {
  MAX_BET,
  MIN_BET,
  MINES_GRIDS,

  isMinesGrid,
  formatMultiplier,
  martins,
  parseMartin,
  randomClientSeed,
  toInput,
  type MinesGame,
  type MinesState,
} from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { holdMoney, setBalance, useGame } from '@/lib/game/store';
import { play } from '@/lib/sound';
import { Amount, Coin } from '@/components/ui/Coin';
import { BombIcon, GemIcon } from './Icons';
import { GridPicker, MinesSlider } from './Selectors';

const BET_KEY = 'mb:mines-bet';
const COUNT_KEY = 'mb:mines-count';
const GRID_KEY = 'mb:mines-grid';
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Static class names so Tailwind generates them. */
const BOARD: Record<number, string> = {
  25: 'grid-cols-5 gap-2 sm:gap-3',
  36: 'grid-cols-6 gap-1.5 sm:gap-2.5',
  49: 'grid-cols-7 gap-1.5 sm:gap-2',
  64: 'grid-cols-8 gap-1 sm:gap-1.5',
};

function load(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

export function Mines() {
  const status = useGame((s) => s.status);
  const balance = useGame((s) => s.balance);
  const pushToast = useGame((s) => s.pushToast);

  const [game, setGame] = useState<MinesGame | null>(null);
  const [pending, setPending] = useState<Set<number>>(new Set());
  const [input, setInput] = useState('10');
  const [count, setCount] = useState(3);
  const [tiles, setTiles] = useState<number>(MINES_GRIDS[0]);
  const [starting, setStarting] = useState(false);
  const [cashing, setCashing] = useState(false);
  const [shake, setShake] = useState(false);
  const pendingRef = useRef<Set<number>>(new Set());
  /** The newest game, also for answers that arrive before the next render. */
  const gameRef = useRef<MinesGame | null>(null);
  const put = useCallback((g: MinesGame | null) => {
    gameRef.current = g;
    setGame(g);
  }, []);

  useEffect(() => {
    setInput(load(BET_KEY, '10'));
    const grid = Number(load(GRID_KEY, '25'));
    const t = isMinesGrid(grid) ? grid : 25;
    setTiles(t);
    setCount(Math.min(t - 1, Math.max(1, Number(load(COUNT_KEY, '3')) || 3)));
  }, []);
  useEffect(() => save(GRID_KEY, String(tiles)), [tiles]);
  // A finished game keeps showing its board until the next one starts.
  const changeTiles = (t: number) => {
    setTiles(t);
    setCount((c) => Math.min(t - 1, c));
    if (gameRef.current && gameRef.current.status !== 'active') put(null);
  };
  useEffect(() => save(BET_KEY, input), [input]);
  useEffect(() => save(COUNT_KEY, String(count)), [count]);

  /** Loads the running game from the server. It may know one we do not, or have finished ours (another tab, a lost answer). */
  const resync = useCallback(async () => {
    try {
      const st = await request<MinesState>('mines:state');
      if (st.game) put(st.game);
      else if (gameRef.current?.status === 'active') {
        put(null);
        pushToast({ kind: 'info', text: 'Hra mezitím skončila. Výsledek najdeš v profilu.' });
      }
    } catch {
      // Tried again after a reconnect.
    }
  }, [put, pushToast]);
  useEffect(() => {
    if (status === 'online') void resync();
  }, [status, resync]);

  const active = game?.status === 'active';
  const amount = parseMartin(input);
  const validAmount = amount !== null && amount >= MIN_BET && amount <= MAX_BET;
  const revealedCount = game?.revealed.length ?? 0;

  const setCents = (c: number) => setInput(toInput(Math.max(0, Math.min(MAX_BET, Math.floor(c)))));

  async function start() {
    if (active || starting) return;
    if (!validAmount || amount === null) {
      pushToast({ kind: 'error', text: 'Zadej sázku od 1 do 100 000 Martinů.' });
      return;
    }
    if (amount > balance) {
      pushToast({ kind: 'error', text: 'Nemáš dost Martinů. Dobij si je ve Vkladu.' });
      return;
    }
    setStarting(true);
    pendingRef.current.clear();
    setPending(new Set());
    const release = holdMoney(amount);
    play('bet');
    try {
      const res = await request<{ game: MinesGame; balance: number }>('mines:start', { bet: amount, tiles, mines: count, clientSeed: randomClientSeed() });
      put(res.game);
      release();
      setBalance(res.balance);
    } catch (e) {
      release();
      pushToast({ kind: 'error', text: (e as Error).message });
      void resync();
    } finally {
      setStarting(false);
    }
  }

  /** Shows what a reveal or a cash-out came to. Either can find out that the game has already ended on a mine. */
  const receive = useCallback(
    (next: MinesGame, balance?: number) => {
      const prev = gameRef.current;
      // Several clicks can be on their way: only the first answer ends the game, and an older one changes nothing.
      if (prev?.id === next.id && (prev.status !== 'active' || (next.status === 'active' && next.revealed.length < prev.revealed.length))) return;
      put(next);
      if (typeof balance === 'number') setBalance(balance);
      if (next.status === 'busted') {
        play('explode');
        setShake(true);
        setTimeout(() => setShake(false), 450);
      } else if (next.status === 'cashed') {
        play(next.multiplier >= 10 ? 'bigwin' : 'win');
      } else {
        play('gem', { rate: Math.min(1.6, 1 + next.revealed.length * 0.04) });
      }
    },
    [put],
  );

  const reveal = useCallback(
    async (tile: number) => {
      const g = gameRef.current;
      if (!g || g.status !== 'active' || g.revealed.includes(tile)) return;
      if (pendingRef.current.has(tile)) return;
      pendingRef.current.add(tile);
      setPending(new Set(pendingRef.current));
      play('flip', { rate: 0.95 + Math.random() * 0.1 });
      try {
        const res = await request<{ game: MinesGame; balance?: number }>('mines:reveal', { tile });
        receive(res.game, res.balance);
      } catch (e) {
        // After the end of a game the remaining clicks in flight are simply rejected.
        if (gameRef.current?.status === 'active') {
          pushToast({ kind: 'error', text: (e as Error).message });
          void resync();
        }
      } finally {
        pendingRef.current.delete(tile);
        setPending(new Set(pendingRef.current));
      }
    },
    [pushToast, receive, resync],
  );

  async function cashout() {
    if (!active || cashing || revealedCount === 0) return;
    setCashing(true);
    try {
      const res = await request<{ game: MinesGame; balance: number }>('mines:cashout');
      receive(res.game, res.balance);
    } catch (e) {
      if (gameRef.current?.status === 'active') {
        pushToast({ kind: 'error', text: (e as Error).message });
        void resync();
      }
    } finally {
      setCashing(false);
    }
  }

  function randomPick() {
    const g = gameRef.current;
    if (!g || g.status !== 'active') return;
    const free = range(g.tiles).filter((t) => !g.revealed.includes(t) && !pendingRef.current.has(t));
    const t = free[Math.floor(Math.random() * free.length)];
    if (t !== undefined) void reveal(t);
  }

  const mineSet = new Set(game?.minePositions ?? []);
  const boardTiles = game ? game.tiles : tiles;
  const ended = game !== null && game.status !== 'active';
  const profit = game ? game.payout - game.bet : 0;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Miny</h1>
        <Link
          href={ended ? `/ferovost?mines=${game.id}` : '/ferovost'}
          className="flex items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-gold"
        >
          <ShieldCheck className="size-4" aria-hidden />
          {ended ? `Ověřit hru #${game.id}` : 'Férovost'}
        </Link>
      </header>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        {/* Controls */}
        <section className="card order-2 space-y-4 p-4 lg:order-1 lg:w-80 lg:shrink-0" aria-label="Nastavení hry">
          <div>
            <div className="mb-1.5 flex items-baseline justify-between text-xs font-bold">
              <span className="uppercase tracking-wider text-muted">Výše sázky</span>
              <span className="font-semibold text-dim">
                Na účtu <span className="tabular-nums text-muted">{martins(balance)}</span>
              </span>
            </div>
            <div className={clsx('flex h-12 items-center gap-1 rounded-xl border border-line bg-bg pl-3 pr-1 focus-within:border-gold/60', active && 'opacity-60')}>
              <Coin className="size-5" />
              <input
                value={input}
                onChange={(e) => setInput(e.target.value.replace(/[^\d,.\s]/g, ''))}
                onFocus={(e) => e.currentTarget.select()}
                disabled={active}
                inputMode="decimal"
                aria-label="Výše sázky v Martinech"
                className={clsx('min-w-0 flex-1 bg-transparent text-base font-bold tabular-nums caret-gold outline-none', !validAmount && input && 'text-red-hi')}
              />
              {(
                [
                  ['½', () => setCents((amount ?? 0) / 2)],
                  ['2×', () => setCents((amount ?? 0) * 2)],
                ] as const
              ).map(([label, fn]) => (
                <button
                  key={label}
                  type="button"
                  disabled={active}
                  onClick={() => {
                    fn();
                    play('click');
                  }}
                  className="btn-ghost h-9 w-11 rounded-lg text-sm"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <GridPicker value={active ? game.tiles : tiles} onChange={changeTiles} disabled={active} />
          <MinesSlider tiles={active ? game.tiles : tiles} mines={active ? game.mines : count} onChange={setCount} disabled={active} />

          {active && (
            <div className="motion-safe:animate-fade-up">
              <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">
                Celkový zisk <span className="text-gold">({formatMultiplier(game.multiplier)})</span>
              </span>
              <div className="flex h-12 items-center rounded-xl border border-line bg-bg px-3">
                <Amount cents={profit} className={clsx('text-base font-extrabold', profit > 0 ? 'text-green-hi' : 'text-muted')} coinClass="size-5" />
              </div>
              {game.nextMultiplier !== null && (
                <p className="mt-1.5 text-xs font-medium text-dim">
                  Další drahokam: <span className="font-bold text-muted">{formatMultiplier(game.nextMultiplier)}</span>
                </p>
              )}
            </div>
          )}

          {active ? (
            <div className="space-y-2">
              <button
                onClick={cashout}
                disabled={cashing || revealedCount === 0}
                className="btn-gold flex h-14 w-full flex-col items-center justify-center rounded-xl leading-tight"
              >
                <span className="text-base">{cashing ? 'Vybírám…' : 'Vybrat výhru'}</span>
                {revealedCount > 0 && <span className="text-xs font-bold tabular-nums opacity-80">{martins(game.payout)}</span>}
              </button>
              <button onClick={randomPick} className="btn-ghost flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm">
                <Shuffle className="size-4" /> Náhodné políčko
              </button>
            </div>
          ) : (
            <button onClick={start} disabled={starting || status !== 'online'} className="btn-gold h-14 w-full rounded-xl text-base">
              {starting ? 'Začínám…' : 'Vsadit'}
            </button>
          )}
        </section>

        {/* Board */}
        <section
          className={clsx('card relative order-1 min-w-0 flex-1 p-3 sm:p-5 lg:order-2', shake && 'motion-safe:animate-shake')}
          aria-label="Hrací plocha"
        >
          <div className={clsx('mx-auto grid max-w-[34rem]', BOARD[boardTiles])}>
            {range(boardTiles).map((t) => {
              const mine = mineSet.has(t);
              const mineHit = game?.hit === t;
              const found = game?.revealed.includes(t) ?? false;
              const isPending = pending.has(t);
              const clickable = active && !found && !isPending;
              const showGem = found || (ended && !mine);
              const showMine = ended && mine;
              const faded = ended && !found && !mineHit;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => clickable && void reveal(t)}
                  disabled={!clickable}
                  aria-label={found ? `Políčko ${t + 1}: drahokam` : showMine ? `Políčko ${t + 1}: mina` : `Políčko ${t + 1}`}
                  className={clsx(
                    'relative grid aspect-square select-none place-items-center transition-[transform,background-color,box-shadow,filter] duration-150 [-webkit-tap-highlight-color:transparent] [touch-action:manipulation]',
                    boardTiles >= 49 ? 'rounded-lg' : 'rounded-xl',
                    !found && !showMine && !showGem && 'mine-tile',
                    clickable && 'cursor-pointer hover:-translate-y-0.5 hover:brightness-125 active:translate-y-0 active:scale-95',
                    !active && !ended && 'cursor-default',
                    isPending && 'scale-90 brightness-150',
                    found && 'bg-[#123824] shadow-[inset_0_0_0_1px_rgb(63_209_133/0.45),0_0_18px_-4px_rgb(63_209_133/0.5)]',
                    mineHit && 'bg-[#4a1418] shadow-[inset_0_0_0_1px_rgb(240_100_107/0.6),0_0_22px_-2px_rgb(240_100_107/0.6)]',
                    faded && 'bg-raised/40',
                  )}
                >
                  {showGem && <GemIcon className={clsx('w-[58%] motion-safe:animate-pop', faded && 'w-[44%] opacity-45 drop-shadow-none')} />}
                  {showMine && <BombIcon className={clsx('w-[60%] motion-safe:animate-pop', faded && 'w-[48%] opacity-75 drop-shadow-none brightness-150')} />}
                </button>
              );
            })}
          </div>

          {game?.status === 'cashed' && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="rounded-2xl border-2 border-gold bg-panel/95 px-8 py-5 text-center shadow-[0_0_60px_-10px_rgb(245_184_46/0.6)] motion-safe:animate-pop">
                <p className="text-4xl font-extrabold tabular-nums text-gold-hi sm:text-5xl">{formatMultiplier(game.multiplier)}</p>
                <div className="mx-auto my-2 h-px w-16 bg-gold/40" />
                <Amount cents={game.payout} className="justify-center text-lg font-extrabold text-fg" coinClass="size-5" />
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
