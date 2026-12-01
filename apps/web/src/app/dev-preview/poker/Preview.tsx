'use client';

import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { pokerEmptySeat, type Card, type PokerConfig, type PokerRoom as Room, type PokerSeatView, type PokerView } from '@martinbet/shared';
import { usePoker } from '@/lib/game/poker';
import { serverNow, useGame } from '@/lib/game/store';
import { Lobby } from '@/components/poker/Lobby';
import { PokerRoom } from '@/components/poker/PokerRoom';

const NAMES = ['Martin Šíl', 'Steven Rozvědčík', 'Maty', 'Alexandr Kos', 'Dominik Huček', 'Vladyslav', 'Pepa', 'Honza', 'Karel'];
const user = (i: number) => ({ id: `u${i}`, name: NAMES[i]!, avatar: null });
const c = (rank: number, suit: Card['suit'] = 's'): Card => ({ rank, suit });

const config = (currency: PokerConfig['currency'], seats = 6): PokerConfig => ({
  name: currency === 'czk' ? 'Stůl o Kč' : 'Páteční stůl',
  currency,
  smallBlind: 1_00,
  bigBlind: 2_00,
  minBuyIn: 40_00,
  maxBuyIn: 200_00,
  seats,
  decisionMs: 20_000,
});

function room(id: number, currency: PokerConfig['currency'], seats: number, players: number[], playing: boolean): Room {
  return {
    id,
    config: { ...config(currency, seats), name: ['Páteční stůl', 'High rollers', 'Stůl o Kč', 'Nováčci'][id - 1] ?? `Stůl ${id}` },
    seats: Array.from({ length: seats }, (_, i) => (players.includes(i) ? user(i) : null)),
    playing,
    closing: false,
    watching: players.length + 2,
  };
}

function seat(i: number, stack: number, extra: Partial<PokerSeatView> = {}): PokerSeatView {
  return { ...pokerEmptySeat(i), user: user(i), stack, ...extra };
}

function table(s: string, currency: PokerConfig['currency']): PokerView {
  const now = serverNow();
  const n = s === 'allin' ? 9 : 6;
  const base: PokerView = {
    tableId: 1,
    config: config(currency, n),
    closing: false,
    handId: null,
    phase: 'waiting',
    button: null,
    sbSeat: null,
    bbSeat: null,
    board: [],
    pots: [],
    seats: Array.from({ length: n }, (_, i) => pokerEmptySeat(i)),
    turn: null,
    options: null,
    deadline: null,
    timerMs: null,
    seedHash: null,
    drandRound: null,
    serverSeed: null,
    lastHandId: 1203,
  };
  if (s === 'empty') {
    base.seats[1] = seat(1, 182_40);
    base.seats[4] = seat(4, 64_00, { sittingOut: true });
    return base;
  }
  const inHand = { inHand: true, hasCards: true };
  const hand = { ...base, handId: 1204, button: 1, sbSeat: 2, bbSeat: 4, seedHash: 'a'.repeat(64) };
  if (s === 'preflop') {
    hand.seats[0] = seat(0, 120_00, inHand);
    hand.seats[1] = seat(1, 182_40, { ...inHand, bet: 6_00, last: { move: 'raise', amount: 6_00, at: now } });
    hand.seats[2] = seat(2, 99_00, { ...inHand, bet: 1_00, last: { move: 'sb', amount: 1_00, at: now - 4000 } });
    hand.seats[4] = seat(4, 54_00, { ...inHand, bet: 2_00 });
    hand.seats[5] = seat(5, 40_00, { ...inHand, folded: true, hasCards: false, last: { move: 'fold', amount: 0, at: now - 2000 } });
    return { ...hand, phase: 'preflop', turn: 2, deadline: now + 14_000, timerMs: 20_000, options: { toCall: 5_00, canCheck: false, canRaise: true, minTo: 10_00, maxTo: 100_00 } };
  }
  if (s === 'myturn') {
    hand.seats[0] = seat(0, 112_00, { ...inHand });
    hand.seats[1] = seat(1, 170_40, { ...inHand, bet: 4_50, last: { move: 'bet', amount: 4_50, at: now } });
    hand.seats[2] = seat(2, 93_00, { ...inHand, folded: true, hasCards: false });
    hand.seats[4] = seat(4, 48_00, { ...inHand, bet: 4_50, last: { move: 'call', amount: 4_50, at: now } });
    return {
      ...hand,
      phase: 'flop',
      board: [c(12, 'h'), c(7, 'c'), c(2, 'd')],
      pots: [{ amount: 19_00, seats: [0, 1, 4], winners: null }],
      turn: 0,
      deadline: now + 17_000,
      timerMs: 20_000,
      options: { toCall: 4_50, canCheck: false, canRaise: true, minTo: 9_00, maxTo: 112_00 },
    };
  }
  if (s === 'allin') {
    const h9 = { ...hand, button: 7, sbSeat: 8, bbSeat: 0 };
    for (const i of [0, 2, 3, 5, 6, 7, 8]) h9.seats[i] = seat(i, 50_00 + i * 7_00, { ...inHand, folded: i === 3 || i === 6, hasCards: !(i === 3 || i === 6) });
    h9.seats[1] = seat(1, 0, { ...inHand, allIn: true, cards: [c(1, 's'), c(1, 'h')] });
    h9.seats[5] = seat(5, 0, { ...inHand, allIn: true, cards: [c(13, 'd'), c(12, 'd')] });
    h9.seats[0] = seat(0, 0, { ...inHand, allIn: true });
    return {
      ...h9,
      phase: 'turn',
      board: [c(13, 'h'), c(8, 'c'), c(4, 'd'), c(9, 'd')],
      pots: [
        { amount: 180_00, seats: [0, 1, 5], winners: null },
        { amount: 64_00, seats: [1, 5], winners: null },
      ],
    };
  }
  // showdown
  hand.seats[0] = seat(0, 0, { ...inHand, cards: [c(12, 's'), c(11, 's')], handName: 'Pár', best: [c(12, 'h'), c(12, 's'), c(13, 'c'), c(11, 's'), c(9, 'd')] });
  hand.seats[1] = seat(1, 260_40, {
    ...inHand,
    cards: [c(13, 'h'), c(13, 's')],
    handName: 'Trojice',
    best: [c(13, 'h'), c(13, 's'), c(13, 'c'), c(12, 'h'), c(9, 'd')],
    won: 132_00,
    last: { move: 'win', amount: 132_00, at: now },
  });
  hand.seats[2] = seat(2, 93_00, { ...inHand, folded: true, hasCards: false });
  hand.seats[4] = seat(4, 48_00, { ...inHand, folded: true, hasCards: false });
  return {
    ...hand,
    phase: 'showdown',
    board: [c(12, 'h'), c(7, 'c'), c(2, 'd'), c(13, 'c'), c(9, 'd')],
    pots: [{ amount: 132_00, seats: [0, 1], winners: [1] }],
    serverSeed: 'b'.repeat(64),
  };
}

/** Fixed states for screenshots: ?s=lobby1|lobby2|lobby3|lobby5|lobby0|empty|preflop|myturn|allin|showdown (&c=czk, &me=spectator) */
export function Preview() {
  const params = useSearchParams();
  const s = params.get('s') ?? 'myturn';
  const currency = params.get('c') === 'czk' ? 'czk' : 'martin';
  const spectator = params.get('me') === 'spectator' || s === 'empty';

  useEffect(() => {
    useGame.setState({
      status: 'online',
      me: { id: spectator ? 'viewer' : 'u0', name: NAMES[0]!, avatar: null, role: 'admin', status: 'active', balance: 4_730_00, balanceCzk: 350_00 },
      balance: 4_730_00,
      balanceCzk: 350_00,
    });
    if (s.startsWith('lobby')) {
      const all = [room(1, 'martin', 6, [0, 1, 4], true), room(2, 'martin', 9, [2, 3], false), room(3, 'czk', 4, [], false), room(4, 'martin', 2, [0], false), room(5, 'czk', 8, [1, 2, 3, 4, 5], true)];
      usePoker.setState({ rooms: all.slice(0, Number(s.slice(5)) || 0) });
      return;
    }
    const t = table(s, currency);
    usePoker.setState({
      tableId: 1,
      table: t,
      hole: t.handId && !spectator ? { tableId: 1, handId: t.handId, cards: s === 'showdown' ? [c(12, 's'), c(11, 's')] : [c(1, 'd'), c(12, 'c')] } : null,
      chat: [
        { id: 1, user: user(1), body: 'Jdeme na to 💪', createdAt: Date.now() - 60_000 },
        { id: 2, user: user(4), body: 'Dneska vás oberu', createdAt: Date.now() - 30_000 },
      ],
    });
  }, [s, currency, spectator]);

  if (s.startsWith('lobby'))
    return (
      <main className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
        <Lobby preview />
      </main>
    );
  return <PokerRoom tableId={1} preview />;
}
