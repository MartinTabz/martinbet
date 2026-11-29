'use client';

import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { useGame } from '@/lib/game/store';
import { Strip } from './Strip';
import { RoundStatus } from './RoundStatus';
import { History } from './History';
import { BetBoard } from './BetBoard';

export function Roulette() {
  const round = useGame((s) => s.round);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Ruleta</h1>
          <p className="mt-1 text-sm text-muted">Červená a černá 2×, zelená 14×.</p>
        </div>
        {round && (
          <Link href="/ferovost" className="flex items-center gap-1.5 text-xs font-semibold text-dim hover:text-gold" title={`Hash seedu: ${round.seedHash}`}>
            <ShieldCheck className="size-4" />
            Kolo #{round.id} · <span className="font-mono">{round.seedHash.slice(0, 10)}…</span>
          </Link>
        )}
      </div>

      <div className="card space-y-3 p-3 sm:p-4">
        <History />
        <Strip />
        <RoundStatus />
      </div>

      <BetBoard />
    </div>
  );
}
