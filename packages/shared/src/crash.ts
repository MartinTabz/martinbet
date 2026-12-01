/**
 * Crash: a shared multiplayer round. Bets are open for 15 s, then a multiplier starts at 1,00× and
 * grows exponentially in time until it "crashes". Players cash out whenever they want (or at their
 * automatic target); whoever is still in when it crashes loses the bet.
 *
 * Provably fair exactly like roulette: the server seed comes from a hash chain (its hash is public
 * before the round) and the public seed is a drand beacon published only after betting closes.
 *
 *   hash  = HMAC_SHA256(serverSeed, `${drandRandomness}-${roundId}`)
 *   h     = first 52 bits of the hash, uniform in [0, 2^52)
 *   crash = floor(99 · 2^52 / (2^52 − h)) / 100, at least 1,00×, at most 10 000×
 *
 * P(crash ≥ m) = 0,99 / m, so every cash-out target returns 99 % on average (1 % house edge).
 * About 2 % of rounds crash instantly at 1,00×.
 */
import { hmacSha256Hex } from './fair';

/** Multipliers are integers in hundredths: 100 = 1,00×. */
export const CRASH_MIN_X100 = 100;
export const CRASH_MAX_X100 = 1_000_000;
/** Smallest automatic cash-out target: 1,01×. */
export const CRASH_MIN_AUTO_X100 = 101;

export const CRASH_TIMING = {
  /** Betting window before every round. */
  bettingMs: 15_000,
  /** Delay between the start event and the takeoff, so every client receives it in time. */
  startLeadMs: 700,
  /** How long the crashed graph stays on screen before the next betting window. */
  resultMs: 3_500,
} as const;

/**
 * Growth: m(t) = (1 + A·t) · e^(B·t). The linear part gives a lively start, the exponential part a
 * gentle, steady acceleration: 1,5× after ~3,7 s, 2× after ~7 s, 10× after ~28 s, 100× after ~68 s.
 */
export const CRASH_GROWTH = { linearPerMs: 0.00008, expPerMs: 0.00004 } as const;
const A = CRASH_GROWTH.linearPerMs;
const B = CRASH_GROWTH.expPerMs;

/** Exact (float) multiplier after `ms` of flight, for smooth drawing. */
export function crashMultiplierAt(ms: number): number {
  return ms <= 0 ? 1 : (1 + A * ms) * Math.exp(B * ms);
}

/** Multiplier (in hundredths, floored) after `ms` of flight. */
export function crashX100At(ms: number): number {
  if (ms <= 0) return CRASH_MIN_X100;
  return Math.max(CRASH_MIN_X100, Math.floor(100 * crashMultiplierAt(ms) + 1e-9));
}

/** Flight time (ms) at which the multiplier reaches `x100` (Newton's method on ln m(t)). */
export function crashMsFor(x100: number): number {
  if (x100 <= CRASH_MIN_X100) return 0;
  const target = Math.log(x100 / 100);
  let t = target / (A + B);
  for (let i = 0; i < 50; i++) {
    const f = Math.log(1 + A * t) + B * t - target;
    const next = Math.max(0, t - f / (A / (1 + A * t) + B));
    if (Math.abs(next - t) < 1e-9) return next;
    t = next;
  }
  return t;
}

export function crashMessage(drandRandomness: string, roundId: number): string {
  return `${drandRandomness}-${roundId}`;
}

/** Crash point from an HMAC hash (hex), in hundredths. */
export function crashFromHash(hash: string): number {
  const e = 2n ** 52n;
  const h = BigInt('0x' + hash.slice(0, 13));
  const x = Number((99n * e) / (e - h));
  return Math.min(CRASH_MAX_X100, Math.max(CRASH_MIN_X100, x));
}

export async function computeCrash(serverSeed: string, drandRandomness: string, roundId: number): Promise<{ x100: number; hash: string }> {
  const hash = await hmacSha256Hex(serverSeed, crashMessage(drandRandomness, roundId));
  return { x100: crashFromHash(hash), hash };
}

export const crashPayout = (bet: number, x100: number) => Math.floor((bet * x100) / 100);

/** 184 → "1,84×", 1000000 → "10 000,00×" */
export function formatCrash(x100: number): string {
  return `${(x100 / 100).toLocaleString('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`;
}

/** Parses "2", "2,5", "1.75×" into hundredths; null when invalid. */
export function parseCrashTarget(input: string): number | null {
  const s = input.replace(/[\s ×x]/gi, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const v = Math.round(Number(s) * 100);
  return Number.isSafeInteger(v) ? v : null;
}

/**
 * betting – 15 s window for bets
 * locked  – bets closed, waiting for the drand beacon
 * running – the multiplier is climbing
 * crashed – it crashed; result shown for a moment
 * idle    – nobody is watching, no rounds are played
 */
export type CrashPhase = 'idle' | 'betting' | 'locked' | 'running' | 'crashed';

export interface CrashBetView {
  id: number;
  roundId: number;
  user: { id: string; name: string; avatar: string | null };
  amount: number;
  /** Multiplier the bet was cashed out at (hundredths), null while still in / lost. */
  cashout: number | null;
  payout: number | null;
}

export interface CrashRoundView {
  id: number;
  phase: CrashPhase;
  seedHash: string;
  drandRound: number | null;
  bettingEndsAt: number | null;
  /** Server time (ms) of the takeoff. */
  startAt: number | null;
  /** Crash point (hundredths), known only after the crash. */
  crash: number | null;
  bets: CrashBetView[];
}

export interface CrashHistoryItem {
  id: number;
  crash: number;
}

export interface CrashState {
  round: CrashRoundView;
  history: CrashHistoryItem[];
  /** The automatic target of my bet in this round, if any. */
  myAuto: number | null;
  serverTime: number;
}

export interface CrashEnd {
  id: number;
  crash: number;
  serverSeed: string;
  /** Server time (ms) of the crash. */
  at: number;
}

export interface CrashVerify {
  id: number;
  crash: number;
  serverSeed: string;
  seedHash: string;
  drandRound: number;
  drandRandomness: string;
  chainId: number;
  chainIndex: number;
  finishedAt: string;
  bets: { user: string; amount: number; cashout: number | null; payout: number }[];
}
