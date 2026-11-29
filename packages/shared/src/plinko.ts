/**
 * Plinko: the ball falls through `rows` rows of pegs; at every peg it goes left or right and lands
 * in one of `rows + 1` slots.
 *
 * Provably fair: before every drop the server commits to SHA-256(serverSeed). The path is
 * HMAC_SHA256(serverSeed, clientSeed): byte i of the hash decides row i (< 128 left, ≥ 128 right),
 * so both directions have exactly the same chance. The server seed is revealed with the result.
 */
import { hmacSha256Hex } from './fair';

export const PLINKO_RISKS = ['low', 'medium', 'high', 'martin'] as const;
export type PlinkoRisk = (typeof PLINKO_RISKS)[number];
export const PLINKO_RISK_LABEL: Record<PlinkoRisk, string> = { low: 'Nízké', medium: 'Střední', high: 'Vysoké', martin: 'Martin' };

export const PLINKO_MIN_ROWS = 8;
export const PLINKO_MAX_ROWS = 16;

/** Left half of every table including the middle slot; the right half mirrors it. RTP ≈ 99 %. */
const HALF: Record<PlinkoRisk, Record<number, number[]>> = {
  low: {
    8: [5.6, 2.1, 1.1, 1, 0.5],
    9: [5.6, 2, 1.6, 1, 0.7],
    10: [8.9, 3, 1.4, 1.1, 1, 0.5],
    11: [8.4, 3, 1.9, 1.3, 1, 0.7],
    12: [10, 3, 1.6, 1.4, 1.1, 1, 0.5],
    13: [8.1, 4, 3, 1.9, 1.2, 0.9, 0.7],
    14: [7.1, 4, 1.9, 1.4, 1.3, 1.1, 1, 0.5],
    15: [15, 8, 3, 2, 1.5, 1.1, 1, 0.7],
    16: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5],
  },
  medium: {
    8: [13, 3, 1.3, 0.7, 0.4],
    9: [18, 4, 1.7, 0.9, 0.5],
    10: [22, 5, 2, 1.4, 0.6, 0.4],
    11: [24, 6, 3, 1.8, 0.7, 0.5],
    12: [33, 11, 4, 2, 1.1, 0.6, 0.3],
    13: [43, 13, 6, 3, 1.3, 0.7, 0.4],
    14: [58, 15, 7, 4, 1.9, 1, 0.5, 0.2],
    15: [88, 18, 11, 5, 3, 1.3, 0.5, 0.3],
    16: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3],
  },
  high: {
    8: [29, 4, 1.5, 0.3, 0.2],
    9: [43, 7, 2, 0.6, 0.2],
    10: [76, 10, 3, 0.9, 0.3, 0.2],
    11: [120, 14, 5.2, 1.4, 0.4, 0.2],
    12: [170, 24, 8.1, 2, 0.7, 0.2, 0.2],
    13: [260, 37, 11, 4, 1, 0.2, 0.2],
    14: [420, 56, 18, 5, 1.9, 0.3, 0.2, 0.2],
    15: [620, 83, 27, 8, 3, 0.5, 0.2, 0.2],
    16: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2],
  },
  /** All or nothing: the middle pays almost nothing, the edges are the Martin jackpots. */
  martin: {
    8: [77, 2, 0.7, 0.2, 0.1],
    9: [111, 4.8, 1.5, 0.4, 0.1],
    10: [222, 7, 2, 0.6, 0.2, 0.1],
    11: [333, 11, 4.3, 1.1, 0.3, 0.1],
    12: [777, 17, 5.6, 1.4, 0.5, 0.1, 0.1],
    13: [1111, 32, 9, 3.4, 0.8, 0.1, 0.1],
    14: [2222, 48, 15, 4.2, 1.5, 0.2, 0.1, 0.1],
    15: [3333, 72, 24, 7.4, 2.6, 0.4, 0.1, 0.1],
    16: [5555, 120, 24, 8, 3.7, 1.9, 0.1, 0.1, 0.1],
  },
};

export const isPlinkoRisk = (r: unknown): r is PlinkoRisk => typeof r === 'string' && (PLINKO_RISKS as readonly string[]).includes(r);
export const isPlinkoRows = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= PLINKO_MIN_ROWS && (n as number) <= PLINKO_MAX_ROWS;

/** Multipliers of all `rows + 1` slots, left to right. */
export function plinkoTable(risk: PlinkoRisk, rows: number): number[] {
  const half = HALF[risk][rows];
  if (!half) throw new Error(`no plinko table for ${risk}/${rows}`);
  const slots = rows + 1;
  return [...half, ...half.slice(0, Math.floor(slots / 2)).reverse()];
}

/** Multiplier in hundredths (integer), so payouts never depend on float rounding. */
export const plinkoMultiplier100 = (risk: PlinkoRisk, rows: number, slot: number) => Math.round(plinkoTable(risk, rows)[slot]! * 100);
export const plinkoPayout = (bet: number, m100: number) => Math.floor((bet * m100) / 100);

/** 0 = left, 1 = right for every row. The slot is the number of rights. */
export async function plinkoPath(serverSeed: string, clientSeed: string, rows: number): Promise<number[]> {
  const hash = await hmacSha256Hex(serverSeed, clientSeed);
  return Array.from({ length: rows }, (_, i) => (parseInt(hash.slice(i * 2, i * 2 + 2), 16) >= 128 ? 1 : 0));
}

/** "0,5×", "16×", "5 555×" */
export function formatPlinko(m: number): string {
  return `${m.toLocaleString('cs-CZ', { maximumFractionDigits: 2 })}×`;
}

export interface PlinkoDrop {
  id: number;
  bet: number;
  risk: PlinkoRisk;
  rows: number;
  path: number[];
  slot: number;
  multiplier: number;
  payout: number;
  serverSeed: string;
  seedHash: string;
  clientSeed: string;
}

export interface PlinkoResponse {
  drop: PlinkoDrop;
  balance: number;
  /** Commitment for the next drop. */
  nextSeedHash: string;
}

export interface PlinkoVerify extends PlinkoDrop {
  player: string;
  createdAt: string;
}
