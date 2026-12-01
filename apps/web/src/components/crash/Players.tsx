'use client';

import clsx from 'clsx';
import { Users } from 'lucide-react';
import { formatCrash, formatMartin, martins } from '@martinbet/shared';
import { useCrash } from '@/lib/game/crash';
import { useGame } from '@/lib/game/store';
import { Avatar } from '@/components/ui/Avatar';
import { Amount, Coin } from '@/components/ui/Coin';

export function Players() {
  const round = useCrash((s) => s.round);
  const meId = useGame((s) => s.me?.id);
  const bets = [...(round?.bets ?? [])].sort((a, b) => {
    if (a.user.id === meId) return -1;
    if (b.user.id === meId) return 1;
    return (b.payout ?? 0) - (a.payout ?? 0) || b.amount - a.amount;
  });
  const total = bets.reduce((s, b) => s + b.amount, 0);
  const crashed = round?.phase === 'crashed';

  return (
    <section className="card overflow-hidden" aria-label="Hráči v kole">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-extrabold">
          <Users className="size-4 text-muted" aria-hidden />
          Hráči v kole <span className="tabular-nums text-muted">{bets.length}</span>
        </h2>
        <Amount cents={total} className="text-sm font-bold text-muted" coinClass="size-3.5" />
      </header>
      {bets.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-dim">Zatím nikdo nevsadil.</p>
      ) : (
        <ul className="divide-y divide-line">
          {bets.map((b) => {
            const mine = b.user.id === meId;
            const lost = crashed && b.cashout === null;
            return (
              <li
                key={b.id}
                className={clsx(
                  'flex items-center gap-3 px-4 py-2 text-sm motion-safe:animate-fade-up',
                  mine && 'bg-gold/5',
                  b.cashout !== null && 'bg-green/5',
                )}
              >
                <Avatar src={b.user.avatar} name={b.user.name} className="size-7" />
                <span className={clsx('min-w-0 flex-1 truncate font-semibold', mine && 'text-gold-hi')}>{b.user.name}</span>
                <span className="flex items-center gap-1 tabular-nums text-muted">
                  <Coin className="size-3.5 opacity-70" />
                  {formatMartin(b.amount)}
                </span>
                <span className="w-16 text-right font-extrabold tabular-nums">
                  {b.cashout !== null ? <span className="text-green-hi">{formatCrash(b.cashout)}</span> : <span className="text-dim">–</span>}
                </span>
                <span
                  className={clsx(
                    'hidden w-28 text-right font-bold tabular-nums sm:block',
                    b.cashout !== null ? 'text-green-hi' : lost ? 'text-red-hi' : 'text-dim',
                  )}
                >
                  {b.cashout !== null ? `+${formatMartin(b.payout ?? 0)}` : lost ? `−${formatMartin(b.amount)}` : 've hře'}
                </span>
                <span className="sr-only">{b.cashout !== null ? `vybral za ${martins(b.payout ?? 0)}` : lost ? 'prohrál' : 've hře'}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
