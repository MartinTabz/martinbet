'use client';

import { useRef } from 'react';
import clsx from 'clsx';
import { Crown } from 'lucide-react';
import { PLINKO_RISKS, PLINKO_RISK_LABEL, type PlinkoRisk } from '@martinbet/shared';
import { play } from '@/lib/sound';

export const LABEL = 'mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted';

export function RiskPicker({ value, onChange, disabled }: { value: PlinkoRisk; onChange: (r: PlinkoRisk) => void; disabled?: boolean }) {
  return (
    <div>
      <span className={LABEL}>Riziko</span>
      <div
        role="radiogroup"
        aria-label="Riziko"
        className={clsx('grid grid-cols-4 gap-1 rounded-xl border border-line bg-bg p-1', disabled && 'opacity-60')}
      >
        {PLINKO_RISKS.map((r) => {
          const on = r === value;
          return (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled}
              onClick={() => {
                if (on) return;
                onChange(r);
                play('ui');
              }}
              className={clsx(
                'flex h-10 items-center justify-center gap-1 rounded-lg text-[13px] font-bold transition-colors disabled:cursor-not-allowed',
                on ? 'btn-gold' : r === 'martin' ? 'text-gold enabled:hover:bg-raised' : 'text-muted enabled:hover:bg-raised enabled:hover:text-fg',
              )}
            >
              {r === 'martin' && <Crown className="size-3.5 shrink-0" aria-hidden />}
              {PLINKO_RISK_LABEL[r]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const THUMB = 28;

/**
 * RainBet-style slider: a value box, a track (optionally split into one segment per value) and a
 * square grip. A transparent native range input on top does dragging, clicking and the keyboard.
 */
export function TrackSlider({
  label,
  min,
  max,
  value,
  onChange,
  disabled,
  segmented,
  display,
  valueText,
  after,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  segmented?: boolean;
  display?: string;
  valueText?: string;
  after?: React.ReactNode;
}) {
  const f = (value - min) / (max - min);
  const pos = (x: number) => `calc(${THUMB / 2}px + ${x} * (100% - ${THUMB}px))`;
  const lastTick = useRef(0);
  const n = max - min + 1;

  return (
    <div>
      <span className={LABEL}>{label}</span>
      <div className={clsx('flex h-12 items-stretch overflow-hidden rounded-xl border border-line bg-bg', disabled && 'opacity-60')}>
        <span className="grid min-w-12 place-items-center border-r border-line px-2 text-sm font-extrabold tabular-nums">{display ?? value}</span>
        <div className="relative mx-2.5 flex-1">
          {segmented ? (
            Array.from({ length: n }, (_, i) => {
              const x = i / (n - 1);
              const w = `calc((100% - ${THUMB}px) / ${n - 1} - 4px)`;
              return (
                <span
                  key={i}
                  className={clsx(
                    'absolute top-1/2 h-2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors',
                    x <= f ? 'bg-gold' : 'bg-raised',
                  )}
                  style={{ left: pos(x), width: w }}
                />
              );
            })
          ) : (
            <>
              <span className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-raised" style={{ left: THUMB / 2, right: THUMB / 2 }} />
              <span
                className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-gold"
                style={{ left: THUMB / 2, width: `calc(${f} * (100% - ${THUMB}px))` }}
              />
            </>
          )}
          <input
            type="range"
            min={min}
            max={max}
            step={1}
            value={value}
            disabled={disabled}
            aria-label={label}
            aria-valuetext={valueText}
            onChange={(e) => {
              onChange(Number(e.target.value));
              const now = performance.now();
              if (now - lastTick.current > 35) {
                play('tick', { rate: 0.9 + ((Number(e.target.value) - min) / (max - min)) * 0.5 });
                lastTick.current = now;
              }
            }}
            className="peer absolute inset-0 z-10 h-full w-full cursor-pointer appearance-none opacity-0 disabled:cursor-not-allowed"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-[3px] rounded-[7px] bg-white shadow-[0_2px_6px_rgb(0_0_0/0.4)] transition-transform peer-active:scale-105 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold"
            style={{ left: pos(f), width: THUMB, height: THUMB }}
          >
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-3 w-[2px] rounded-full bg-[#2a2b30]" />
            ))}
          </span>
        </div>
        {after}
      </div>
    </div>
  );
}
