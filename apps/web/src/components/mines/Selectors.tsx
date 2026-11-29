'use client';

import { useRef } from 'react';
import clsx from 'clsx';
import { MINES_GRIDS } from '@martinbet/shared';
import { play } from '@/lib/sound';
import { BombIcon, GemIcon } from './Icons';

const LABEL = 'mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted';

/** Segmented control: 25 / 36 / 49 / 64 tiles. */
export function GridPicker({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <div>
      <span className={LABEL}>Velikost pole</span>
      <div role="radiogroup" aria-label="Velikost pole" className={clsx('grid grid-cols-4 gap-1 rounded-xl border border-line bg-bg p-1', disabled && 'opacity-60')}>
        {MINES_GRIDS.map((n) => {
          const on = n === value;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled}
              onClick={() => {
                if (on) return;
                onChange(n);
                play('ui');
              }}
              className={clsx(
                'h-10 rounded-lg text-sm font-bold tabular-nums transition-colors disabled:cursor-not-allowed',
                on ? 'btn-gold' : 'text-muted enabled:hover:bg-raised enabled:hover:text-fg',
              )}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Gems ⟷ mines slider (like RainBet): the thumb sets how many gems there are; moving it left adds mines.
 */
export function MinesSlider({ tiles, mines, onChange, disabled }: { tiles: number; mines: number; onChange: (m: number) => void; disabled?: boolean }) {
  const gems = tiles - mines;
  const pct = ((gems - 1) / (tiles - 2)) * 100;
  const lastTick = useRef(0);

  return (
    <div>
      <span className={LABEL}>Počet min</span>
      <div className={clsx('flex h-12 items-center gap-2.5 rounded-xl border border-line bg-bg px-1.5', disabled && 'opacity-60')}>
        <span className="flex h-9 min-w-[3.75rem] items-center justify-center gap-1.5 rounded-lg border border-green/30 bg-green/10 px-2 text-sm font-extrabold tabular-nums text-green-hi">
          <GemIcon className="size-4 drop-shadow-none" />
          {gems}
        </span>
        <input
          type="range"
          min={1}
          max={tiles - 1}
          step={1}
          value={gems}
          disabled={disabled}
          aria-label="Počet drahokamů (zbytek jsou miny)"
          aria-valuetext={`${gems} drahokamů, ${mines} min`}
          onChange={(e) => {
            onChange(tiles - Number(e.target.value));
            const now = performance.now();
            if (now - lastTick.current > 35) {
              play('tick', { rate: 0.9 + (Number(e.target.value) / tiles) * 0.5 });
              lastTick.current = now;
            }
          }}
          className="mines-range min-w-0 flex-1"
          style={{ '--pct': `${pct}%` } as React.CSSProperties}
        />
        <span className="flex h-9 min-w-[3.75rem] items-center justify-center gap-1.5 rounded-lg border border-red/35 bg-red/10 px-2 text-sm font-extrabold tabular-nums text-red-hi">
          {mines}
          <BombIcon className="size-4 drop-shadow-none" />
        </span>
      </div>
    </div>
  );
}
