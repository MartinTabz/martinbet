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

import { minePositions, minesMultiplier, minesPayout } from './mines';
describe('mines', () => {
  it('multiplier', () => {
    expect(minesMultiplier(1, 0)).toBe(1);
    expect(minesMultiplier(1, 1)).toBeCloseTo((25 / 24) * 0.99);
    expect(minesMultiplier(24, 1)).toBeCloseTo(25 * 0.99);
    expect(minesPayout(10000, 3, 2)).toBe(Math.floor(10000 * (25 / 22) * (24 / 21) * 0.99));
  });
  it('positions are deterministic, unique and roughly uniform', async () => {
    const a = await minePositions('s', 'c', 24);
    expect(a).toEqual(await minePositions('s', 'c', 24));
    expect(new Set(a).size).toBe(24);
    const b = await minePositions('s', 'c', 63, 64);
    expect(new Set(b).size).toBe(63);
    expect(Math.max(...b)).toBeLessThan(64);
    expect(minesMultiplier(63, 1, 64)).toBeCloseTo(64 * 0.99);
    expect(minesPayout(10_000_000, 32, 32, 64)).toBe(10_000_000 * 100);
    const counts = new Array(25).fill(0);
    for (let i = 0; i < 4000; i++) for (const p of await minePositions('seed' + i, 'c', 3)) counts[p]++;
    const exp = (4000 * 3) / 25;
    for (const c of counts) expect(Math.abs(c - exp)).toBeLessThan(exp * 0.2);
  });
});

import { cardSequence, handValue, cardFromIndex, isBlackjack } from './blackjack';
describe('blackjack', () => {
  const c = (rank: number) => ({ rank, suit: 's' as const });
  it('hand values', () => {
    expect(handValue([c(1), c(13)])).toEqual({ total: 21, soft: true });
    expect(isBlackjack([c(1), c(12)])).toBe(true);
    expect(handValue([c(1), c(1), c(9)])).toEqual({ total: 21, soft: true });
    expect(handValue([c(1), c(6), c(10)])).toEqual({ total: 17, soft: false });
    expect(handValue([c(10), c(9), c(5)]).total).toBe(24);
  });
  it('card sequence uniform-ish and deterministic', async () => {
    const a = await cardSequence('s', 'c', 5200);
    expect(a).toEqual(await cardSequence('s', 'c', 5200));
    const counts = new Array(52).fill(0);
    for (const i of a) counts[i]++;
    for (const n of counts) expect(Math.abs(n - 100)).toBeLessThan(45);
    expect(cardFromIndex(51)).toEqual({ rank: 13, suit: 'c' });
  });
});
