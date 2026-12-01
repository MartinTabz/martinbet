'use client';

import Link from 'next/link';
import clsx from 'clsx';
import { formatCrash } from '@martinbet/shared';
import { useCrash } from '@/lib/game/crash';

/** Colour of a crash point: red under 2×, green up to 10×, gold above. */
export function crashTone(x100: number) {
  if (x100 < 200) return 'border-red/30 bg-red/10 text-red-hi';
  if (x100 < 1000) return 'border-green/30 bg-green/10 text-green-hi';
  return 'border-gold/40 bg-gold/15 text-gold-hi';
}

export function CrashHistory() {
  const history = useCrash((s) => s.history);
  const last = history.slice(-16).reverse();
  return (
    <div className="-m-1 flex min-w-0 items-center gap-1 overflow-hidden p-1 sm:gap-1.5">
      <span className="mr-1.5 hidden shrink-0 text-[11px] font-bold uppercase tracking-wider text-muted sm:inline">Poslední kola</span>
      {last.length === 0 && <span className="text-xs font-semibold text-muted">Zatím žádná kola</span>}
      {last.map((h, i) => (
        <Link
          key={h.id}
          href={`/ferovost?crash=${h.id}`}
          title={`Kolo #${h.id}: ${formatCrash(h.crash)}`}
          className={clsx(
            'shrink-0 rounded-md border px-2 py-1 text-xs font-extrabold tabular-nums transition-[filter] hover:brightness-125',
            crashTone(h.crash),
            i === 0 && 'motion-safe:animate-pop',
            i > 9 && 'hidden sm:block',
          )}
        >
          {formatCrash(h.crash)}
        </Link>
      ))}
    </div>
  );
}
