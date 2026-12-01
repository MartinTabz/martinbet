'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { DICE_OUTCOMES, diceTargetRange, formatDice, type DiceSide } from '@martinbet/shared';
import { play } from '@/lib/sound';

const THUMB = 34;
const MARKS = [0, 25, 50, 75, 100];
const BAR = {
  lose: { background: 'var(--color-red)', boxShadow: '0 0 14px -2px rgb(224 67 75 / 0.7)' },
  win: { background: 'var(--color-green)', boxShadow: '0 0 14px -2px rgb(34 180 106 / 0.7)' },
} as const;
/** Same inset as the track inside its box (border + padding), so scale and ticks line up. */
const INSET = 'mx-[9px] sm:mx-[11px]';
/** Left edge of value x (0–1) inside the track, leaving half a thumb at both ends. */
const pos = (x: number) => `calc(${THUMB / 2}px + ${x} * (100% - ${THUMB}px))`;

export interface DiceResult {
  key: number;
  roll: number;
  win: boolean;
}

/** How long the tag runs from the previous roll to the new one. */
const ROLL_MS = 380;
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * The roll line 0–100: the losing part red, the winning part green, a draggable grip on the target
 * and the last roll as a tag above the line. Dragging, clicking and the keyboard (arrows ±0,01,
 * Shift ±1, PageUp/Down ±10) move the target.
 *
 * A new roll runs the tag from the previous roll to the new one while its number counts and ticks;
 * the colour (win / loss) is revealed only when it lands, then `onLanded` fires.
 */
export function DiceSlider({
  side,
  target,
  onChange,
  result,
  onLanded,
  disabled,
}: {
  side: DiceSide;
  target: number;
  onChange: (t: number) => void;
  result: DiceResult | null;
  onLanded?: (r: DiceResult) => void;
  disabled?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const lastTick = useRef(0);
  const [min, max] = diceTargetRange(side);
  const clamp = (t: number) => Math.min(max, Math.max(min, Math.round(t)));
  const f = target / DICE_OUTCOMES;

  // The rolling tag: shown value and whether it has landed.
  const [shown, setShown] = useState<number | null>(null);
  const [landed, setLanded] = useState(true);
  const shownRef = useRef(5000);
  const landedCb = useRef(onLanded);
  landedCb.current = onLanded;
  useEffect(() => {
    if (!result) return;
    const from = shownRef.current;
    const to = result.roll;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    let raf = 0;
    let lastTickAt = 0;
    let lastTickVal = from;
    setLanded(false);
    const frame = (now: number) => {
      const p = reduce ? 1 : Math.min(1, (now - start) / ROLL_MS);
      const v = Math.round(from + (to - from) * easeOut(p));
      shownRef.current = v;
      setShown(v);
      // Counter ticks: denser and higher as the tag slows down towards the result.
      if (p < 1 && now - lastTickAt > 26 + p * 30 && Math.abs(v - lastTickVal) > 40) {
        play('tick', { rate: 1.1 + p * 0.9, volume: 0.55 + p * 0.25 });
        lastTickAt = now;
        lastTickVal = v;
      }
      if (p < 1) raf = requestAnimationFrame(frame);
      else {
        setLanded(true);
        landedCb.current?.(result);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [result]);

  function set(t: number) {
    const v = clamp(t);
    if (v === target) return;
    onChange(v);
    const now = performance.now();
    if (now - lastTick.current > 35) {
      play('tick', { rate: 0.85 + (v / DICE_OUTCOMES) * 0.6 });
      lastTick.current = now;
    }
  }

  function fromPointer(clientX: number) {
    const r = track.current!.getBoundingClientRect();
    const x = (clientX - r.left - THUMB / 2) / (r.width - THUMB);
    set(Math.min(1, Math.max(0, x)) * DICE_OUTCOMES);
  }

  return (
    <div className={clsx('select-none', disabled && 'opacity-70')}>
      <div className="rounded-2xl border border-line bg-bg/80 p-2 shadow-[inset_0_2px_8px_rgb(0_0_0/0.35)] sm:p-2.5">
        <div
          ref={track}
          className={clsx('relative h-10 touch-none', disabled ? 'cursor-not-allowed' : 'cursor-pointer')}
          onPointerDown={(e) => {
            if (disabled || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            fromPointer(e.clientX);
          }}
          onPointerMove={(e) => {
            if (disabled || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            fromPointer(e.clientX);
          }}
        >
          {/* Bar */}
          <span className="absolute top-1/2 h-3 -translate-y-1/2 rounded-l-full" style={{ left: THUMB / 2 - 6, width: `calc(${f} * (100% - ${THUMB}px) + 6px)`, ...BAR[side === 'over' ? 'lose' : 'win'] }} />
          <span className="absolute top-1/2 h-3 -translate-y-1/2 rounded-r-full" style={{ left: pos(f), right: THUMB / 2 - 6, ...BAR[side === 'over' ? 'win' : 'lose'] }} />

          {/* Grip */}
          <span
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={side === 'over' ? 'Hodit nad' : 'Hodit pod'}
            aria-valuemin={min / 100}
            aria-valuemax={max / 100}
            aria-valuenow={target / 100}
            aria-valuetext={formatDice(target)}
            aria-disabled={disabled}
            onKeyDown={(e) => {
              if (disabled) return;
              const step = e.key.startsWith('Page') ? 1000 : e.shiftKey ? 100 : 1;
              const d = { ArrowRight: step, ArrowUp: step, PageUp: step, ArrowLeft: -step, ArrowDown: -step, PageDown: -step }[e.key];
              if (d === undefined) return;
              e.preventDefault();
              set(target + d);
            }}
            className="absolute top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-[3px] rounded-lg bg-white shadow-[0_3px_10px_rgb(0_0_0/0.5)] outline-none transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold active:scale-105"
            style={{ left: pos(f), width: THUMB, height: THUMB }}
          >
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-3.5 w-[2px] rounded-full bg-[#2a2b30]" />
            ))}
          </span>

          {/* Last roll */}
          {result && shown !== null && (
            <span aria-hidden className="pointer-events-none absolute bottom-full z-20 mb-5 -translate-x-1/2" style={{ left: pos(shown / DICE_OUTCOMES) }}>
              <span
                key={landed ? `${result.key}-in` : result.key}
                className={clsx(
                  'relative flex h-10 min-w-[4.5rem] items-center justify-center rounded-xl border-2 px-2.5 text-base font-extrabold tabular-nums shadow-lg sm:h-11 sm:min-w-20 sm:text-lg',
                  !landed
                    ? 'border-line bg-raised text-fg'
                    : result.win
                      ? 'border-green-hi bg-[color-mix(in_oklab,var(--color-green)_28%,var(--color-card))] text-green-hi shadow-[0_0_28px_-6px_rgb(63_209_133/0.8)] motion-safe:animate-pop'
                      : 'border-red-hi bg-[color-mix(in_oklab,var(--color-red)_24%,var(--color-card))] text-red-hi shadow-[0_0_28px_-6px_rgb(240_100_107/0.7)] motion-safe:animate-pop',
                )}
              >
                {formatDice(shown)}
                <span
                  className={clsx(
                    'absolute left-1/2 top-full size-0 -translate-x-1/2 border-x-[7px] border-t-[7px] border-x-transparent',
                    !landed ? 'border-t-line' : result.win ? 'border-t-green-hi' : 'border-t-red-hi',
                  )}
                />
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Scale + target under the grip */}
      <div className={clsx('relative h-7', INSET)}>
        {MARKS.map((m) => (
          <span key={m} className="absolute top-1.5 flex -translate-x-1/2 flex-col items-center gap-1" style={{ left: pos(m / 100) }}>
            <span className="h-1.5 w-px bg-line" />
            <span className="text-[11px] font-bold leading-none tabular-nums text-dim sm:text-xs">{m}</span>
          </span>
        ))}
      </div>
      <div className={clsx('relative h-9', INSET)}>
        <span
          className="absolute top-2 -translate-x-1/2 text-lg font-extrabold tabular-nums text-fg sm:text-xl"
          style={{ left: `clamp(2rem, ${pos(f)}, calc(100% - 2rem))` }}
        >
          {formatDice(target)}
        </span>
      </div>
    </div>
  );
}
