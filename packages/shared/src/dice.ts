/**
 * Dice (Kostky): a roll from 0,00 to 99,99. The player picks a target and a side:
 * "over" wins when roll ≥ target, "under" wins when roll < target.
 *
 * Everything is in hundredths (integers): roll 0–9 999, target 1–9 999, so the win chance is an
 * exact number of the 10 000 outcomes and the multiplier never depends on float rounding.
 * Multiplier = 99 % / win chance (1 % house edge), floored to 4 decimals.
 *
 * Provably fair: before every roll the server commits to SHA-256(serverSeed). The roll is taken
 * from HMAC_SHA256(serverSeed, clientSeed): 32-bit chunks with rejection sampling, n mod 10 000.
 * The server seed is revealed with the result.
 */
import { hmacSha256Hex } from './fair';

export type DiceSide = 'over' | 'under';
export const DICE_SIDES = ['over', 'under'] as const;
export const DICE_SIDE_LABEL: Record<DiceSide, string> = { over: 'Nad', under: 'Pod' };

/** Number of outcomes (0,00–99,99). */
export const DICE_OUTCOMES = 10_000;
/** Win chance bounds in outcomes: 0,01 % – 98 %. */
export const DICE_MIN_WIN = 1;
export const DICE_MAX_WIN = 9_800;
/** No single roll pays more than 10 000 000 Martinů. */
export const DICE_MAX_PAYOUT = 10_000_000 * 100;
/** 99 % of the outcomes, times 10 000 for the 4 decimals of the multiplier. */
const RTP_X = 9_900 * 10_000;

export const isDiceSide = (s: unknown): s is DiceSide => s === 'over' || s === 'under';

/** Number of winning outcomes for the target and side. */
export const diceWinCount = (target: number, side: DiceSide) => (side === 'over' ? DICE_OUTCOMES - target : target);

export const isDiceTarget = (target: unknown, side: DiceSide): target is number => {
  if (!Number.isInteger(target)) return false;
  const w = diceWinCount(target as number, side);
  return w >= DICE_MIN_WIN && w <= DICE_MAX_WIN;
};

/** Allowed targets for the side (inclusive). */
export function diceTargetRange(side: DiceSide): [number, number] {
  return side === 'over' ? [DICE_OUTCOMES - DICE_MAX_WIN, DICE_OUTCOMES - DICE_MIN_WIN] : [DICE_MIN_WIN, DICE_MAX_WIN];
}

/** Multiplier × 10 000 for the number of winning outcomes. */
export const diceMultiplierX = (winCount: number) => Math.floor(RTP_X / winCount);

/** Target (hundredths) whose multiplier is closest to `multiplier`, clamped to the allowed range. */
export function diceTargetFor(multiplier: number, side: DiceSide): number {
  const win = Math.min(DICE_MAX_WIN, Math.max(DICE_MIN_WIN, Math.round(9_900 / multiplier)));
  return side === 'over' ? DICE_OUTCOMES - win : win;
}

/** Target for a win chance in percent (e.g. 49,5). */
export function diceTargetForChance(chance: number, side: DiceSide): number {
  const win = Math.min(DICE_MAX_WIN, Math.max(DICE_MIN_WIN, Math.round(chance * 100)));
  return side === 'over' ? DICE_OUTCOMES - win : win;
}

export const diceWins = (roll: number, target: number, side: DiceSide) => (side === 'over' ? roll >= target : roll < target);

export const dicePayout = (bet: number, multiplierX: number) => Math.min(DICE_MAX_PAYOUT, Math.floor((bet * multiplierX) / 10_000));

/** Unbiased roll 0–9 999 from the seeds. */
export async function diceRoll(serverSeed: string, clientSeed: string): Promise<number> {
  const hash = await hmacSha256Hex(serverSeed, clientSeed);
  const max = 2 ** 32;
  const limit = max - (max % DICE_OUTCOMES);
  for (let i = 0; i + 8 <= hash.length; i += 8) {
    const n = parseInt(hash.slice(i, i + 8), 16);
    if (n < limit) return n % DICE_OUTCOMES;
  }
  // Practically unreachable (all 8 chunks rejected: probability ~1e-50).
  return parseInt(hash.slice(0, 8), 16) % DICE_OUTCOMES;
}

const fmtRoll = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtMult = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 4, maximumFractionDigits: 4 });

/** 5050 → "50,50" */
export const formatDice = (hundredths: number) => fmtRoll.format(hundredths / 100);
/** 20000 → "2,0000×" */
export const formatDiceMultiplier = (multiplierX: number) => `${fmtMult.format(multiplierX / 10_000)}×`;

export interface DiceBet {
  id: number;
  bet: number;
  side: DiceSide;
  target: number;
  roll: number;
  win: boolean;
  /** Multiplier × 10 000. */
  multiplierX: number;
  payout: number;
  serverSeed: string;
  seedHash: string;
  clientSeed: string;
}

export interface DiceResponse {
  bet: DiceBet;
  balance: number;
  /** Commitment for the next roll. */
  nextSeedHash: string;
}

export interface DiceVerify extends DiceBet {
  player: string;
  createdAt: string;
}
