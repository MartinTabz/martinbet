'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { parseMartin, toInput, type PokerView } from '@martinbet/shared';
import { act, usePoker } from '@/lib/game/poker';
import { serverNow } from '@/lib/game/store';
import { play } from '@/lib/sound';
import { chips } from './layout';

const fmt = chips;

/** Fold / Check-Call / Bet-Raise for the player on turn. Keys: F, C, R. */
export function ActionBar({ table }: { table: PokerView }) {
  const busy = usePoker((s) => s.busy);
  const o = table.options!;
  const seat = table.seats[table.turn!]!;
  const czk = table.config.currency === 'czk';
  const unit = czk ? ' Kč' : '';

  const maxBet = Math.max(0, ...table.seats.map((s) => s.bet));
  const pot = table.pots.reduce((s, p) => s + p.amount, 0) + table.seats.reduce((s, x) => s + x.bet, 0);
  const clamp = (v: number) => Math.max(o.minTo, Math.min(o.maxTo, Math.round(v)));
  /** Raise to: call first, then the fraction of the pot after the call. */
  const potRaise = (frac: number) => clamp(maxBet + frac * (pot + (maxBet - seat.bet)));

  const [input, setInput] = useState(() => toInput(o.minTo));
  const key = `${table.handId}-${table.turn}-${o.minTo}-${o.maxTo}`;
  useEffect(() => setInput(toInput(o.minTo)), [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const parsed = parseMartin(input);
  const to = parsed === null ? null : parsed;
  const validTo = to !== null && to >= o.minTo && to <= o.maxTo;
  const allIn = validTo && to === o.maxTo;
  const opening = maxBet === 0;
  const fill = o.maxTo > o.minTo && to !== null ? Math.round(((clamp(to) - o.minTo) / (o.maxTo - o.minTo)) * 100) : 100;

  const actions = useRef({ fold: () => {}, call: () => {}, raise: () => {} });
  actions.current = {
    fold: () => void act('fold'),
    call: () => void act(o.canCheck ? 'check' : 'call'),
    raise: () => {
      if (!o.canRaise || !validTo) return;
      void act(allIn ? 'allin' : 'raise', to);
    },
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as HTMLElement).closest('input:not([type=range]), textarea')) return;
      const a = actions.current;
      if (e.code === 'KeyF') a.fold();
      else if (e.code === 'KeyC') a.call();
      else if (e.code === 'KeyR') a.raise();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Countdown beeps in the last 3 seconds.
  useEffect(() => {
    const d = table.deadline;
    if (!d) return;
    const timers = [3, 2, 1].map((sec) => {
      const at = d - sec * 1000 - serverNow();
      return at > 0 ? setTimeout(() => play('count', { rate: sec === 1 ? 1.25 : 1 }), at) : null;
    });
    return () => timers.forEach((x) => x && clearTimeout(x));
  }, [table.deadline]);

  return (
    <div className="space-y-2.5">
      {o.canRaise && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-2">
            <input
              type="range"
              min={o.minTo}
              max={o.maxTo}
              step={1}
              value={to !== null ? clamp(to) : o.minTo}
              onChange={(e) => setInput(toInput(Number(e.target.value)))}
              className="pk-range min-w-0 flex-1"
              style={{ '--pk-fill': `${fill}%` } as React.CSSProperties}
              aria-label="Výše sázky"
              disabled={o.maxTo === o.minTo}
            />
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              inputMode="decimal"
              aria-label="Sázka na"
              className={clsx('h-9 w-24 rounded-lg border bg-bg px-2 text-right text-sm font-extrabold tabular-nums outline-none', validTo ? 'border-line focus:border-gold/60' : 'border-red/60')}
            />
          </div>
          <div className="grid grid-cols-4 gap-1.5 sm:flex">
            {(
              [
                ['½ banku', potRaise(0.5)],
                ['¾ banku', potRaise(0.75)],
                ['Bank', potRaise(1)],
                ['All-in', o.maxTo],
              ] as const
            ).map(([label, v]) => (
              <button
                key={label}
                onClick={() => {
                  setInput(toInput(v));
                  play('click');
                }}
                className={clsx('btn-ghost h-9 whitespace-nowrap rounded-lg px-2 text-xs', to === v && 'border-gold/50 text-gold-hi')}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        <button onClick={actions.current.fold} disabled={busy} className="h-12 rounded-xl border border-red/40 bg-red/15 text-sm font-extrabold text-red-hi transition-colors hover:bg-red/25 disabled:opacity-50 sm:text-base">
          Fold <kbd className="ml-1 hidden text-[10px] font-bold opacity-50 sm:inline">F</kbd>
        </button>
        <button onClick={actions.current.call} disabled={busy} className="btn-ghost h-12 rounded-xl text-sm font-extrabold sm:text-base">
          {o.canCheck ? 'Check' : o.toCall >= seat.stack ? `All-in ${fmt(o.toCall)}${unit}` : `Call ${fmt(o.toCall)}${unit}`}
          <kbd className="ml-1 hidden text-[10px] font-bold opacity-50 sm:inline">C</kbd>
        </button>
        <button
          onClick={actions.current.raise}
          disabled={busy || !o.canRaise || !validTo}
          className={clsx('h-12 rounded-xl text-sm sm:text-base', czk ? 'btn-silver' : 'btn-gold')}
        >
          {!o.canRaise ? 'Raise nejde' : allIn ? `All-in ${fmt(o.maxTo)}${unit}` : `${opening ? 'Bet' : 'Raise na'} ${validTo ? fmt(to!) : '…'}${unit}`}
          <kbd className="ml-1 hidden text-[10px] font-bold opacity-50 sm:inline">R</kbd>
        </button>
      </div>
    </div>
  );
}
