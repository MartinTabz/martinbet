'use client';

import { useEffect } from 'react';
import { play } from '@/lib/sound';
import { serverNow, useGame } from './store';

/** Countdown beeps, "bets closed", spin whoosh and the landing sound. Mount once on the roulette page. */
export function useRoundSounds() {
  const round = useGame((s) => s.round);
  const phase = round?.phase;
  const endsAt = round?.bettingEndsAt ?? null;
  const roll = round?.roll ?? null;

  // 3-2-1 beeps at the end of the countdown.
  useEffect(() => {
    if (phase !== 'betting' || !endsAt) return;
    const timers = [3, 2, 1].map((sec) => {
      const at = endsAt - sec * 1000 - serverNow();
      return at > 0 ? setTimeout(() => play('count', { rate: sec === 1 ? 1.25 : 1 }), at) : null;
    });
    return () => timers.forEach((t) => t && clearTimeout(t));
  }, [phase, endsAt]);

  useEffect(() => {
    if (phase === 'locked') play('locked');
  }, [phase]);

  useEffect(() => {
    if (!roll) return;
    const startIn = roll.startAt - serverNow();
    const endIn = startIn + roll.duration;
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (startIn > -300) timers.push(setTimeout(() => play('spin'), Math.max(0, startIn)));
    if (endIn > 0) timers.push(setTimeout(() => play('land'), endIn));
    return () => timers.forEach(clearTimeout);
  }, [roll]);
}
