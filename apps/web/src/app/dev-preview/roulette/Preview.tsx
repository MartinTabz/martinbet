'use client';

import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { colorOf, TIMING, type BetView, type Color, type RoundPhase } from '@martinbet/shared';
import { serverNow, useGame } from '@/lib/game/store';
import { initSound } from '@/lib/sound';
import { Roulette } from '@/components/roulette/Roulette';

const NAMES = ['Martin Šíl', 'Steven', 'Maty', 'Alex', 'Dominik', 'Vlad'];
const user = (i: number) => ({ id: `u${i}`, name: NAMES[i]!, avatar: null });

function mockBets(roundId: number): BetView[] {
  const spec: [number, Color, number][] = [
    [1, 'red', 250_00], [2, 'black', 1_200_00], [3, 'green', 20_00], [0, 'red', 50_00],
    [4, 'black', 75_50], [5, 'green', 5_00], [2, 'red', 10_00], [0, 'green', 10_00],
  ];
  return spec.map(([u, color, amount], i) => ({ id: i + 1, roundId, user: user(u), color, amount }));
}

function setPhase(phase: RoundPhase) {
  const st = useGame.getState();
  const round = st.round!;
  const now = serverNow();
  if (phase === 'waiting') useGame.setState({ round: { ...round, phase, bets: [], roll: null, bettingEndsAt: null }, lastFinished: null });
  if (phase === 'betting') useGame.setState({ round: { ...round, phase, bets: mockBets(round.id), roll: null, bettingEndsAt: now + TIMING.bettingMs } });
  if (phase === 'locked') useGame.setState({ round: { ...round, phase, bets: mockBets(round.id), bettingEndsAt: now } });
  if (phase === 'rolling' || phase === 'finished') {
    const number = Number(new URLSearchParams(location.search).get('n') ?? Math.floor(Math.random() * 15));
    const color = colorOf(number);
    const startAt = phase === 'rolling' ? now + 300 : now - TIMING.rollMs - 100;
    useGame.setState({ round: { ...round, phase: 'rolling', bets: mockBets(round.id), roll: { number, color, offset: 0.4, startAt, duration: TIMING.rollMs } } });
    const finish = () => {
      const s = useGame.getState();
      useGame.setState({
        round: { ...s.round!, phase: 'finished' },
        lastFinished: { id: round.id, number, color, serverSeed: '', seedHash: '', drandRound: 0, drandRandomness: '', chainId: 1, chainIndex: 0, finishedAt: new Date().toISOString() },
        history: s.history.at(-1)?.id === round.id ? s.history : [...s.history, { id: round.id, number, color }].slice(-100),
      });
    };
    if (phase === 'finished') finish();
    else setTimeout(finish, 300 + TIMING.rollMs);
  }
}

export function Preview() {
  const params = useSearchParams();
  useEffect(() => {
    initSound();
    useGame.setState({
      status: 'online',
      me: { id: 'u0', name: NAMES[0]!, avatar: null, role: 'admin', status: 'active', balance: 4_730_00, balanceCzk: 0 },
      balance: 4_730_00,
      online: 6,
      history: Array.from({ length: 60 }, (_, i) => {
        const n = (i * 7 + 3) % 15;
        return { id: i + 1, number: n, color: colorOf(n) };
      }),
      round: { id: 61, phase: 'waiting', seedHash: 'a'.repeat(64), drandRound: null, bettingEndsAt: null, bets: [], roll: null },
    });
    const p = params.get('phase') as RoundPhase | null;
    if (p) setTimeout(() => setPhase(p), 50);
  }, [params]);

  return (
    <div className="min-h-dvh">
      <div className="fixed right-3 top-3 z-50 flex gap-1 rounded-lg border border-line bg-panel p-1 text-xs">
        {(['waiting', 'betting', 'locked', 'rolling', 'finished'] as const).map((p) => (
          <button key={p} onClick={() => setPhase(p)} className="rounded px-2 py-1 hover:bg-raised">{p}</button>
        ))}
        <button onClick={() => useGame.getState().pushToast({ kind: 'win', text: 'Vyhrál jsi 500 Martinů!' })} className="rounded px-2 py-1 hover:bg-raised">toast</button>
      </div>
      <main className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
        <Roulette />
      </main>
    </div>
  );
}
