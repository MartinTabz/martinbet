'use client';

import clsx from 'clsx';
import { handLabel, handValue, isBlackjack, type BjResult, type Card } from '@martinbet/shared';
import { serverNow } from '@/lib/game/store';
import { useServerNow } from '@/lib/game/useNow';
import { PlayingCard } from '@/components/blackjack/PlayingCard';

/** Overlapping fan of cards; card size comes from the surrounding `.bjt-seat` / `.bjt-dealer`. */
export function Cards({ cards, from, keyPrefix }: { cards: (Card | null)[]; from: 'player' | 'dealer'; keyPrefix: string }) {
  return (
    <div className="flex">
      {cards.map((c, i) => (
        <div
          key={`${keyPrefix}-${i}`}
          className="[&:not(:first-child)]:-ml-[calc(var(--bj-w)*var(--bjt-overlap))]"
          style={{ transform: `translateY(${-i * 3}px)` }}
        >
          <PlayingCard card={c} from={from} />
        </div>
      ))}
    </div>
  );
}

export function ValuePill({
  cards,
  hidden,
  result,
  active,
  natural = true,
  className,
}: {
  cards: Card[];
  hidden?: boolean;
  result?: BjResult;
  active?: boolean;
  /** 21 on two cards counts as blackjack (not after a split). */
  natural?: boolean;
  className?: string;
}) {
  if (cards.length === 0) return null;
  const bust = handValue(cards).total > 21;
  const tone =
    result === 'blackjack'
      ? 'border-gold bg-gold text-on-gold'
      : result === 'win'
        ? 'border-green bg-green text-white'
        : result === 'push'
          ? 'border-muted bg-raised text-fg'
          : result === 'lose' || result === 'bust' || bust
            ? 'border-red bg-red text-white'
            : active
              ? 'border-gold bg-raised text-gold-hi shadow-[0_0_18px_-4px_rgb(245_184_46/0.7)]'
              : 'border-line bg-raised text-fg';
  const text = natural && isBlackjack(cards) && !hidden ? 'BJ' : handLabel(cards);
  return (
    <span
      className={clsx(
        'rounded-full border px-2 py-0.5 text-[11px] font-extrabold tabular-nums shadow-lg transition-colors duration-300 sm:px-2.5 sm:text-xs',
        tone,
        className,
      )}
    >
      {text}
    </span>
  );
}

/** A bar that drains until `deadline` (server time). Pure CSS animation, restarted per deadline. */
export function TimerBar({ deadline, total, className, tone = 'gold' }: { deadline: number; total: number; className?: string; tone?: 'gold' | 'red' }) {
  const left = Math.max(0, deadline - serverNow());
  return (
    <div className={clsx('h-1 overflow-hidden rounded-full bg-bg/70', className)} aria-hidden>
      <div
        key={deadline}
        className={clsx('bjt-drain h-full rounded-full', tone === 'red' ? 'bg-red' : 'bg-gold')}
        style={{ '--bjt-from': Math.min(1, left / total), '--bjt-ms': `${left}ms` } as React.CSSProperties}
      />
    </div>
  );
}

/** Whole seconds left until `deadline` (server time). */
export function Seconds({ deadline }: { deadline: number }) {
  const now = useServerNow(true, 200);
  return <span className="tabular-nums">{Math.max(0, Math.ceil((deadline - now) / 1000))} s</span>;
}
