'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Crown } from 'lucide-react';
import { RANK_LABEL, SUIT_SYMBOL, isRed, type Card } from '@martinbet/shared';

/**
 * A playing card. New cards slide in from the shoe (top right) and flip face up;
 * a `null` card is face down and flips over when it becomes known.
 */
export function PlayingCard({ card, from = 'player', className }: { card: Card | null; from?: 'player' | 'dealer'; className?: string }) {
  // Start face down, flip on the next frame so the transition runs.
  const [faceUp, setFaceUp] = useState(false);
  useEffect(() => {
    if (!card) {
      setFaceUp(false);
      return;
    }
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setFaceUp(true)));
    return () => cancelAnimationFrame(id);
  }, [card]);

  return (
    <div
      className={clsx('bj-card relative shrink-0 [perspective:800px]', from === 'dealer' ? 'bj-deal-dealer' : 'bj-deal-player', className)}
      aria-label={card ? `${RANK_LABEL[card.rank]}${SUIT_SYMBOL[card.suit]}` : 'Skrytá karta'}
      role="img"
    >
      <div
        className="relative size-full transition-transform duration-[420ms] ease-out [transform-style:preserve-3d] motion-reduce:transition-none"
        style={{ transform: faceUp ? 'rotateY(0deg)' : 'rotateY(180deg)' }}
      >
        {/* face */}
        <div className="absolute inset-0 rounded-[10%/7%] bg-gradient-to-b from-white to-[#ececf0] shadow-[0_6px_16px_-6px_rgb(0_0_0/0.7)] [backface-visibility:hidden]">
          {card && <Face card={card} />}
        </div>
        {/* back */}
        <div className="absolute inset-0 rounded-[10%/7%] bg-[linear-gradient(135deg,#2a2b31,#17181c)] p-[7%] shadow-[0_6px_16px_-6px_rgb(0_0_0/0.7)] [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <div className="grid size-full place-items-center rounded-[8%/6%] border border-gold/50 bg-[repeating-linear-gradient(45deg,rgb(245_184_46/0.12)_0_3px,transparent_3px_8px)]">
            <Crown className="w-[40%] text-gold" strokeWidth={2.2} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Face({ card }: { card: Card }) {
  const color = isRed(card) ? 'text-[#d8343c]' : 'text-[#1b1c22]';
  const rank = RANK_LABEL[card.rank];
  const suit = SUIT_SYMBOL[card.suit];
  return (
    <div className={clsx('relative size-full select-none font-extrabold', color)}>
      <div className="absolute left-[9%] top-[6%] flex flex-col items-center leading-none">
        <span className="text-[length:var(--bj-rank)]">{rank}</span>
        <span className="text-[length:var(--bj-suit-sm)]">{suit}</span>
      </div>
      <span className="absolute inset-0 grid place-items-center pt-[14%] text-[length:var(--bj-suit-lg)] leading-none">{suit}</span>
    </div>
  );
}
