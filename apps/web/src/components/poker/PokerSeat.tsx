'use client';

import clsx from 'clsx';
import { chips } from './layout';
import { Plus } from 'lucide-react';
import type { Card, PokerMove, PokerSeatView, PokerView } from '@martinbet/shared';
import { Avatar } from '@/components/ui/Avatar';
import { PlayingCard } from '@/components/blackjack/PlayingCard';
import { TimerBar } from '@/components/bjtable/parts';


export const MOVE_LABEL: Record<PokerMove, string> = {
  fold: 'Fold',
  check: 'Check',
  call: 'Call',
  bet: 'Bet',
  raise: 'Raise',
  allin: 'All-in',
  sb: 'Small blind',
  bb: 'Big blind',
  timeout: 'Čas vypršel',
  win: 'Vyhrává',
};

const MOVE_TONE: Partial<Record<PokerMove, string>> = {
  fold: 'bg-raised text-muted',
  raise: 'bg-gold text-on-gold',
  bet: 'bg-gold text-on-gold',
  allin: 'bg-red text-white',
  timeout: 'bg-red/80 text-white',
  win: 'bg-green text-white',
};

const same = (a: Card, b: Card) => a.rank === b.rank && a.suit === b.suit;

export function PokerSeat({
  seat: s,
  table,
  me,
  hole,
  canSit,
  onSit,
  blind,
}: {
  seat: PokerSeatView;
  table: PokerView;
  me: boolean;
  /** My own cards (face up). */
  hole: Card[] | null;
  canSit: boolean;
  onSit: () => void;
  blind: 'SB' | 'BB' | null;
}) {
  if (!s.user) {
    return canSit ? (
      <button
        onClick={onSit}
        className="group grid size-14 place-items-center rounded-full border-2 border-dashed border-gold/40 bg-bg/80 text-gold transition-colors hover:border-gold hover:bg-gold/10 sm:size-16"
        aria-label={`Sednout si na místo ${s.index + 1}`}
        title="Sednout si"
      >
        <span className="flex flex-col items-center gap-0.5 text-[8px] font-bold uppercase leading-none tracking-wide sm:text-[9px]">
          <Plus className="size-3.5" />
          Sednout
        </span>
      </button>
    ) : (
      <div className="grid size-12 place-items-center rounded-full border border-dashed border-line bg-bg/60 text-[10px] font-bold text-dim sm:size-14">{s.index + 1}</div>
    );
  }

  const turn = table.turn === s.index && table.deadline !== null && table.timerMs !== null;
  const showdown = table.phase === 'showdown';
  const faceUp = s.cards ?? (me ? hole : null);
  const cards: (Card | null)[] | null = faceUp ?? (s.hasCards ? [null, null] : null);
  const best = showdown && s.won > 0 ? s.best : null;
  const fresh = s.last && s.last.move !== 'win';
  const czk = table.config.currency === 'czk';

  return (
    <div className={clsx('relative flex w-[92px] flex-col items-center sm:w-[118px]', (s.folded || s.sittingOut || s.away) && !showdown && 'opacity-55')}>
      {/* cards */}
      <div className={clsx('flex h-[calc(var(--bj-w)*0.9)] items-end justify-center', me ? 'pk-me' : 'pk-seat')}>
        {cards && !(s.folded && !me) && (
          <div className={clsx('flex', !me && !faceUp && '-space-x-[40%]', me && '-space-x-[18%]', faceUp && !me && '-space-x-[22%]')}>
            {cards.map((c, i) => (
              <div
                key={`${table.handId}-${i}`}
                className={clsx('transition-transform', i === 0 ? '-rotate-6' : 'rotate-6', s.folded && 'opacity-50')}
              >
                <PlayingCard card={c} className={clsx('pk-deal', best && c && best.some((b) => same(b, c)) && 'rounded-[10%/7%] ring-2 ring-gold')} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* plate */}
      <div
        className={clsx(
          'relative z-10 -mt-3 w-full rounded-xl border bg-panel/95 px-1.5 pb-1 pt-1.5 text-center shadow-xl backdrop-blur transition-[border-color,box-shadow] sm:px-2',
          turn ? 'border-gold shadow-[0_0_24px_-4px_rgb(245_184_46/0.7)]' : s.won > 0 && showdown ? 'border-green' : me ? 'border-gold/35' : 'border-line',
        )}
      >
        <div className="flex items-center gap-1.5">
          <Avatar src={s.user.avatar} name={s.user.name} className="size-6 sm:size-8" />
          <div className="min-w-0 flex-1 text-left">
            <p className={clsx('truncate text-[11px] font-bold leading-tight sm:text-xs', me && 'text-gold-hi')}>{s.user.name}</p>
            <p className={clsx('truncate text-[11px] font-extrabold tabular-nums leading-tight sm:text-[13px]', czk ? 'text-silver' : 'text-fg')}>
              {s.allIn && !showdown ? <span className="text-red-hi">All-in</span> : chips(s.stack)}
            </p>
          </div>
        </div>
        {turn && <TimerBar deadline={table.deadline!} total={table.timerMs!} className="mt-1" />}
        {blind && (
          <span className="absolute -right-1.5 -top-2 rounded-full border border-line bg-bg px-1 text-[9px] font-black text-muted sm:text-[10px]">{blind}</span>
        )}
      </div>

      {/* status under the plate */}
      <div className="mt-0.5 flex h-4 items-center justify-center gap-1">
        {showdown && s.won > 0 ? (
          <span className="rounded-full bg-green px-1.5 text-[10px] font-extrabold text-white sm:text-[11px]">+{chips(s.won)}</span>
        ) : null}
        {showdown && s.handName ? <span className="truncate text-[10px] font-bold text-gold-hi sm:text-[11px]">{s.handName}</span> : null}
        {!showdown && (s.leaving || s.away || s.sittingOut) && (
          <span className="rounded bg-bg/80 px-1 text-[9px] font-bold uppercase tracking-wide text-muted sm:text-[10px]">
            {s.leaving ? 'Odchází' : s.away ? 'Pryč' : 'Pauza'}
          </span>
        )}
      </div>

      {/* last move */}
      {fresh && s.last && (
        <span
          key={s.last.at}
          className={clsx(
            'bjt-move pointer-events-none absolute left-1/2 top-[38%] z-20 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-extrabold shadow-lg sm:text-xs',
            MOVE_TONE[s.last.move] ?? 'bg-white text-[#1b1c22]',
          )}
        >
          {MOVE_LABEL[s.last.move]}
          {s.last.amount > 0 && s.last.move !== 'fold' && s.last.move !== 'check' ? ` ${chips(s.last.amount)}` : ''}
        </span>
      )}
    </div>
  );
}
