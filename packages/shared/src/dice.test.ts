import { describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import {
  DICE_MAX_WIN,
  DICE_MIN_WIN,
  DICE_OUTCOMES,
  diceMultiplierX,
  diceRoll,
  diceTargetFor,
  diceTargetForChance,
  diceTargetRange,
  diceWinCount,
  diceWins,
  formatDice,
  formatDiceMultiplier,
  isDiceTarget,
} from './dice';

describe('dice', () => {
  it('pays 99 % / chance', () => {
    expect(diceMultiplierX(diceWinCount(5050, 'over'))).toBe(20_000); // over 50,50 → 49,5 % → 2×
    expect(diceMultiplierX(diceWinCount(4950, 'under'))).toBe(20_000);
    expect(diceMultiplierX(diceWinCount(6600, 'over'))).toBe(29_117); // 34 % → 2,9117×
    expect(diceMultiplierX(DICE_MIN_WIN)).toBe(99_000_000); // 0,01 % → 9 900×
    expect(diceMultiplierX(DICE_MAX_WIN)).toBe(10_102); // 98 % → 1,0102×
  });

  it('never pays more than 99 % of the stake on average', () => {
    for (let w = DICE_MIN_WIN; w <= DICE_MAX_WIN; w++) expect((w / DICE_OUTCOMES) * diceMultiplierX(w)).toBeLessThanOrEqual(9_900);
  });

  it('wins exactly on the winning outcomes', () => {
    for (const [target, side] of [
      [5050, 'over'],
      [200, 'over'],
      [9999, 'over'],
      [1, 'under'],
      [4950, 'under'],
      [9800, 'under'],
    ] as const) {
      let wins = 0;
      for (let r = 0; r < DICE_OUTCOMES; r++) if (diceWins(r, target, side)) wins++;
      expect(wins).toBe(diceWinCount(target, side));
    }
  });

  it('validates targets', () => {
    expect(diceTargetRange('over')).toEqual([200, 9999]);
    expect(diceTargetRange('under')).toEqual([1, 9800]);
    expect(isDiceTarget(5050, 'over')).toBe(true);
    expect(isDiceTarget(199, 'over')).toBe(false);
    expect(isDiceTarget(10_000, 'over')).toBe(false);
    expect(isDiceTarget(0, 'under')).toBe(false);
    expect(isDiceTarget(9801, 'under')).toBe(false);
    expect(isDiceTarget(50.5, 'under')).toBe(false);
  });

  it('converts multiplier and chance to a target', () => {
    expect(diceTargetFor(2, 'over')).toBe(5050);
    expect(diceTargetFor(2, 'under')).toBe(4950);
    expect(diceTargetFor(1, 'over')).toBe(200); // clamped to 98 %
    expect(diceTargetFor(100_000, 'under')).toBe(1); // clamped to 0,01 %
    expect(diceTargetForChance(34, 'over')).toBe(6600);
  });

  it('rolls 0–9 999 deterministically', async () => {
    const seen = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const s = randomBytes(32).toString('hex');
      const r = await diceRoll(s, 'client');
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(DICE_OUTCOMES);
      expect(await diceRoll(s, 'client')).toBe(r);
      seen.add(Math.floor(r / 1000));
    }
    expect(seen.size).toBe(10);
  });

  it('formats', () => {
    expect(formatDice(5050).replace(/\s/g, ' ')).toBe('50,50');
    expect(formatDiceMultiplier(29_117)).toBe('2,9117×');
  });
});
