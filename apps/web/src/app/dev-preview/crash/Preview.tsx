'use client';

import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { CRASH_TIMING, crashMsFor, crashPayout, type CrashBetView } from '@martinbet/shared';
import { useCrash } from '@/lib/game/crash';
import { serverNow, useGame } from '@/lib/game/store';
import { initSound } from '@/lib/sound';
import { Crash } from '@/components/crash/Crash';

const NAMES = ['Martin Šíl', 'Steven', 'Maty', 'Alex', 'Dominik', 'Vlad'];
const user = (i: number) => ({ id: `u${i}`, name: NAMES[i]!, avatar: null });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Preview() {
  const params = useSearchParams();
  useEffect(() => {
    initSound();
    useGame.setState({
      status: 'online',
      me: { id: 'u0', name: NAMES[0]!, avatar: null, role: 'admin', status: 'active', balance: 4_730_00, balanceCzk: 0 },
      balance: 4_730_00,
    });
    const fixed = Number(params.get('c')) || null;
    const betMs = Number(params.get('b')) || 6000;
    let alive = true;
    void (async () => {
      useCrash.setState({ history: Array.from({ length: 16 }, (_, i) => ({ id: i + 1, crash: [100, 154, 213, 1203, 187, 342, 110, 2950, 199, 505][i % 10]! })) });
      for (let id = 100; alive; id++) {
        const crash = fixed ?? Math.max(100, Math.floor(99 / (1 - Math.random())));
        const bets: CrashBetView[] = [1, 2, 3, 4, 5].map((u, i) => ({ id: id * 10 + i, roundId: id, user: user(u), amount: [25_00, 100_00, 5_00, 1_250_00, 40_00][i]!, cashout: null, payout: null }));
        useCrash.setState({ round: { id, phase: 'betting', seedHash: 'a'.repeat(64), drandRound: 1, bettingEndsAt: serverNow() + betMs, startAt: null, crash: null, bets }, myAuto: null, crashedAt: null });
        await sleep(betMs);
        if (!alive) return;
        useCrash.setState((s) => ({ round: { ...s.round!, phase: 'locked' } }));
        await sleep(1200);
        const startAt = serverNow() + CRASH_TIMING.startLeadMs;
        useCrash.setState((s) => ({ round: { ...s.round!, phase: 'running', startAt } }));
        const targets = [130, 180, 250, 400, 900];
        const timers = targets.map((t, i) =>
          t <= crash
            ? setTimeout(() => {
                useCrash.setState((s) => ({
                  round: { ...s.round!, bets: s.round!.bets.map((b, j) => (j === i ? { ...b, cashout: t, payout: crashPayout(b.amount, t) } : b)) },
                }));
              }, startAt + crashMsFor(t) - serverNow())
            : null,
        );
        await sleep(startAt + crashMsFor(crash) - serverNow());
        timers.forEach((t) => t && clearTimeout(t));
        if (!alive) return;
        useCrash.setState((s) => ({
          round: { ...s.round!, phase: 'crashed', crash, bets: s.round!.bets.map((b) => (b.cashout === null ? { ...b, payout: 0 } : b)) },
          crashedAt: serverNow(),
          history: [...s.history, { id, crash }].slice(-50),
        }));
        await sleep(CRASH_TIMING.resultMs);
      }
    })();
    return () => {
      alive = false;
    };
  }, [params]);
  return <Crash />;
}
