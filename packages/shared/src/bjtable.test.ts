import { describe, expect, it } from 'vitest';
import { bjtActions, bjtCardSequence, bjtInsuranceCost, bjtSettleHand, isNatural, type BjtHand } from './bjtable';
import { cardSequence, type Card } from './blackjack';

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
});
