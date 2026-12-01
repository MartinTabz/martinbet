'use client';

import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { BJT_TIMING, bjtSettleHand, emptySeat, type BjtSeat, type BjtView, type Card } from '@martinbet/shared';
import { useBjTable } from '@/lib/game/bjtable';
import { serverNow, useGame } from '@/lib/game/store';
import { initSound } from '@/lib/sound';
import { BjTable } from '@/components/bjtable/BjTable';

const NAMES = ['Martin Šíl', 'Steven Rozvědčík', 'Maty'];
const user = (i: number) => ({ id: `u${i}`, name: NAMES[i]!, avatar: null });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const c = (rank: number, suit: Card['suit'] = 's'): Card => ({ rank, suit });
const hand = (cards: Card[], bet: number) => ({ cards, bet, doubled: false, split: false, splitAces: false, done: false });

function base(): BjtView {
  const seats: BjtSeat[] = [0, 1, 2].map(emptySeat);
  seats[0]!.user = user(0);
  seats[1]!.user = user(0);
  seats[2]!.user = user(1);
  return { roundId: 41, phase: 'idle', seedHash: null, drandRound: null, deadline: null, timerMs: null, dealer: [], seats, turn: null, serverSeed: null, lastRoundId: 40 };
}

/** Fixed states for screenshots: ?s=idle|betting|insurance|myturn|split|settled|empty */
function frozen(s: string): BjtView {
  const t = base();
  const now = serverNow();
  if (s === 'empty') {
    t.seats = [0, 1, 2].map(emptySeat);
    t.seats[1]!.user = user(2);
    return t;
  }
  if (s === 'idle') return t;
  t.seats[0]!.bet = 10_00;
  t.seats[2]!.bet = 250_00;
  if (s === 'betting') return { ...t, phase: 'betting', deadline: now + 7000, timerMs: 10_000, seedHash: 'a'.repeat(64) };
  t.seats[0]!.hands = [hand([c(10, 'h'), c(6, 'c')], 10_00)];
  t.seats[2]!.hands = [hand([c(1, 'd'), c(9, 's')], 250_00)];
  t.dealer = [c(1, 'h'), null];
  if (s === 'insurance') {
    t.seats[0]!.insurance = 'offered';
    t.seats[2]!.insurance = 'taken';
    t.seats[2]!.insuranceBet = 125_00;
    t.seats[2]!.last = { move: 'insurance', at: now };
    return { ...t, phase: 'insurance', deadline: now + 8000, timerMs: 10_000 };
  }
  t.dealer = [c(9, 'h'), null];
  if (s === 'myturn') return { ...t, phase: 'playing', turn: { seat: 0, hand: 0 }, deadline: now + 9000, timerMs: 10_000 };
  if (s === 'split') {
    t.seats[1]!.bet = 50_00;
    t.seats[1]!.hands = [
      { ...hand([c(8, 'h'), c(3, 'c'), c(10, 'd')], 100_00), split: true, doubled: true, done: true },
      { ...hand([c(8, 's'), c(2, 'c')], 50_00), split: true },
    ];
    t.seats[1]!.last = { move: 'double', at: now };
    t.seats[0]!.hands[0]!.done = true;
    return { ...t, phase: 'playing', turn: { seat: 1, hand: 1 }, deadline: now + 6000, timerMs: 10_000 };
  }
  // settled
  const dealer = [c(9, 'h'), c(8, 'c')];
  t.dealer = dealer;
  t.seats[0]!.hands = [hand([c(10, 'h'), c(6, 'c'), c(4, 'd')], 10_00)];
  t.seats[2]!.hands = [hand([c(1, 'd'), c(13, 's')], 250_00)];
  for (const i of [0, 2]) {
    const st = t.seats[i]!;
    for (const h of st.hands) Object.assign(h, bjtSettleHand(h, dealer), { done: true });
    st.payout = st.hands.reduce((a, h) => a + (h.payout ?? 0), 0);
  }
  return { ...t, phase: 'settled', serverSeed: 'b'.repeat(64) };
}

/** A scripted round that loops forever. */
async function loop(alive: () => boolean) {
  const set = (fn: (t: BjtView) => BjtView) => useBjTable.setState((s) => ({ table: fn(structuredClone(s.table ?? base())) }));
  for (let id = 41; alive(); id++) {
    set(() => ({ ...base(), roundId: null, lastRoundId: id - 1 }));
    await sleep(2500);
    set((t) => {
      t.roundId = id;
      t.phase = 'betting';
      t.seedHash = 'a'.repeat(64);
      t.deadline = serverNow() + 6000;
      t.timerMs = BJT_TIMING.bettingMs;
      t.seats[2]!.bet = 250_00;
      t.seats[2]!.last = { move: 'bet', at: serverNow() };
      return t;
    });
    await sleep(1500);
    set((t) => {
      t.seats[0]!.bet = 10_00;
      t.seats[0]!.last = { move: 'bet', at: serverNow() };
      return t;
    });
    await sleep(4500);
    set((t) => ({ ...t, phase: 'locked', deadline: null, timerMs: null }));
    await sleep(1200);
    const deal: [number | 'd', Card | null][] = [[0, c(8, 'h')], [2, c(1, 'd')], ['d', c(10, 'c')], [0, c(8, 'c')], [2, c(13, 's')], ['d', null]];
    set((t) => {
      t.phase = 'dealing';
      for (const i of [0, 2]) t.seats[i]!.hands = [hand([], t.seats[i]!.bet)];
      return t;
    });
    for (const [who, card] of deal) {
      await sleep(BJT_TIMING.dealStepMs);
      set((t) => {
        if (who === 'd') t.dealer.push(card);
        else t.seats[who]!.hands[0]!.cards.push(card!);
        return t;
      });
    }
    await sleep(600);
    const turn = (seat: number, h: number) =>
      set((t) => ({ ...t, phase: 'playing', turn: { seat, hand: h }, deadline: serverNow() + BJT_TIMING.decisionMs, timerMs: BJT_TIMING.decisionMs }));
    const move = (seat: number, m: NonNullable<BjtSeat['last']>['move'], fn: (s: BjtSeat) => void) =>
      set((t) => {
        fn(t.seats[seat]!);
        t.seats[seat]!.last = { move: m, at: serverNow() };
        return t;
      });
    turn(0, 0);
    await sleep(2500);
    move(0, 'split', (s) => {
      const [a, b] = s.hands[0]!.cards;
      s.hands = [{ ...hand([a!], 10_00), split: true }, { ...hand([b!], 10_00), split: true }];
    });
    await sleep(BJT_TIMING.dealStepMs);
    move(0, 'split', (s) => s.hands[0]!.cards.push(c(3, 'd')));
    turn(0, 0);
    await sleep(2000);
    move(0, 'double', (s) => Object.assign(s.hands[0]!, { cards: [...s.hands[0]!.cards, c(10, 'h')], bet: 20_00, doubled: true, done: true }));
    await sleep(BJT_TIMING.dealStepMs);
    set((t) => ({ ...t, turn: { seat: 0, hand: 1 }, deadline: null }));
    await sleep(BJT_TIMING.dealStepMs);
    set((t) => {
      t.seats[0]!.hands[1]!.cards.push(c(9, 's'));
      return t;
    });
    turn(0, 1);
    await sleep(3000);
    move(0, 'timeout', (s) => (s.hands[1]!.done = true));
    set((t) => ({ ...t, phase: 'dealer', turn: null, deadline: null, timerMs: null }));
    await sleep(BJT_TIMING.dealerStepMs);
    set((t) => {
      t.dealer[1] = c(6, 'h');
      return t;
    });
    await sleep(BJT_TIMING.dealerStepMs);
    set((t) => {
      t.dealer.push(c(9, 'd'));
      return t;
    });
    await sleep(BJT_TIMING.dealStepMs);
    set((t) => {
      const dealer = t.dealer as Card[];
      for (const i of [0, 2]) {
        const st = t.seats[i]!;
        for (const h of st.hands) Object.assign(h, bjtSettleHand(h, dealer), { done: true });
        st.payout = st.hands.reduce((a, h) => a + (h.payout ?? 0), 0);
      }
      return { ...t, phase: 'settled', serverSeed: 'b'.repeat(64) };
    });
    await sleep(BJT_TIMING.resultMs);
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
    });
    const s = params.get('s');
    if (s) {
      useBjTable.setState({ table: frozen(s) });
      return;
    }
    let alive = true;
    void loop(() => alive);
    return () => {
      alive = false;
    };
  }, [params]);
  return <BjTable />;
}
