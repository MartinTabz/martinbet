'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ArrowLeftRight, Infinity as InfinityIcon, ShieldCheck, X } from 'lucide-react';
import {
  MAX_BET,
  MIN_BET,
  dicePayout,
  diceMultiplierX,
  diceTargetFor,
  diceTargetForChance,
  diceTargetRange,
  diceWinCount,
  formatDice,
  isDiceSide,
  isDiceTarget,
  martins,
  parseMartin,
  randomClientSeed,
  toInput,
  type DiceBet,
  type DiceResponse,
  type DiceSide,
} from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { incomingBalance, useGame } from '@/lib/game/store';
import { play } from '@/lib/sound';
import { Amount, Coin } from '@/components/ui/Coin';
import { DiceSlider, type DiceResult } from './DiceSlider';

const BET_KEY = 'mb:dice-bet';
const SIDE_KEY = 'mb:dice-side';
const TARGET_KEY = 'mb:dice-target';
const AUTO_GAP_MS = 160;
const LABEL = 'mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted';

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

/** "2,5" / "2.5" → 2.5; null when not a number. */
function parseNum(s: string): number | null {
  const v = Number(s.replace(/[\s ×%]/g, '').replace(',', '.'));
  return s.trim() && Number.isFinite(v) ? v : null;
}
const fmt = (v: number, d: number) => v.toLocaleString('cs-CZ', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: false });

type Send = (p: { bet: number; side: DiceSide; target: number; clientSeed: string }) => Promise<DiceResponse>;
const sendToServer: Send = (p) => request<DiceResponse>('dice:bet', p);

interface AutoRule {
  reset: boolean;
  pct: string;
}

export function Dice({ send = sendToServer }: { send?: Send }) {
  const status = useGame((s) => s.status);
  const balance = useGame((s) => s.balance);
  const pushToast = useGame((s) => s.pushToast);

  const [mode, setMode] = useState<'manual' | 'auto'>('manual');
  const [input, setInput] = useState('10');
  const [side, setSide] = useState<DiceSide>('over');
  const [target, setTarget] = useState(5050);
  const [rolling, setRolling] = useState(false);
  const [result, setResult] = useState<DiceResult | null>(null);
  const [recent, setRecent] = useState<DiceBet[]>([]);
  const [lastId, setLastId] = useState<number | null>(null);

  // Auto
  const [count, setCount] = useState('');
  const [onWin, setOnWin] = useState<AutoRule>({ reset: true, pct: '' });
  const [onLoss, setOnLoss] = useState<AutoRule>({ reset: true, pct: '' });
  const [stopProfit, setStopProfit] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [running, setRunning] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [profit, setProfit] = useState(0);
  const [lastProfit, setLastProfit] = useState(0);
  const stopRef = useRef(false);
  const alive = useRef(true);

  const amount = parseMartin(input);
  const validAmount = amount !== null && amount >= MIN_BET && amount <= MAX_BET;
  const multiplierX = diceMultiplierX(diceWinCount(target, side));
  const chance = diceWinCount(target, side) / 100;
  const settings = useRef({ amount, side, target });
  settings.current = { amount, side, target };

  useEffect(() => {
    alive.current = true;
    setInput(load(BET_KEY, '10'));
    const s = load(SIDE_KEY, 'over');
    const t = Number(load(TARGET_KEY, '5050'));
    if (isDiceSide(s) && isDiceTarget(t, s)) {
      setSide(s);
      setTarget(t);
    }
    return () => {
      alive.current = false;
      stopRef.current = true;
    };
  }, []);
  useEffect(() => {
    if (!running) save(BET_KEY, input);
  }, [input, running]);
  useEffect(() => save(SIDE_KEY, side), [side]);
  useEffect(() => save(TARGET_KEY, String(target)), [target]);

  /** Resolves the roll currently animating once its tag lands. */
  const landing = useRef<(() => void) | null>(null);
  const streak = useRef(0);

  function onLanded() {
    landing.current?.();
    landing.current = null;
  }

  /** Win / loss sounds. Every win in a row is one semitone higher; big multipliers get the fanfare. */
  function landSound(b: DiceBet) {
    if (!b.win) {
      streak.current = 0;
      play('dicelose');
      return;
    }
    streak.current += 1;
    const rate = 2 ** (Math.min(streak.current - 1, 12) / 12);
    play('dicewin', { rate });
    if (b.multiplierX >= 100_000) play('bigwin', { volume: 0.8 });
    else if (b.multiplierX >= 30_000) play('chipstack', { volume: 0.7 });
  }

  /** One roll; resolves when the tag has landed, with the result or null when it could not be placed. */
  async function roll(bet: number): Promise<DiceBet | null> {
    const { side, target } = settings.current;
    if (bet < MIN_BET || bet > MAX_BET) {
      pushToast({ kind: 'error', text: 'Zadej sázku od 1 do 100 000 Martinů.' });
      return null;
    }
    if (bet > useGame.getState().balance) {
      pushToast({ kind: 'error', text: 'Nemáš dost Martinů. Dobij si je ve Vkladu.' });
      return null;
    }
    play('diceroll', { rate: 0.94 + Math.random() * 0.12 });
    let res: DiceResponse;
    try {
      res = await send({ bet, side, target, clientSeed: randomClientSeed() });
    } catch (e) {
      play('error');
      pushToast({ kind: 'error', text: (e as Error).message });
      return null;
    }
    const b = res.bet;
    const showBalance = incomingBalance(res.balance);
    if (alive.current) {
      await new Promise<void>((resolve) => {
        landing.current?.();
        landing.current = resolve;
        setResult({ key: b.id, roll: b.roll, win: b.win });
        setTimeout(resolve, 1500); // never hang the auto loop on a lost animation frame
      });
    }
    showBalance(); // also when the player has left the page
    if (!alive.current) return b;
    setRecent((r) => [b, ...r].slice(0, 8));
    setLastId(b.id);
    landSound(b);
    return b;
  }

  async function manual() {
    if (rolling || status !== 'online') return;
    if (!validAmount) {
      pushToast({ kind: 'error', text: 'Zadej sázku od 1 do 100 000 Martinů.' });
      return;
    }
    setRolling(true);
    await roll(amount);
    setRolling(false);
  }

  async function auto() {
    if (!validAmount || status !== 'online') {
      if (!validAmount) pushToast({ kind: 'error', text: 'Zadej sázku od 1 do 100 000 Martinů.' });
      return;
    }
    const base = amount;
    const total = Math.max(0, Math.floor(parseNum(count) ?? 0));
    const winPct = onWin.reset ? null : (parseNum(onWin.pct) ?? 0);
    const lossPct = onLoss.reset ? null : (parseNum(onLoss.pct) ?? 0);
    const takeProfit = parseMartin(stopProfit) ?? 0;
    const maxLoss = parseMartin(stopLoss) ?? 0;

    stopRef.current = false;
    setRunning(true);
    setProfit(0);
    setLastProfit(0);
    setLeft(total || null);
    let bet = base;
    let sum = 0;
    for (let n = 0; !stopRef.current && (total === 0 || n < total); n++) {
      setInput(toInput(bet));
      const b = await roll(bet);
      if (!b || !alive.current) break;
      const net = b.payout - b.bet;
      sum += net;
      setProfit(sum);
      setLastProfit(net);
      if (total) setLeft(total - n - 1);
      if (takeProfit > 0 && sum >= takeProfit) break;
      if (maxLoss > 0 && -sum >= maxLoss) break;
      const pct = b.win ? winPct : lossPct;
      bet = pct === null ? base : Math.min(MAX_BET, Math.max(MIN_BET, Math.floor(bet * (1 + pct / 100))));
      await new Promise((r) => setTimeout(r, AUTO_GAP_MS));
    }
    if (!alive.current) return;
    setRunning(false);
    setLeft(null);
    setInput(toInput(base));
  }

  function onMain() {
    if (mode === 'manual') return void manual();
    if (running) {
      stopRef.current = true;
      play('ui');
      return;
    }
    play('bet');
    void auto();
  }

  // Space rolls (unless typing).
  const mainRef = useRef(onMain);
  mainRef.current = onMain;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, button, [contenteditable], [role="slider"]')) return;
      e.preventDefault();
      mainRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const locked = running;
  const setCents = (c: number) => setInput(toInput(Math.max(0, Math.min(MAX_BET, Math.floor(c)))));
  const flip = () => {
    setSide((s) => (s === 'over' ? 'under' : 'over'));
    setTarget((t) => 10_000 - t);
    play('flip');
  };
  const [min, max] = diceTargetRange(side);

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Kostky</h1>
        <Link
          href={lastId ? `/ferovost?kostky=${lastId}` : '/ferovost'}
          className="flex items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-gold"
        >
          <ShieldCheck className="size-4" aria-hidden />
          {lastId ? `Ověřit hru #${lastId}` : 'Férovost'}
        </Link>
      </header>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
        {/* Controls */}
        <section className="card order-2 flex flex-col gap-4 p-4 lg:order-1 lg:w-80 lg:shrink-0" aria-label="Nastavení hry">
          <div role="tablist" aria-label="Režim" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg p-1">
            {(
              [
                ['manual', 'Ručně'],
                ['auto', 'Automaticky'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                disabled={running}
                onClick={() => {
                  if (mode === m) return;
                  setMode(m);
                  play('ui');
                }}
                className={clsx(
                  'h-10 rounded-lg text-sm font-bold transition-colors disabled:cursor-not-allowed',
                  mode === m ? 'btn-gold' : 'text-muted enabled:hover:bg-raised enabled:hover:text-fg',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div>
            <div className="mb-1.5 flex items-baseline justify-between text-xs font-bold">
              <span className="uppercase tracking-wider text-muted">Výše sázky</span>
              <span className="font-semibold text-dim">
                Na účtu <span className="tabular-nums text-muted">{martins(balance)}</span>
              </span>
            </div>
            <div
              className={clsx(
                'flex h-12 items-center gap-1 rounded-xl border border-line bg-bg pl-3 pr-1 focus-within:border-gold/60',
                locked && 'opacity-60',
              )}
            >
              <Coin className="size-5" />
              <input
                value={input}
                onChange={(e) => setInput(e.target.value.replace(/[^\d,.\s]/g, ''))}
                onFocus={(e) => e.currentTarget.select()}
                disabled={locked}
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
                  disabled={locked}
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

          <div>
            <span className={LABEL}>Výhra při úspěchu</span>
            <div className="flex h-12 items-center rounded-xl border border-line bg-raised/50 px-3">
              <Amount cents={validAmount ? dicePayout(amount, multiplierX) : 0} className="text-base font-bold text-gold-hi" coinClass="size-5" />
            </div>
          </div>

          {mode === 'auto' && (
            <>
              <div>
                <span className={LABEL}>Počet sázek</span>
                <div className={clsx('flex h-12 items-center rounded-xl border border-line bg-bg pl-3 pr-3 focus-within:border-gold/60', locked && 'opacity-60')}>
                  <input
                    value={running && left !== null ? String(left) : count}
                    onChange={(e) => setCount(e.target.value.replace(/\D/g, '').slice(0, 5))}
                    disabled={locked}
                    inputMode="numeric"
                    placeholder="Nekonečno"
                    aria-label="Počet sázek, prázdné = nekonečno"
                    className="min-w-0 flex-1 bg-transparent text-base font-bold tabular-nums caret-gold outline-none placeholder:font-semibold placeholder:text-dim"
                  />
                  <InfinityIcon className={clsx('size-5', count ? 'text-dim' : 'text-gold')} aria-hidden />
                </div>
              </div>
              <RuleInput label="Při výhře" rule={onWin} onChange={setOnWin} disabled={locked} />
              <RuleInput label="Při prohře" rule={onLoss} onChange={setOnLoss} disabled={locked} />
              <div className="grid grid-cols-2 gap-2">
                <MoneyInput label="Stop při zisku" value={stopProfit} onChange={setStopProfit} disabled={locked} />
                <MoneyInput label="Stop při ztrátě" value={stopLoss} onChange={setStopLoss} disabled={locked} />
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-bg/60 p-3 text-xs font-semibold text-muted">
                <div>
                  Aktuální zisk
                  <SignedAmount cents={profit} />
                </div>
                <div className="text-right">
                  Poslední hra
                  <SignedAmount cents={lastProfit} className="justify-end" />
                </div>
              </div>
            </>
          )}

          <button
            onClick={onMain}
            disabled={status !== 'online' || (mode === 'manual' && rolling)}
            className={clsx('mt-auto h-14 w-full rounded-xl text-base', running ? 'btn-ghost border-gold/50 text-gold' : 'btn-gold')}
          >
            {mode === 'manual' ? 'Vsadit' : running ? `Zastavit${left !== null ? ` (${left})` : ''}` : 'Spustit autosázky'}
          </button>
          {mode === 'manual' && <p className="-mt-2 hidden text-center text-xs text-dim lg:block">Mezerník = další hod</p>}
        </section>

        {/* Board */}
        <section className="card relative order-1 flex min-w-0 flex-1 flex-col overflow-hidden lg:order-2" aria-label="Hrací plocha">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_60%_at_50%_45%,rgb(245_184_46/0.06),transparent_70%)]" />

          {/* Last results */}
          <ol className="relative flex h-12 items-center justify-end gap-1.5 overflow-hidden px-3 pt-3 sm:px-5" aria-label="Poslední hody">
            {recent.map((b, i) => (
              <li
                key={b.id}
                className={clsx(
                  'grid h-8 min-w-14 shrink-0 place-items-center rounded-lg px-2 text-xs font-extrabold tabular-nums motion-safe:animate-pop',
                  b.win ? 'bg-green/20 text-green-hi' : 'bg-raised text-muted',
                  i > 4 && 'hidden sm:grid',
                  i > 5 && 'opacity-50',
                )}
              >
                {formatDice(b.roll)}
              </li>
            ))}
          </ol>

          <div className="relative flex flex-1 flex-col justify-center px-4 pb-2 pt-16 sm:px-10 sm:pt-20 lg:min-h-[22rem]">
            <DiceSlider side={side} target={target} onChange={setTarget} result={result} onLanded={onLanded} disabled={locked} />
            <span className="sr-only" aria-live="polite">
              {result ? `Padlo ${formatDice(result.roll)}, ${result.win ? 'výhra' : 'prohra'}` : ''}
            </span>
          </div>

          {/* Multiplier · target · chance */}
          <div className="relative grid grid-cols-1 gap-3 border-t border-line bg-panel/60 p-3 sm:grid-cols-3 sm:p-5">
            <NumField
              label="Násobek"
              value={fmt(multiplierX / 10_000, 4)}
              onCommit={(v) => setTarget(diceTargetFor(v, side))}
              disabled={locked}
              suffix={<X className="size-4 text-muted" aria-hidden />}
            />
            <NumField
              label={side === 'over' ? 'Hodit nad' : 'Hodit pod'}
              value={fmt(target / 100, 2)}
              onCommit={(v) => setTarget(Math.min(max, Math.max(min, Math.round(v * 100))))}
              disabled={locked}
              suffix={
                <button
                  type="button"
                  onClick={flip}
                  disabled={locked}
                  aria-label={side === 'over' ? 'Přepnout na Hodit pod' : 'Přepnout na Hodit nad'}
                  title="Přepnout nad / pod"
                  className="-mr-1.5 grid size-9 place-items-center rounded-lg text-gold transition-colors enabled:hover:bg-raised disabled:opacity-40"
                >
                  <ArrowLeftRight className="size-4" />
                </button>
              }
            />
            <NumField
              label="Šance na výhru"
              value={fmt(chance, 2)}
              onCommit={(v) => setTarget(diceTargetForChance(v, side))}
              disabled={locked}
              suffix={<span className="text-sm font-bold text-muted">%</span>}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

/** A number box that shows the computed value and commits typed text on Enter / blur. */
function NumField({
  label,
  value,
  onCommit,
  suffix,
  disabled,
}: {
  label: string;
  value: string;
  onCommit: (v: number) => void;
  suffix: React.ReactNode;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = parseNum(draft);
    if (v !== null && v > 0) {
      onCommit(v);
      play('ui');
    }
    setDraft(null);
  };
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <span className={clsx('flex h-12 items-center rounded-xl border border-line bg-bg pl-3 pr-3 focus-within:border-gold/60', disabled && 'opacity-60')}>
        <input
          value={draft ?? value}
          onChange={(e) => setDraft(e.target.value.replace(/[^\d,.]/g, ''))}
          onFocus={(e) => {
            setDraft(value);
            e.currentTarget.select();
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              setDraft(null);
              e.currentTarget.blur();
            }
          }}
          disabled={disabled}
          inputMode="decimal"
          className="min-w-0 flex-1 bg-transparent text-base font-bold tabular-nums caret-gold outline-none"
        />
        {suffix}
      </span>
    </label>
  );
}

function RuleInput({ label, rule, onChange, disabled }: { label: string; rule: AutoRule; onChange: (r: AutoRule) => void; disabled?: boolean }) {
  return (
    <div>
      <span className={LABEL}>{label}</span>
      <div className={clsx('flex h-12 items-center gap-1 rounded-xl border border-line bg-bg p-1 pr-3', disabled && 'opacity-60')}>
        {(
          [
            [true, 'Vrátit'],
            [false, 'Zvýšit o'],
          ] as const
        ).map(([reset, text]) => (
          <button
            key={text}
            type="button"
            disabled={disabled}
            aria-pressed={rule.reset === reset}
            onClick={() => {
              onChange({ ...rule, reset });
              play('ui');
            }}
            className={clsx(
              'h-full shrink-0 rounded-lg px-2.5 text-xs font-bold transition-colors disabled:cursor-not-allowed',
              rule.reset === reset ? 'bg-raised text-fg' : 'text-dim enabled:hover:text-muted',
            )}
          >
            {text}
          </button>
        ))}
        <input
          value={rule.pct}
          onChange={(e) => onChange({ reset: false, pct: e.target.value.replace(/[^\d,.]/g, '').slice(0, 7) })}
          disabled={disabled}
          inputMode="decimal"
          placeholder="0"
          aria-label={`${label}: zvýšit sázku o procenta`}
          className={clsx(
            'min-w-0 flex-1 bg-transparent text-right text-base font-bold tabular-nums caret-gold outline-none placeholder:text-dim',
            rule.reset && 'text-dim',
          )}
        />
        <span className="text-sm font-bold text-muted">%</span>
      </div>
    </div>
  );
}

function MoneyInput({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <label className="block min-w-0">
      <span className={LABEL}>{label}</span>
      <span className={clsx('flex h-12 items-center gap-1.5 rounded-xl border border-line bg-bg px-3 focus-within:border-gold/60', disabled && 'opacity-60')}>
        <Coin className="size-4" />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\d,.\s]/g, ''))}
          disabled={disabled}
          inputMode="decimal"
          placeholder="Vyp."
          className="min-w-0 flex-1 bg-transparent text-sm font-bold tabular-nums caret-gold outline-none placeholder:font-semibold placeholder:text-dim"
        />
      </span>
    </label>
  );
}

function SignedAmount({ cents, className }: { cents: number; className?: string }) {
  return (
    <span className={clsx('mt-1 flex items-center gap-1 text-sm font-extrabold tabular-nums', cents > 0 ? 'text-green-hi' : cents < 0 ? 'text-red-hi' : 'text-fg', className)}>
      {cents > 0 ? '+' : cents < 0 ? '−' : ''}
      <Amount cents={Math.abs(cents)} coinClass="size-3.5" />
    </span>
  );
}
