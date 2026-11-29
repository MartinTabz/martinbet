'use client';

import clsx from 'clsx';
import { TIMING } from '@martinbet/shared';
import { useGame } from '@/lib/game/store';
import { useServerNow } from '@/lib/game/useNow';

const COLOR_NAME = { red: 'červená', black: 'černá', green: 'zelená' } as const;

export function RoundStatus() {
  const round = useGame((s) => s.round);
  const last = useGame((s) => s.lastFinished);
  const now = useServerNow(round?.phase === 'betting');

  let text: React.ReactNode = 'Připojuji…';
  let progress = 0;
  let tone = 'bg-gold';

  if (round) {
    switch (round.phase) {
      case 'waiting':
        text = (
          <>
            Čekám na první sázku<span className="hidden sm:inline"> – pak se roztočí za 15 s</span>
          </>
        );
        break;
      case 'betting': {
        const left = Math.max(0, (round.bettingEndsAt ?? now) - now);
        progress = left / TIMING.bettingMs;
        text = (
          <>
            Točí se za <span className="tabular-nums text-gold-hi">{(left / 1000).toFixed(1).replace('.', ',')} s</span>
          </>
        );
        break;
      }
      case 'locked':
        text = (
          <>
            Sázky uzavřené · čekám na veřejnou náhodu<span className="hidden sm:inline"> (drand #{round.drandRound})</span>
          </>
        );
        tone = 'bg-muted';
        break;
      case 'rolling':
        text = 'Točí se…';
        break;
      case 'finished':
        if (last?.id === round.id) {
          text = (
            <>
              Padlo{' '}
              <span className={clsx(last.color === 'red' && 'text-red-hi', last.color === 'black' && 'text-fg', last.color === 'green' && 'text-green-hi')}>
                {last.number} · {COLOR_NAME[last.color]}
              </span>
            </>
          );
        }
        break;
    }
  }

  return (
    <div className="relative h-10 overflow-hidden rounded-lg border border-line bg-bg">
      <div
        className={clsx('absolute inset-y-0 left-0 opacity-25 transition-[width] duration-75 ease-linear', tone)}
        style={{ width: `${progress * 100}%` }}
      />
      <div className="relative flex h-full items-center justify-center px-3 text-center text-xs font-bold uppercase tracking-wide text-muted sm:text-sm">
        <span>{text}</span>
      </div>
    </div>
  );
}
