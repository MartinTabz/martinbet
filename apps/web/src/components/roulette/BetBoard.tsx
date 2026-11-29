'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { Crown, Minus, Plus, Users, X } from 'lucide-react';
import {
  MAX_BET,
  MIN_BET,
  MULTIPLIER,
  formatMartinShort,
  martinWord,
  martins,
  parseMartin,
  toInput,
  type BetView,
  type Color,
} from '@martinbet/shared';
import { useGame } from '@/lib/game/store';
import { placeBet } from '@/lib/game/actions';
import { play } from '@/lib/sound';
import { Amount, Coin } from '@/components/ui/Coin';
import { Avatar } from '@/components/ui/Avatar';
import { DOT } from './History';

const STORAGE_KEY = 'mb:bet-amount';

/** Chips add their value (in Martins) to the bet; `gold` is how "expensive" the chip looks. */
const CHIPS: { value: number; gold: string }[] = [
  { value: 1, gold: '30%' },
  { value: 5, gold: '40%' },
  { value: 10, gold: '50%' },
  { value: 50, gold: '62%' },
  { value: 100, gold: '74%' },
  { value: 500, gold: '87%' },
  { value: 1_000, gold: '100%' },
];

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold';
const GROUP_LABEL = 'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-muted';
const LIMITS = `od ${formatMartinShort(MIN_BET)} do ${martins(MAX_BET)}`;

/** cents → text of the amount field, thousands grouped: 125000 → "1 250". */
const fieldText = (cents: number) => toInput(cents).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Size of one −/+ step: grows with the amount so a few taps always get you there. */
function stepFor(cents: number) {
  if (cents < 10_00) return 1_00;
  if (cents < 100_00) return 5_00;
  if (cents < 1_000_00) return 50_00;
  if (cents < 10_000_00) return 500_00;
  return 5_000_00;
}
/** Next "round" amount above / below the current one. */
function nudged(cents: number, dir: 1 | -1) {
  if (dir === 1) {
    const s = stepFor(cents);
    return Math.min(MAX_BET, (Math.floor(cents / s) + 1) * s);
  }
  const s = stepFor(Math.max(0, cents - 1));
  return Math.max(MIN_BET, (Math.ceil(cents / s) - 1) * s);
}

export function BetBoard() {
  const [input, setInput] = useState('10');
  const [shaking, setShaking] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const balance = useGame((s) => s.balance);
  const ready = useGame((s) => s.me !== null);
  const phase = useGame((s) => s.round?.phase);
  const pushToast = useGame((s) => s.pushToast);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setInput(saved);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, input);
    } catch {}
  }, [input]);

  const amount = parseMartin(input);
  const open = phase === 'waiting' || phase === 'betting';
  const valid = amount !== null && amount >= MIN_BET && amount <= MAX_BET;
  const broke = ready && balance < MIN_BET;
  const tooMuch = valid && ready && amount > balance;

  const setCents = (c: number) => setInput(fieldText(Math.max(0, Math.min(MAX_BET, Math.floor(c)))));
  /** Every amount control clicks. */
  const tap = (fn: () => void) => () => {
    fn();
    play('click');
  };
  const nudge = (dir: 1 | -1) => setCents(nudged(amount ?? 0, dir));
  const setMax = () => setCents(balance);

  function bet(color: Color) {
    if (!valid || amount === null) {
      pushToast({ kind: 'error', text: `Zadej sázku ${LIMITS}.` });
      setShaking(true);
      field.current?.focus();
      return;
    }
    void placeBet(color, amount);
  }

  let hint: React.ReactNode;
  let bad = false;
  if (broke) {
    bad = true;
    hint = (
      <>
        Nemáš žádné Martiny.{' '}
        <Link href="/vklad" className="font-bold text-gold underline underline-offset-2 hover:text-gold-hi">
          Dobít ve Vkladu
        </Link>
      </>
    );
  } else if (input.trim() === '') {
    hint = `Zadej částku ${LIMITS}.`;
  } else if (!valid) {
    bad = true;
    hint = `Sázka musí být ${LIMITS}.`;
  } else if (tooMuch) {
    bad = true;
    hint = (
      <>
        Tolik nemáš, na účtu je {martins(balance)}.{' '}
        <button type="button" onClick={tap(setMax)} className="cursor-pointer font-bold text-gold underline underline-offset-2 hover:text-gold-hi">
          Vsadit všechno
        </button>
      </>
    );
  } else {
    hint = (
      <>
        Vsadit můžeš {LIMITS}.<span className="hidden @3xl:inline"> Šipkami ↑ ↓ částku doladíš.</span>
      </>
    );
  }

  const stepBtn = 'btn-ghost grid h-12 w-11 shrink-0 cursor-pointer select-none place-items-center rounded-xl @md:w-12';
  const atMax = amount !== null && amount >= MAX_BET;

  return (
    <div className="touch-manipulation space-y-3">
      <section className="card p-3 @3xl:p-4" aria-label="Výše sázky">
        <div className="grid items-end gap-x-6 gap-y-3 @min-[44rem]:grid-cols-[minmax(0,1fr)_auto] @5xl:grid-cols-[minmax(0,1fr)_auto_auto]">
          {/* 1 · the amount itself */}
          <div className="min-w-0 @min-[44rem]:col-span-2 @5xl:col-span-1">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="bet-amount" className={GROUP_LABEL}>
                Tvoje sázka
              </label>
              <span className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted">
                Na účtu
                {ready ? <Amount cents={balance} className="font-bold text-fg" coinClass="size-3.5" /> : <span className="h-3.5 w-16 animate-pulse rounded bg-raised" />}
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={tap(() => nudge(-1))}
                disabled={!amount || amount <= MIN_BET}
                aria-label="Snížit sázku"
                title="Snížit sázku"
                className={clsx(stepBtn, FOCUS)}
              >
                <Minus className="size-5" strokeWidth={2.6} aria-hidden />
              </button>

              <div
                onClick={() => field.current?.focus()}
                onAnimationEnd={() => setShaking(false)}
                className={clsx(
                  'flex h-12 min-w-0 flex-1 cursor-text items-center gap-2 rounded-xl border bg-bg pl-3 pr-1.5 transition-[border-color,box-shadow] duration-150 focus-within:ring-2',
                  bad ? 'border-red/70 focus-within:ring-red/25' : 'border-line focus-within:border-gold focus-within:ring-gold/25',
                  shaking && 'motion-safe:animate-shake',
                )}
              >
                <Coin className="size-6" />
                {/* The hidden twin sizes the input to its text, so the unit sits right after the number. */}
                <span className="relative inline-grid min-w-[1ch] max-w-full shrink text-[22px] font-extrabold tabular-nums leading-none @md:text-2xl">
                  <span className="invisible col-start-1 row-start-1 whitespace-pre pr-0.5" aria-hidden>
                    {input || '0'}
                  </span>
                  <input
                    ref={field}
                    id="bet-amount"
                    value={input}
                    onChange={(e) => setInput(e.target.value.replace(/[^\d\s.,]/g, ''))}
                    onFocus={(e) => e.target.select()}
                    onBlur={() => amount !== null && setCents(amount)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                        e.preventDefault();
                        tap(() => nudge(e.key === 'ArrowUp' ? 1 : -1))();
                      } else if (e.key === 'Enter') {
                        e.currentTarget.blur();
                      }
                    }}
                    size={1}
                    maxLength={10}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    aria-invalid={bad}
                    aria-describedby="bet-hint"
                    className={clsx(
                      'col-start-1 row-start-1 w-full min-w-0 bg-transparent font-[inherit] leading-none caret-gold outline-none placeholder:text-dim',
                      bad && input ? 'text-red-hi' : 'text-fg',
                    )}
                  />
                </span>
                {/* The unit shows whole or not at all: when the number leaves no room it wraps onto a clipped second line. */}
                <span className="flex h-5 min-w-0 flex-1 flex-wrap content-start overflow-hidden text-sm font-semibold leading-5 text-muted">
                  <span className="h-5 w-0" aria-hidden />
                  <span className="whitespace-nowrap">{martinWord(amount ?? MAX_BET)}</span>
                </span>
                {input !== '' && (
                  <button
                    type="button"
                    onClick={tap(() => {
                      setInput('');
                      field.current?.focus();
                    })}
                    aria-label="Vymazat sázku"
                    title="Vymazat sázku"
                    className={clsx('grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-fg', FOCUS)}
                  >
                    <X className="size-4" strokeWidth={2.6} aria-hidden />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={tap(() => nudge(1))}
                disabled={atMax}
                aria-label="Zvýšit sázku"
                title="Zvýšit sázku"
                className={clsx(stepBtn, FOCUS)}
              >
                <Plus className="size-5" strokeWidth={2.6} aria-hidden />
              </button>
            </div>
          </div>

          {/* 2 · chips add to the bet */}
          <div role="group" aria-labelledby="bet-chips">
            <span id="bet-chips" className={GROUP_LABEL}>
              Přidat k sázce
            </span>
            <div className="flex gap-1.5 @md:gap-2">
              {CHIPS.map(({ value, gold }) => (
                <button
                  key={value}
                  type="button"
                  onClick={tap(() => setCents((amount ?? 0) + value * 100))}
                  disabled={atMax}
                  aria-label={`Přidat ${martins(value * 100)}`}
                  style={{ '--chip': gold } as React.CSSProperties}
                  className={clsx('chip min-w-0 max-w-12 flex-1 text-[11px] tracking-tight @min-[44rem]:size-12 @min-[44rem]:flex-none @min-[44rem]:text-[13px]', FOCUS)}
                >
                  +{value >= 1_000 ? `${value / 1_000}k` : value}
                </button>
              ))}
            </div>
          </div>

          {/* 3 · shortcuts relative to the current amount / the balance */}
          <div role="group" aria-labelledby="bet-quick">
            <span id="bet-quick" className={GROUP_LABEL}>
              Rychlá úprava
            </span>
            <div className="grid grid-cols-3 gap-1.5 @md:gap-2">
              <Quick glyph="½" caption="Polovina" disabled={!amount || amount <= MIN_BET} onClick={tap(() => setCents(Math.max(MIN_BET, (amount ?? 0) / 2)))} />
              <Quick glyph="2×" caption="Dvojnásobek" disabled={!amount || atMax} onClick={tap(() => setCents((amount ?? 0) * 2))} />
              <Quick glyph="Max" caption="Všechno" accent disabled={broke} onClick={tap(setMax)} />
            </div>
          </div>

          <p id="bet-hint" aria-live="polite" className={clsx('col-span-full -mt-0.5 text-xs font-medium', bad ? 'text-red-hi' : 'text-muted', !bad && input.trim() !== '' && '@max-md:hidden')}>
            {hint}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-3 gap-2 @3xl:gap-3">
        {(['red', 'green', 'black'] as const).map((c) => (
          <Column key={c} color={c} open={open} amount={valid ? amount : null} onBet={() => bet(c)} />
        ))}
      </div>
    </div>
  );
}

function Quick({ glyph, caption, accent, disabled, onClick }: { glyph: string; caption: string; accent?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={clsx(
        'btn-ghost flex h-12 cursor-pointer select-none flex-col items-center justify-center gap-0.5 rounded-xl px-2 leading-none @min-[44rem]:w-[84px]',
        accent && 'border-gold/45! text-gold-hi',
        FOCUS,
      )}
    >
      <span className="text-[15px] font-extrabold">{glyph}</span>
      <span className="text-[10px] font-semibold text-muted">{caption}</span>
    </button>
  );
}

const NAME: Record<Color, string> = { red: 'Červená', green: 'Zelená', black: 'Černá' };
/** Accusative, for "Vsadit na …". */
const NAME_ON: Record<Color, string> = { red: 'červenou', green: 'zelenou', black: 'černou' };
const FILL: Record<Color, string> = { red: 'bet-red', green: 'bet-green', black: 'bet-black' };

function players(n: number) {
  return n === 1 ? '1 hráč' : n >= 2 && n <= 4 ? `${n} hráči` : `${n} hráčů`;
}

/**
 * One colour: the bet button and the list of bets.
 * Narrow: the three buttons share a row and the lists stack below (the wrapper is `display: contents`).
 * Wide: three classic columns.
 */
function Column({ color, open, amount, onBet }: { color: Color; open: boolean; amount: number | null; onBet: () => void }) {
  const round = useGame((s) => s.round);
  const last = useGame((s) => s.lastFinished);
  const meId = useGame((s) => s.me?.id);

  const bets = useMemo(() => {
    // One row per player, summed.
    const byUser = new Map<string, BetView>();
    for (const b of round?.bets ?? []) {
      if (b.color !== color) continue;
      const prev = byUser.get(b.user.id);
      byUser.set(b.user.id, prev ? { ...prev, amount: prev.amount + b.amount } : b);
    }
    return [...byUser.values()].sort((a, b) => b.amount - a.amount);
  }, [round?.bets, color]);
  const total = bets.reduce((s, b) => s + b.amount, 0);

  const settled = round?.phase === 'finished' && last?.id === round.id;
  const won = settled && last.color === color;
  const lost = settled && last.color !== color;
  const mult = MULTIPLIER[color];

  return (
    <div className={clsx('contents @3xl:block @3xl:card @3xl:overflow-hidden', won && '@3xl:border-gold/70 @3xl:motion-safe:animate-win')}>
      <button
        type="button"
        onClick={onBet}
        disabled={!open}
        aria-label={amount !== null ? `Vsadit ${martins(amount)} na ${NAME_ON[color]}, výhra ${martins(amount * mult)}` : `Vsadit na ${NAME_ON[color]}`}
        className={clsx(
          'order-1 flex min-h-[107px] w-full cursor-pointer select-none flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-center text-white transition-[filter,opacity,scale] duration-200',
          'enabled:hover:brightness-110 enabled:active:scale-[0.98] disabled:cursor-not-allowed',
          '@3xl:min-h-[76px] @3xl:flex-row @3xl:justify-between @3xl:gap-3 @3xl:rounded-none @3xl:px-4 @3xl:text-left',
          FILL[color],
          FOCUS,
          won && '@max-3xl:outline-2 @max-3xl:outline-offset-2 @max-3xl:outline-gold',
          lost ? 'opacity-40 saturate-50' : !open && !won && 'opacity-60 saturate-[0.65]',
        )}
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-white/85 @3xl:text-[11px]">{won ? 'Padla' : open ? 'Vsadit na' : 'Uzavřeno'}</span>
          <span className="flex items-center justify-center gap-1.5 text-[13px] font-extrabold uppercase tracking-wide @3xl:justify-start @3xl:text-lg @3xl:leading-tight">
            {color === 'green' && <Crown className="size-3.5 shrink-0 @3xl:size-[18px]" strokeWidth={2.6} aria-hidden />}
            {open && !won ? NAME_ON[color] : NAME[color]}
          </span>
        </span>
        <span className="flex min-w-0 max-w-full flex-col items-center gap-1 @3xl:items-end">
          <span className="text-2xl font-black leading-none tabular-nums @3xl:text-[26px]">{mult}×</span>
          {/* Only meaningful while bets are open. The button has a fixed height, so dropping it re-centres the rest without a jump. */}
          {open && (
            <span className="max-w-full truncate rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-semibold leading-tight tabular-nums @3xl:text-[11px]">
              {amount !== null ? `výhra ${formatMartinShort(amount * mult)}` : 'zadej částku'}
            </span>
          )}
        </span>
      </button>

      <div
        className={clsx(
          'order-2 col-span-3 overflow-hidden transition-opacity duration-500 @max-3xl:card',
          lost && 'opacity-60',
          won && '@max-3xl:border-gold/70',
        )}
      >
        <div className="flex items-center gap-2 px-3 py-2.5 text-xs font-bold text-muted @3xl:px-4">
          <span className={clsx('size-2.5 shrink-0 rounded-full @3xl:hidden', DOT[color])} aria-hidden />
          <span className="text-sm text-fg @3xl:hidden">{NAME[color]}</span>
          <span className="flex items-center gap-1.5" title={players(bets.length)}>
            <Users className="size-3.5" aria-hidden />
            <span className="@3xl:hidden">{bets.length}</span>
            <span className="hidden @3xl:inline">{players(bets.length)}</span>
          </span>
          {won && <span className="rounded bg-gold/15 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-gold-hi">Výhra {mult}×</span>}
          <Amount cents={won ? total * mult : total} className={clsx('ml-auto text-sm', won ? 'text-gold-hi' : total ? 'text-fg' : 'text-muted')} coinClass="size-3.5" />
        </div>

        <ul className={clsx('border-t border-line p-1.5 @3xl:max-h-72 @3xl:min-h-24 @3xl:overflow-y-auto', bets.length === 0 && '@max-3xl:hidden')}>
          {bets.length === 0 && <li className="py-6 text-center text-xs font-semibold text-muted">Zatím žádné sázky</li>}
          {bets.map((b) => {
            const me = b.user.id === meId;
            return (
              <li key={b.user.id} className={clsx('flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 motion-safe:animate-fade-up', me && 'bg-gold/8')}>
                <Avatar src={b.user.avatar} name={b.user.name} className="size-6" />
                <span className={clsx('min-w-0 flex-1 truncate text-sm font-semibold', me && 'text-gold-hi')}>
                  {b.user.name}
                  {me && <span className="ml-1.5 text-[10px] font-extrabold uppercase tracking-wider text-gold">ty</span>}
                </span>
                <Amount
                  cents={won ? b.amount * mult : b.amount}
                  className={clsx('text-sm font-bold', won ? 'text-green-hi' : lost ? 'text-muted line-through decoration-1' : 'text-fg')}
                  coinClass="size-3.5"
                />
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
