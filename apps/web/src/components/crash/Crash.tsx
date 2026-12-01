'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ShieldCheck, X } from 'lucide-react';
import {
  CRASH_MAX_X100,
  CRASH_MIN_AUTO_X100,
  MAX_BET,
  MIN_BET,
  crashPayout,
  crashX100At,
  formatCrash,
  martins,
  parseCrashTarget,
  parseMartin,
  toInput,
} from '@martinbet/shared';
import { crashBet, crashCashout, joinCrash, useCrash } from '@/lib/game/crash';
import { serverNow, useGame } from '@/lib/game/store';
import { useServerNow } from '@/lib/game/useNow';
import { play } from '@/lib/sound';
import { Coin } from '@/components/ui/Coin';
import { Graph } from './Graph';
import { CrashHistory } from './CrashHistory';
import { Players } from './Players';

const BET_KEY = 'mb:crash-bet';
const AUTO_KEY = 'mb:crash-auto';
const LABEL = 'mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted';
const AUTO_PRESETS = [150, 200, 500, 1000];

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

/** Countdown beeps and the takeoff whoosh. */
function useCrashSounds() {
  const phase = useCrash((s) => s.round?.phase);
  const endsAt = useCrash((s) => s.round?.bettingEndsAt ?? null);
  const startAt = useCrash((s) => s.round?.startAt ?? null);
  useEffect(() => {
    if (phase !== 'betting' || !endsAt) return;
    const timers = [3, 2, 1].map((sec) => {
      const at = endsAt - sec * 1000 - serverNow();
      return at > 0 ? setTimeout(() => play('count', { rate: sec === 1 ? 1.25 : 1 }), at) : null;
    });
    return () => timers.forEach((t) => t && clearTimeout(t));
  }, [phase, endsAt]);
  useEffect(() => {
    if (phase !== 'running' || !startAt) return;
    const at = startAt - serverNow();
    if (at < -300) return;
    const t = setTimeout(() => play('spin', { rate: 1.15, volume: 0.7 }), Math.max(0, at));
    return () => clearTimeout(t);
  }, [phase, startAt]);
}

export function Crash() {
  const status = useGame((s) => s.status);
  const balance = useGame((s) => s.balance);
  const meId = useGame((s) => s.me?.id);
  const pushToast = useGame((s) => s.pushToast);
  const round = useCrash((s) => s.round);
  const myAuto = useCrash((s) => s.myAuto);
  const placing = useCrash((s) => s.placing);
  const cashing = useCrash((s) => s.cashing);

  const [input, setInput] = useState('10');
  const [autoInput, setAutoInput] = useState('');
  /** Bet waiting for the next betting window. */
  const [queued, setQueued] = useState<{ amount: number; auto: number | null } | null>(null);

  useEffect(() => joinCrash(), []);
  useCrashSounds();

  useEffect(() => {
    setInput(load(BET_KEY, '10'));
    setAutoInput(load(AUTO_KEY, ''));
  }, []);
  useEffect(() => save(BET_KEY, input), [input]);
  useEffect(() => save(AUTO_KEY, autoInput), [autoInput]);

  const amount = parseMartin(input);
  const validAmount = amount !== null && amount >= MIN_BET && amount <= MAX_BET;
  const auto = autoInput.trim() === '' ? null : parseCrashTarget(autoInput);
  const validAuto = autoInput.trim() === '' || (auto !== null && auto >= CRASH_MIN_AUTO_X100 && auto <= CRASH_MAX_X100);

  const phase = round?.phase;
  const mine = round?.bets.find((b) => b.user.id === meId);
  const inPlay = phase === 'running' && mine && mine.cashout === null;
  const now = useServerNow(!!inPlay, 50);

  function check(): { amount: number; auto: number | null } | null {
    if (!validAmount) {
      pushToast({ kind: 'error', text: 'Zadej sázku od 1 do 100 000 Martinů.' });
      return null;
    }
    if (!validAuto) {
      pushToast({ kind: 'error', text: 'Automatický výběr musí být od 1,01× do 10 000×.' });
      return null;
    }
    if (amount > balance) {
      pushToast({ kind: 'error', text: 'Nemáš dost Martinů. Dobij si je ve Vkladu.' });
      return null;
    }
    return { amount, auto };
  }

  // A queued bet goes in as soon as the next betting window opens.
  const roundId = round?.id;
  useEffect(() => {
    if (phase !== 'betting' || !queued) return;
    const q = queued;
    setQueued(null);
    if (q.amount > useGame.getState().balance) {
      pushToast({ kind: 'error', text: 'Na sázku do dalšího kola nemáš dost Martinů.' });
      return;
    }
    void crashBet(q.amount, q.auto);
  }, [phase, roundId, queued, pushToast]);

  type Action = { label: React.ReactNode; onClick?: () => void; tone: 'gold' | 'cash' | 'ghost' | 'queued'; disabled?: boolean };
  let action: Action;
  if (status !== 'online' || !round || phase === 'idle') {
    action = { label: 'Připojuji…', tone: 'gold', disabled: true };
  } else if (inPlay) {
    const x = Math.min(crashX100At(now - (round.startAt ?? now)), CRASH_MAX_X100);
    action = {
      label: (
        <span className="flex flex-col items-center leading-tight">
          <span>Vybrat {martins(crashPayout(mine.amount, x))}</span>
          <span className="text-xs font-bold opacity-75">při {formatCrash(x)}</span>
        </span>
      ),
      onClick: () => void crashCashout(),
      tone: 'cash',
      disabled: cashing,
    };
  } else if (phase === 'betting' && !mine) {
    action = {
      label: placing ? 'Sázím…' : 'Vsadit',
      onClick: () => {
        const c = check();
        if (c) void crashBet(c.amount, c.auto);
      },
      tone: 'gold',
      disabled: placing,
    };
  } else if (mine && mine.cashout === null && (phase === 'betting' || phase === 'locked')) {
    action = {
      label: (
        <span className="flex flex-col items-center leading-tight">
          <span>Vsazeno {martins(mine.amount)}</span>
          <span className="text-xs font-bold opacity-75">{myAuto ? `automaticky na ${formatCrash(myAuto)}` : 'čeká se na start'}</span>
        </span>
      ),
      tone: 'ghost',
      disabled: true,
    };
  } else if (queued) {
    action = {
      label: (
        <span className="flex flex-col items-center leading-tight">
          <span>Zrušit sázku</span>
          <span className="text-xs font-bold opacity-75">do dalšího kola · {martins(queued.amount)}</span>
        </span>
      ),
      onClick: () => {
        setQueued(null);
        play('ui');
      },
      tone: 'queued',
    };
  } else {
    action = {
      label: 'Vsadit do dalšího kola',
      onClick: () => {
        const c = check();
        if (!c) return;
        setQueued(c);
        play('chipstack', { volume: 0.6 });
      },
      tone: 'gold',
    };
  }

  // Space = the main button (unless typing).
  const actionRef = useRef(action);
  actionRef.current = action;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, button, [contenteditable]')) return;
      e.preventDefault();
      const a = actionRef.current;
      if (!a.disabled) a.onClick?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const setCents = (c: number) => setInput(toInput(Math.max(0, Math.min(MAX_BET, Math.floor(c)))));
  const locked = !!mine && mine.cashout === null && phase !== 'crashed';
  const lastId = useCrash((s) => s.history.at(-1)?.id);

  return (
    <div className="space-y-3 [-webkit-tap-highlight-color:transparent] sm:space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Crash</h1>
        <div className="flex shrink-0 items-center gap-3 text-xs font-semibold text-muted">
          {round && round.id > 0 && <span className="tabular-nums">Kolo #{round.id}</span>}
          <Link
            href={lastId ? `/ferovost?crash=${lastId}` : '/ferovost'}
            className="flex items-center gap-1.5 rounded-md transition-colors hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
          >
            <ShieldCheck className="size-4" aria-hidden />
            Férovost
          </Link>
        </div>
      </header>

      <div className="flex flex-col gap-3 sm:gap-4 lg:flex-row lg:items-start">
        {/* Controls */}
        <section className="card order-2 flex flex-col gap-4 p-4 lg:order-1 lg:w-80 lg:shrink-0" aria-label="Sázka">
          <div className="order-1">
            <div className="mb-1.5 flex items-baseline justify-between text-xs font-bold">
              <span className="uppercase tracking-wider text-muted">Výše sázky</span>
              <span className="font-semibold text-dim">
                Na účtu <span className="tabular-nums text-muted">{martins(balance)}</span>
              </span>
            </div>
            <div className={clsx('flex h-12 items-center gap-1 rounded-xl border border-line bg-bg pl-3 pr-1 focus-within:border-gold/60', locked && 'opacity-60')}>
              <Coin className="size-5" />
              <input
                value={input}
                onChange={(e) => setInput(e.target.value.replace(/[^\d,.\s]/g, ''))}
                onFocus={(e) => e.currentTarget.select()}
                disabled={locked}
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

          <div className="order-3">
            <label htmlFor="crash-auto" className={LABEL}>
              Automatický výběr <span className="normal-case tracking-normal text-dim">(nepovinné)</span>
            </label>
            <div className={clsx('flex h-12 items-center gap-1 rounded-xl border border-line bg-bg pl-3 pr-1 focus-within:border-gold/60', locked && 'opacity-60')}>
              <input
                id="crash-auto"
                value={autoInput}
                onChange={(e) => setAutoInput(e.target.value.replace(/[^\d,.]/g, ''))}
                onFocus={(e) => e.currentTarget.select()}
                disabled={locked}
                inputMode="decimal"
                placeholder="Vypnuto"
                className={clsx('min-w-0 flex-1 bg-transparent text-base font-bold tabular-nums caret-gold outline-none placeholder:font-semibold placeholder:text-dim', !validAuto && 'text-red-hi')}
              />
              {autoInput && <span className="pr-1 text-base font-bold text-muted">×</span>}
              <button
                type="button"
                onClick={() => {
                  setAutoInput('');
                  play('ui');
                }}
                disabled={locked || !autoInput}
                aria-label="Vypnout automatický výběr"
                className="grid size-9 place-items-center rounded-lg text-muted transition-colors enabled:hover:bg-raised enabled:hover:text-fg disabled:opacity-30"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-2 grid grid-cols-4 gap-1">
              {AUTO_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    setAutoInput(toInput(p));
                    play('ui');
                  }}
                  className={clsx('btn-ghost h-8 rounded-lg text-xs tabular-nums', auto === p && 'border-gold/50 text-gold-hi')}
                >
                  {formatCrash(p)}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-dim">
              {auto && validAuto && validAmount
                ? `Při ${formatCrash(auto)} se vybere samo: ${martins(crashPayout(amount, auto))}.`
                : 'Bez něj vybíráš sám tlačítkem.'}
            </p>
          </div>

          <button
            onClick={action.onClick}
            disabled={action.disabled}
            className={clsx(
              'order-2 h-16 w-full rounded-xl text-base lg:order-4',
              action.tone === 'gold' && 'btn-gold',
              action.tone === 'cash' && 'btn-cash',
              action.tone === 'ghost' && 'btn-ghost !opacity-100 text-muted',
              action.tone === 'queued' && 'btn-ghost border-gold/50 text-gold',
            )}
          >
            {action.label}
          </button>
          <p className="order-5 -mt-1 hidden text-center text-xs text-dim lg:block">Mezerník = vsadit / vybrat</p>
        </section>

        {/* Graph */}
        <section className="card order-1 min-w-0 flex-1 space-y-3 overflow-hidden p-3 sm:p-4 lg:order-2" aria-label="Graf">
          <CrashHistory />
          <Graph />
        </section>
      </div>

      <Players />
    </div>
  );
}
