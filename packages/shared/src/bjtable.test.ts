import { describe, expect, it } from 'vitest';
import { bjtActions, bjtCardSequence, bjtDealtCards, bjtInsuranceCost, bjtSettleHand, isNatural, type BjtHand } from './bjtable';
import { bjDealtCards, cardSequence, type Card } from './blackjack';

const c = (rank: number): Card => ({ rank, suit: 's' });
const hand = (ranks: number[], extra: Partial<BjtHand> = {}): BjtHand => ({
  cards: ranks.map(c),
  bet: 1000,
  doubled: false,
  split: false,
  splitAces: false,
  done: false,
  ...extra,
});

describe('blackjack table', () => {
  it('derives cards from seed, drand and round id', async () => {
    const a = await bjtCardSequence('seed', 'ab'.repeat(32), 7, 20);
    expect(a).toEqual(await cardSequence('seed', `${'ab'.repeat(32)}-7`, 20));
    expect(a).not.toEqual(await bjtCardSequence('seed', 'ab'.repeat(32), 8, 20));
    expect(a.every((i) => i >= 0 && i < 52)).toBe(true);
  });

  it('pays naturals 3:2 unless the dealer has one too', () => {
    expect(bjtSettleHand(hand([1, 13]), [c(10), c(7)])).toEqual({ result: 'blackjack', payout: 2500 });
    expect(bjtSettleHand(hand([1, 13]), [c(1), c(12)])).toEqual({ result: 'push', payout: 1000 });
    expect(bjtSettleHand(hand([1, 13], { bet: 101 }), [c(9), c(9)]).payout).toBe(101 + 151);
  });

  it('does not count 21 after a split as blackjack', () => {
    const h = hand([1, 13], { split: true });
    expect(isNatural(h)).toBe(false);
    expect(bjtSettleHand(h, [c(10), c(7)])).toEqual({ result: 'win', payout: 2000 });
    expect(bjtSettleHand(h, [c(10), c(1)])).toEqual({ result: 'lose', payout: 0 });
  });

  it('settles ordinary hands', () => {
    expect(bjtSettleHand(hand([10, 9]), [c(10), c(7)])).toEqual({ result: 'win', payout: 2000 });
    expect(bjtSettleHand(hand([10, 7]), [c(10), c(7)])).toEqual({ result: 'push', payout: 1000 });
    expect(bjtSettleHand(hand([10, 6]), [c(10), c(7)])).toEqual({ result: 'lose', payout: 0 });
    expect(bjtSettleHand(hand([10, 6, 9]), [c(10), c(6), c(10)])).toEqual({ result: 'bust', payout: 0 });
    expect(bjtSettleHand(hand([10, 2]), [c(10), c(6), c(10)])).toEqual({ result: 'win', payout: 2000 });
    expect(bjtSettleHand(hand([10, 5, 6]), [c(1), c(13)])).toEqual({ result: 'lose', payout: 0 });
  });

  it('offers the right actions', () => {
    expect(bjtActions(hand([8, 8]), 1)).toEqual({ hit: true, stand: true, double: true, split: true });
    expect(bjtActions(hand([8, 8]), 2).split).toBe(false);
    expect(bjtActions(hand([12, 13]), 1).split).toBe(false);
    expect(bjtActions(hand([5, 3, 2]), 1)).toEqual({ hit: true, stand: true, double: false, split: false });
    expect(bjtActions(hand([1, 10]), 1).hit).toBe(false);
    expect(bjtActions(hand([1, 5], { splitAces: true, split: true }), 2).double).toBe(false);
    expect(bjtActions(hand([5, 6], { done: true }), 1).stand).toBe(false);
    expect(bjtActions(undefined, 1).hit).toBe(false);
  });

  it('charges half the bet for insurance', () => {
    expect(bjtInsuranceCost(1000)).toBe(500);
    expect(bjtInsuranceCost(101)).toBe(50);
  });

  it('rebuilds the dealing order of a round from the final cards', () => {
    const r = (cards: Card[] | null) => cards?.map((x) => x.rank);
    const h = (...ranks: number[]) => ({ cards: ranks.map(c) });
    // Two seats, no split: firsts, dealer up, seconds, hole, seat draws, dealer draws.
    expect(r(bjtDealtCards([{ hands: [h(10, 7, 2)] }, { hands: [h(9, 9)] }], [c(6), c(10), c(5)]))).toEqual([10, 9, 6, 7, 9, 10, 2, 5]);
    // A split seat: its dealt cards head the two hands; each hand's second card comes when it is played.
    expect(r(bjtDealtCards([{ hands: [h(8, 3, 10), h(8, 9)] }, { hands: [h(5, 6)] }], [c(6), c(10), c(10)]))).toEqual([8, 5, 6, 8, 6, 10, 3, 10, 9, 10]);
    expect(bjtDealtCards([], [c(6), c(10)])).toBeNull();
    expect(bjtDealtCards([{ hands: [h(8)] }], [c(6), c(10)])).toBeNull();
    expect(bjtDealtCards([{ hands: [h(8, 8)] }], [c(6)])).toBeNull();
  });

  it('rebuilds the dealing order of a single-player game', () => {
    const r = (cards: Card[] | null) => cards?.map((x) => x.rank);
    const h = (...ranks: number[]) => ({ cards: ranks.map(c) });
    expect(r(bjDealtCards([h(10, 4, 5)], [c(9), c(7), c(2)]))).toEqual([10, 9, 4, 7, 5, 2]);
    // Split: both hands get their second card right away.
    expect(r(bjDealtCards([h(8, 3, 10), h(8, 9)], [c(6), c(10), c(10)]))).toEqual([8, 6, 8, 10, 3, 9, 10, 10]);
    expect(bjDealtCards([h(8)], [c(6), c(10)])).toBeNull();
    expect(bjDealtCards([], [c(6), c(10)])).toBeNull();
  });
});
