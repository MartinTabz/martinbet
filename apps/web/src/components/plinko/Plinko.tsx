'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { RotateCcw, ShieldCheck } from 'lucide-react';
import {
  MAX_BET,
  MIN_BET,
  PLINKO_MAX_ROWS,
  PLINKO_MIN_ROWS,
  formatPlinko,
  isPlinkoRisk,
  isPlinkoRows,
  martins,
  parseMartin,
  randomClientSeed,
  toInput,
  type PlinkoDrop,
  type PlinkoResponse,
  type PlinkoRisk,
} from '@martinbet/shared';
import { getSocket, request } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';
import { play } from '@/lib/sound';
import { Amount, Coin } from '@/components/ui/Coin';
import { Board, slotStyle, type BoardHandle } from './Board';
import { LABEL, RiskPicker, TrackSlider } from './Controls';

const BET_KEY = 'mb:plinko-bet';
const RISK_KEY = 'mb:plinko-risk';
const ROWS_KEY = 'mb:plinko-rows';
const AUTO_MAX = 1000;
const AUTO_EVERY_MS = 120;
const MAX_QUEUE = 6;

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

interface Queued {
  ball: number;
  bet: number;
  risk: PlinkoRisk;
  rows: number;
}

interface Recent {
  key: number;
  drop: PlinkoDrop;
}

export function Plinko() {
  const status = useGame((s) => s.status);
  const balance = useGame((s) => s.balance);
  const pushToast = useGame((s) => s.pushToast);

  const [input, setInput] = useState('10');
  const [risk, setRisk] = useState<PlinkoRisk>('medium');
  const [rows, setRows] = useState(16);
  const [auto, setAuto] = useState(0);
  const [autoLeft, setAutoLeft] = useState<number | null>(null);
  const [falling, setFalling] = useState(0);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [bigWin, setBigWin] = useState<Recent | null>(null);
  const [lastId, setLastId] = useState<number | null>(null);

  const board = useRef<BoardHandle>(null);
  const queue = useRef<Queued[]>([]);
  const sending = useRef(false);
  /** Balance bookkeeping: the server's number minus bets still on the way and wins not yet landed. */
  const money = useRef({ server: 0, inFlight: 0, unlanded: 0 });
  const autoTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoLeftRef = useRef(0);
  const settings = useRef({ amount: null as number | null, risk, rows });
  const amount = parseMartin(input);
  const validAmount = amount !== null && amount >= MIN_BET && amount <= MAX_BET;
  settings.current = { amount, risk, rows };

  useEffect(() => {
    setInput(load(BET_KEY, '10'));
    const r = load(RISK_KEY, 'medium');
    if (isPlinkoRisk(r)) setRisk(r);
    const n = Number(load(ROWS_KEY, '16'));
    if (isPlinkoRows(n)) setRows(n);
  }, []);
  useEffect(() => save(BET_KEY, input), [input]);
  useEffect(() => save(RISK_KEY, risk), [risk]);
  useEffect(() => save(ROWS_KEY, String(rows)), [rows]);

  const busy = () => money.current.inFlight > 0 || money.current.unlanded > 0 || queue.current.length > 0;
  const sync = () => {
    const m = money.current;
    useGame.setState({ balance: m.server - m.inFlight - m.unlanded });
  };

  // A balance pushed by the server (roulette win, another tab) becomes the new base.
  useEffect(() => {
    const s = getSocket();
    const onBalance = (b: number) => {
      if (!busy()) return;
      money.current.server = b;
      sync();
    };
    s.on('balance', onBalance);
    return () => {
      s.off('balance', onBalance);
    };
  }, []);

  // Leaving the page mid-fall: show the real balance.
  useEffect(
    () => () => {
      stopAuto();
      if (busy())
        useGame.setState({
          balance: money.current.server - money.current.inFlight,
        });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  function landed(drop: PlinkoDrop) {
    money.current.unlanded -= drop.payout;
    sync();
    setFalling((n) => n - 1);
    const key = drop.id;
    setRecent((r) => [{ key, drop }, ...r].slice(0, 6));
    const t = Math.abs(drop.slot - drop.rows / 2) / (drop.rows / 2);
    play('bucket', { rate: 0.85 + t * 0.55, volume: 0.6 + t * 0.4 });
    if (drop.multiplier >= 100) play('bigwin');
    else if (drop.multiplier >= 10) play('win');
    if (drop.multiplier >= 10) {
      setBigWin({ key, drop });
      setTimeout(() => setBigWin((b) => (b?.key === key ? null : b)), 2200);
    }
  }

  async function pump() {
    if (sending.current) return;
    sending.current = true;
    while (queue.current.length) {
      const q = queue.current[0]!;
      try {
        const res = await request<PlinkoResponse>('plinko:drop', {
          bet: q.bet,
          risk: q.risk,
          rows: q.rows,
          clientSeed: randomClientSeed(),
        });
        money.current.inFlight -= q.bet;
        money.current.server = res.balance;
        money.current.unlanded += res.drop.payout;
        sync();
        setLastId(res.drop.id);
        board.current?.resolve(q.ball, res.drop.path, () => landed(res.drop));
      } catch (e) {
        money.current.inFlight -= q.bet;
        sync();
        board.current?.cancel(q.ball);
        setFalling((n) => n - 1);
        stopAuto();
        pushToast({ kind: 'error', text: (e as Error).message });
      }
      queue.current.shift();
    }
    sending.current = false;
  }

  /** Drops one ball; false when it could not. */
  function dropBall(): boolean {
    const { amount, risk, rows } = settings.current;
    if (amount === null || amount < MIN_BET || amount > MAX_BET) {
      pushToast({
        kind: 'error',
        text: 'Zadej sázku od 1 do 100 000 Martinů.',
      });
      return false;
    }
    if (status !== 'online') return false;
    if (queue.current.length >= MAX_QUEUE) return true; // spamming faster than the server answers
    if (!busy())
      money.current = {
        server: useGame.getState().balance,
        inFlight: 0,
        unlanded: 0,
      };
    if (amount > useGame.getState().balance) {
      pushToast({
        kind: 'error',
        text: 'Nemáš dost Martinů. Dobij si je ve Vkladu.',
      });
      return false;
    }
    const ball = board.current?.spawn();
    if (ball === undefined) return false;
    play('drop', { rate: 0.95 + Math.random() * 0.1 });
    money.current.inFlight += amount;
    sync();
    setFalling((n) => n + 1);
    queue.current.push({ ball, bet: amount, risk, rows });
    void pump();
    return true;
  }

  function stopAuto() {
    if (autoTimer.current) clearInterval(autoTimer.current);
    autoTimer.current = null;
    setAutoLeft(null);
  }

  function startAuto() {
    autoLeftRef.current = auto;
    setAutoLeft(auto);
    const step = () => {
      if (queue.current.length >= MAX_QUEUE) return; // server is behind: skip this tick, don't burn a ball
      if (autoLeftRef.current <= 0 || !dropBall()) return stopAuto();
      autoLeftRef.current -= 1;
      setAutoLeft(autoLeftRef.current);
      if (autoLeftRef.current <= 0) stopAuto();
    };
    step();
    autoTimer.current = setInterval(step, AUTO_EVERY_MS);
  }

  const running = autoLeft !== null;
  function onMain() {
    if (running) return stopAuto();
    if (auto > 0) return startAuto();
    dropBall();
  }

  // Space drops a ball (unless typing).
  const mainRef = useRef(onMain);
  mainRef.current = onMain;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, button, [contenteditable]')) return;
      e.preventDefault();
      mainRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const setCents = (c: number) => setInput(toInput(Math.max(0, Math.min(MAX_BET, Math.floor(c)))));
  const locked = falling > 0 || running;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Plinko</h1>
        <Link
          href={lastId ? `/ferovost?plinko=${lastId}` : '/ferovost'}
          className="flex items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-gold"
        >
          <ShieldCheck className="size-4" aria-hidden />
          {lastId ? `Ověřit hru #${lastId}` : 'Férovost'}
        </Link>
      </header>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        {/* Controls */}
        <section className="card order-2 flex flex-col gap-4 p-4 lg:order-1 lg:w-80 lg:shrink-0" aria-label="Nastavení hry">
          <div className="order-1">
            <div className="mb-1.5 flex items-baseline justify-between text-xs font-bold">
              <span className="uppercase tracking-wider text-muted">Výše sázky</span>
              <span className="font-semibold text-dim">
                Na účtu <span className="tabular-nums text-muted">{martins(balance)}</span>
              </span>
            </div>
            <div
              className={clsx(
                'flex h-12 items-center gap-1 rounded-xl border border-line bg-bg pl-3 pr-1 focus-within:border-gold/60',
                running && 'opacity-60',
              )}
            >
              <Coin className="size-5" />
              <input
                value={input}
                onChange={(e) => setInput(e.target.value.replace(/[^\d,.\s]/g, ''))}
                onFocus={(e) => e.currentTarget.select()}
                disabled={running}
                inputMode="decimal"
                aria-label="Výše sázky v Martinech"
                className={clsx(
                  'min-w-0 flex-1 bg-transparent text-base font-bold tabular-nums caret-gold outline-none',
                  !validAmount && input && 'text-red-hi',
                )}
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
                  disabled={running}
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

          <div className="order-3 flex flex-col gap-4">
            <RiskPicker value={risk} onChange={setRisk} disabled={locked} />
            <TrackSlider
              label="Řady"
              min={PLINKO_MIN_ROWS}
              max={PLINKO_MAX_ROWS}
              value={rows}
              onChange={setRows}
              disabled={locked}
              segmented
              valueText={`${rows} řad`}
            />
            <TrackSlider
              label="Automaticky"
              min={0}
              max={AUTO_MAX}
              value={running ? autoLeft : auto}
              onChange={setAuto}
              disabled={running}
              display={running ? String(autoLeft) : auto === 0 ? 'Vyp.' : String(auto)}
              valueText={auto === 0 ? 'vypnuto' : `${auto} kuliček`}
              after={
                <button
                  type="button"
                  onClick={() => {
                    setAuto(0);
                    play('ui');
                  }}
                  disabled={running || auto === 0}
                  aria-label="Vypnout automatické sázky"
                  className="grid w-12 shrink-0 place-items-center border-l border-line text-muted transition-colors enabled:hover:bg-raised enabled:hover:text-fg disabled:opacity-40"
                >
                  <RotateCcw className="size-4" />
                </button>
              }
            />
          </div>

          <button
            onClick={onMain}
            disabled={status !== 'online'}
            className={clsx('order-2 h-14 w-full rounded-xl text-base lg:order-4', running ? 'btn-ghost border-gold/50 text-gold' : 'btn-gold')}
          >
            {running ? `Zastavit (${autoLeft})` : auto > 0 ? `Spustit ${auto}×` : 'Vsadit'}
          </button>
          <p className="order-5 -mt-1 hidden text-center text-xs text-dim lg:block">Mezerník = další kulička</p>
        </section>

        {/* Board */}
        <section
          className={clsx(
            'card relative order-1 min-w-0 flex-1 overflow-hidden px-3 pb-4 pt-2 sm:px-6 sm:pb-6 lg:order-2',
            risk === 'martin' && 'bg-[radial-gradient(120%_70%_at_50%_100%,rgb(245_184_46/0.13),transparent_65%)]',
          )}
          aria-label="Hrací plocha"
        >
          <Board ref={board} risk={risk} rows={rows} />

          {/* Last results */}
          <ol className="absolute right-2 top-2 flex w-14 flex-col gap-1 sm:right-4 sm:top-4 sm:w-16" aria-label="Poslední výsledky">
            {recent.map(({ key, drop }, i) => (
              <li
                key={key}
                className={clsx(
                  'grid h-7 place-items-center rounded-md text-[11px] font-extrabold tabular-nums motion-safe:animate-pop sm:h-8 sm:text-xs',
                  i > 3 && 'opacity-50',
                )}
                style={slotStyle(drop.risk, Math.abs(drop.slot - drop.rows / 2) / (drop.rows / 2))}
              >
                {formatPlinko(drop.multiplier)}
              </li>
            ))}
          </ol>

          {bigWin && (
            <div key={bigWin.key} className="pointer-events-none absolute inset-x-0 top-[38%] grid place-items-center">
              <div className="rounded-2xl border-2 border-gold bg-panel/95 px-7 py-4 text-center shadow-[0_0_60px_-10px_rgb(245_184_46/0.6)] motion-safe:animate-pop">
                <p className="text-4xl font-extrabold tabular-nums text-gold-hi sm:text-5xl">{formatPlinko(bigWin.drop.multiplier)}</p>
                <div className="mx-auto my-2 h-px w-16 bg-gold/40" />
                <Amount cents={bigWin.drop.payout} className="justify-center text-lg font-extrabold text-fg" coinClass="size-5" />
              </div>
            </div>
          )}
          <span className={clsx(LABEL, 'sr-only')} aria-live="polite">
            {recent[0] ? `Kulička dopadla na ${formatPlinko(recent[0].drop.multiplier)}` : ''}
          </span>
        </section>
      </div>
    </div>
  );
}
