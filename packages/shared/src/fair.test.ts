import { describe, expect, it } from 'vitest';
import { computeRoll, numberFromHash, sha256Hex, hmacSha256Hex } from './fair';
import { colorOf, drandRoundAt, drandRoundTime } from './constants';
import { formatMartin, martinWord, parseMartin, toInput } from './money';
import { createHash, createHmac, randomBytes } from 'node:crypto';

describe('fair', () => {
  it('matches node crypto', async () => {
    expect(await sha256Hex('abc')).toBe(createHash('sha256').update('abc').digest('hex'));
    expect(await hmacSha256Hex('k', 'm')).toBe(createHmac('sha256', 'k').update('m').digest('hex'));
  });

  it('is deterministic', async () => {
    const a = await computeRoll('seed', 'rand', 1);
    const b = await computeRoll('seed', 'rand', 1);
    expect(a).toEqual(b);
    expect(a.color).toBe(colorOf(a.number));
    expect(a.offset).toBeGreaterThanOrEqual(0.1);
    expect(a.offset).toBeLessThanOrEqual(0.9);
  });

  it('is uniform over 0–14', () => {
    const counts = new Array(15).fill(0);
    const N = 300_000;
    for (let i = 0; i < N; i++) counts[numberFromHash(randomBytes(32).toString('hex'))]++;
    // chi-square, 14 degrees of freedom; 36.1 is the 0.1 % critical value
    const exp = N / 15;
    const chi = counts.reduce((s, c) => s + (c - exp) ** 2 / exp, 0);
    expect(chi).toBeLessThan(36.1);
  });

  it('drand round timing', () => {
    const r = drandRoundAt(Date.now());
    expect(drandRoundTime(r)).toBeLessThanOrEqual(Date.now());
    expect(drandRoundTime(r + 1)).toBeGreaterThan(Date.now());
  });
});

describe('money', () => {
  it('formats and declines', () => {
    expect(formatMartin(34756).replace(/\s/g, ' ')).toBe('347,56');
    expect(martinWord(100)).toBe('Martin');
    expect(martinWord(300)).toBe('Martinové');
    expect(martinWord(500)).toBe('Martinů');
    expect(martinWord(0)).toBe('Martinů');
    expect(martinWord(150)).toBe('Martinu');
  });
  it('parses', () => {
    expect(parseMartin('12')).toBe(1200);
    expect(parseMartin('12,5')).toBe(1250);
    expect(parseMartin('1 000.25')).toBe(100025);
    expect(parseMartin('1,234')).toBe(null);
    expect(parseMartin('-1')).toBe(null);
    expect(toInput(1250)).toBe('12,50');
  });
});
