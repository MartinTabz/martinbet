'use client';

import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { useGame } from '@/lib/game/store';
import { useRoundSounds } from '@/lib/game/useRoundSounds';
import { Strip } from './Strip';
import { RoundStatus } from './RoundStatus';
import { History } from './History';
import { BetBoard } from './BetBoard';

export function Roulette() {
  const roundId = useGame((s) => s.round?.id);
  useRoundSounds();
  return (
    // Container queries: the layout follows the width of the game area, not of the window.
    <div className="@container space-y-3 [-webkit-tap-highlight-color:transparent] sm:space-y-4">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Ruleta</h1>
        </div>
        <div className="flex shrink-0 items-center gap-3 text-xs font-semibold text-muted">
          {roundId !== undefined && <span className="tabular-nums">Kolo #{roundId}</span>}
          <Link
            href="/ferovost"
            className="flex items-center gap-1.5 rounded-md transition-colors hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
          >
            <ShieldCheck className="size-4" aria-hidden />
            Férovost
          </Link>
        </div>
      </header>

      <section className="card space-y-3 p-3 sm:p-4" aria-label="Ruleta">
        <History />
        <Strip />
        <RoundStatus />
      </section>

      <BetBoard />
    </div>
  );
}
