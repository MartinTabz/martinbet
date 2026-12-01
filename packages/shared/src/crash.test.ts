import { describe, expect, it } from 'vitest';
import { createHmac, randomBytes } from 'node:crypto';
import {
  CRASH_MAX_X100,
  computeCrash,
  crashFromHash,
  crashMsFor,
  crashX100At,
  formatCrash,
  parseCrashTarget,
} from './crash';

describe('crash', () => {
  it('maps the hash to the crash point', () => {
    expect(crashFromHash('0000000000000' + '0'.repeat(51))).toBe(100); // 0,99 → 1,00×
    expect(crashFromHash('8000000000000' + '0'.repeat(51))).toBe(198); // h = 1/2 → 1,98×
    expect(crashFromHash('fffffffffffff' + '0'.repeat(51))).toBe(CRASH_MAX_X100);
  });

  it('matches node crypto', async () => {
    const seed = 'abc';
    const msg = 'rand-5';
    const hash = createHmac('sha256', seed).update(msg).digest('hex');
    expect(await computeCrash(seed, 'rand', 5)).toEqual({ x100: crashFromHash(hash), hash });
  });

  it('has a ~1 % house edge for any target', () => {
    const n = 200_000;
    const points: number[] = [];
    for (let i = 0; i < n; i++) points.push(crashFromHash(randomBytes(32).toString('hex')));
    for (const target of [101, 150, 200, 500, 1000]) {
      const wins = points.filter((c) => c >= target).length;
      const rtp = (wins / n) * (target / 100);
      expect(rtp).toBeGreaterThan(0.97);
      expect(rtp).toBeLessThan(1.01);
    }
    const instant = points.filter((c) => c === 100).length / n;
    expect(instant).toBeGreaterThan(0.015);
    expect(instant).toBeLessThan(0.025);
  });

  it('grows in time and inverts', () => {
    expect(crashX100At(0)).toBe(100);
    expect(crashX100At(-5)).toBe(100);
    for (const x of [101, 150, 200, 1234, 10_000, CRASH_MAX_X100]) {
      expect(crashX100At(crashMsFor(x) + 0.001)).toBe(x);
      expect(crashX100At(crashMsFor(x) - 0.01)).toBeLessThan(x);
    }
    expect(Math.round(crashMsFor(200) / 1000)).toBe(7);
    expect(Math.round(crashMsFor(1000) / 1000)).toBe(28);
    expect(Math.round(crashMsFor(10_000) / 1000)).toBe(68);
  });

  it('formats and parses', () => {
    expect(formatCrash(184)).toBe('1,84×');
    expect(parseCrashTarget('2')).toBe(200);
    expect(parseCrashTarget('2,5')).toBe(250);
    expect(parseCrashTarget('1.75×')).toBe(175);
    expect(parseCrashTarget('abc')).toBeNull();
  });
});
