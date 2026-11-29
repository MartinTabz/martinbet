'use client';

import Link from 'next/link';
import clsx from 'clsx';
import { Crown } from 'lucide-react';
import type { Color } from '@martinbet/shared';
import { useGame } from '@/lib/game/store';

export const DOT: Record<Color, string> = {
  red: 'bg-gradient-to-b from-red-hi to-red',
  black: 'bg-gradient-to-b from-black-hi to-black',
  green: 'bg-gradient-to-b from-green-hi to-green',
};

const NAME: Record<Color, string> = { red: 'červená', black: 'černá', green: 'zelená' };

export function History() {
  const history = useGame((s) => s.history);
  const last = history.slice(-10).reverse();
  const counts = { red: 0, black: 0, green: 0 };
  for (const h of history) counts[h.color]++;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
      {/* Clipped rather than scrolled: on very narrow screens the oldest results simply drop off. */}
      <div className="-m-1 flex min-w-0 max-w-full items-center gap-1 overflow-hidden p-1 sm:gap-1.5">
        <span className="mr-1.5 hidden text-[11px] font-bold uppercase tracking-wider text-muted sm:inline">Poslední kola</span>
        {last.length === 0 && <span className="text-xs font-semibold text-muted">Zatím žádná kola</span>}
        {last.map((h, i) => (
          <Link
            key={h.id}
            href={`/ferovost?kolo=${h.id}`}
            title={`Kolo #${h.id}`}
            aria-label={`Kolo ${h.id}: ${h.number}, ${NAME[h.color]}`}
            // Older results fade out, so the direction of time is obvious.
            style={{ opacity: i === 0 ? 1 : Math.max(0.55, 0.96 - i * 0.04) }}
            className={clsx(
              'grid shrink-0 place-items-center rounded-full font-extrabold tabular-nums text-white transition hover:opacity-100! hover:ring-2 hover:ring-gold focus-visible:opacity-100! focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold',
              DOT[h.color],
              i === 0
                ? 'mx-1 size-8 text-xs ring-2 ring-gold ring-offset-2 ring-offset-card motion-safe:animate-pop sm:size-9 sm:text-sm'
                : 'size-7 text-[11px] sm:size-8 sm:text-xs',
            )}
          >
            {h.color === 'green' ? <Crown className="size-3.5 sm:size-4" strokeWidth={2.6} aria-hidden /> : h.number}
          </Link>
        ))}
      </div>

      {history.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          <span className="mr-1 whitespace-nowrap font-semibold text-muted">
            {history.length >= 5 ? `Posledních ${history.length} kol` : 'Zatím padlo'}
          </span>
          {(['red', 'green', 'black'] as const).map((c) => (
            <span
              key={c}
              title={`${NAME[c]}: ${counts[c]}×`}
              className="flex h-7 items-center gap-1.5 rounded-full border border-line bg-bg px-2.5 tabular-nums"
            >
              <span className={clsx('size-2.5 rounded-full', DOT[c])} aria-hidden />
              <span className="sr-only">{NAME[c]}</span>
              {counts[c]}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
