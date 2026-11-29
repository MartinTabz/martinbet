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

export function History() {
  const history = useGame((s) => s.history);
  const last = history.slice(-10).reverse();
  const counts = { red: 0, black: 0, green: 0 };
  for (const h of history) counts[h.color]++;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="mr-1 hidden text-xs font-bold uppercase tracking-wide text-dim sm:inline">Předchozí</span>
        {last.length === 0 && <span className="text-xs text-dim">Zatím žádná kola</span>}
        {last.map((h, i) => (
          <Link
            key={h.id}
            href={`/ferovost?kolo=${h.id}`}
            title={`Kolo #${h.id}`}
            className={clsx(
              'grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-extrabold text-white ring-gold/0 transition hover:ring-2 hover:ring-gold sm:size-8',
              DOT[h.color],
              i === 0 && 'animate-pop',
            )}
          >
            {h.color === 'green' ? <Crown className="size-3.5" strokeWidth={2.6} /> : h.number}
          </Link>
        ))}
      </div>
      <div className="flex items-center gap-3 text-xs font-bold text-muted">
        <span className="text-dim">Posledních 100:</span>
        {(['red', 'green', 'black'] as const).map((c) => (
          <span key={c} className="flex items-center gap-1.5">
            <span className={clsx('size-3 rounded-full', DOT[c])} />
            {counts[c]}
          </span>
        ))}
      </div>
    </div>
  );
}
