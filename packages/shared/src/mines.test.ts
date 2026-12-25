import { describe, expect, it } from 'vitest';
import { MINES_MAX_PAYOUT, formatMultiplier, minesMultiplier, minesPayout } from './mines';

/** "1,65×" without caring which kind of space the locale uses. */
const shown = (mines: number, safe: number, tiles?: number) => formatMultiplier(minesMultiplier(mines, safe, tiles));

describe('minesPayout', () => {
  it('does not lose a cent to float rounding', () => {
    expect(minesPayout(1000, 1, 3)).toBe(1125); // 0,99 × 25/22 = 1,125 exactly
    expect(minesPayout(100, 1, 10)).toBe(165);
    expect(minesPayout(100, 1, 20)).toBe(495);
  });

  it('rounds down and returns the bet before the first gem', () => {
    expect(minesPayout(100, 1, 1)).toBe(103); // 1,03125×
    expect(minesPayout(12_345, 3, 0)).toBe(12_345);
  });

  it('is capped, also where the number no longer fits a float', () => {
    expect(minesPayout(10_000_000, 32, 32, 64)).toBe(MINES_MAX_PAYOUT);
  });

  it('never pays more than the exact multiplier allows', () => {
    for (let mines = 1; mines < 25; mines++) {
      for (let safe = 1; safe <= 25 - mines; safe++) {
        const exact = 1000 * minesMultiplier(mines, safe);
        const paid = minesPayout(1000, mines, safe);
        if (paid === MINES_MAX_PAYOUT) continue;
        expect(paid).toBeLessThanOrEqual(exact * (1 + 1e-12));
        expect(paid).toBeGreaterThan(exact * (1 - 1e-12) - 1);
      }
    }
  });
});

describe('formatMultiplier', () => {
  it('shows the same multiplier that is paid', () => {
    expect(shown(1, 10)).toBe('1,65×');
    expect(shown(1, 20)).toBe('4,95×');
    expect(shown(1, 1)).toBe('1,03×');
  });
});
