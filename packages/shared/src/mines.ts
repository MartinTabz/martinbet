/**
 * Mines: 5×5 grid, the player picks how many mines (1–24) and reveals tiles until they cash out
 * or hit a mine.
 *
 * Provably fair: before the game the server commits to SHA-256(serverSeed). Mine positions are a
 * Fisher–Yates shuffle driven by HMAC_SHA256(serverSeed, `${clientSeed}:${i}`), where the client
 * seed comes from the player's browser. The server seed is revealed when the game ends.
 */
import { hmacSha256Hex } from './fair';

/** Board sizes the player can choose (5×5 … 8×8). */
export const MINES_GRIDS = [25, 36, 49, 64] as const;
export type MinesGrid = (typeof MINES_GRIDS)[number];
export const MINES_TILES = 25;
export const MINES_MIN = 1;
export const MINES_MAX = 24;
/** Highest possible payout of one game (in cents): 10 000 000 Martinů. */
export const MINES_MAX_PAYOUT = 10_000_000 * 100;

export const isMinesGrid = (n: number): n is MinesGrid => (MINES_GRIDS as readonly number[]).includes(n);
export const gridSide = (tiles: number) => Math.round(Math.sqrt(tiles));
/** 1 % house edge (RTP 99 %). */
export const MINES_EDGE = 0.01;

/** Payout multiplier after `safe` revealed gems with `mines` mines on the board. */
export function minesMultiplier(mines: number, safe: number, tiles: number = MINES_TILES): number {
  if (safe <= 0) return 1;
  let m = 1;
  for (let i = 0; i < safe; i++) m *= (tiles - i) / (tiles - mines - i);
  return m * (1 - MINES_EDGE);
}

/**
 * Payout (in cents, rounded down) after `safe` gems. Counted in whole numbers: the float multiplier can come
 * out as 1.1249999… instead of 1.125, and rounding that down would pay a cent less. `bet` is a whole number.
 */
export function minesPayout(bet: number, mines: number, safe: number, tiles: number = MINES_TILES): number {
  if (safe <= 0) return Math.min(MINES_MAX_PAYOUT, bet);
  let num = BigInt(bet) * BigInt(Math.round((1 - MINES_EDGE) * 100));
  let den = BigInt(100);
  for (let i = 0; i < safe; i++) {
    num *= BigInt(tiles - i);
    den *= BigInt(tiles - mines - i);
  }
  return Number(num / den < BigInt(MINES_MAX_PAYOUT) ? num / den : BigInt(MINES_MAX_PAYOUT));
}

/** "1,48×" – rounded down to two decimals, like the payout (the tolerance only covers the float error). */
export function formatMultiplier(m: number): string {
  return `${(Math.floor(m * 100 * (1 + 1e-13)) / 100).toLocaleString('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`;
}

/** Deterministic mine positions (sorted tile indexes 0–24). */
export async function minePositions(serverSeed: string, clientSeed: string, mines: number, tiles: number = MINES_TILES): Promise<number[]> {
  const floats: number[] = [];
  for (let i = 0; floats.length < mines; i++) {
    const hash = await hmacSha256Hex(serverSeed, `${clientSeed}:${i}`);
    for (let j = 0; j + 8 <= 64 && floats.length < mines; j += 8) floats.push(parseInt(hash.slice(j, j + 8), 16) / 2 ** 32);
  }
  const board = Array.from({ length: tiles }, (_, i) => i);
  for (let i = 0; i < mines; i++) {
    const j = i + Math.floor(floats[i]! * (tiles - i));
    [board[i], board[j]] = [board[j]!, board[i]!];
  }
  return board.slice(0, mines).sort((a, b) => a - b);
}

export function randomClientSeed(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export type MinesStatus = 'active' | 'cashed' | 'busted';

export interface MinesGame {
  id: number;
  bet: number;
  /** Board size: 25, 36, 49 or 64. */
  tiles: number;
  mines: number;
  revealed: number[];
  status: MinesStatus;
  /** Current multiplier (1 before the first gem). */
  multiplier: number;
  /** Multiplier after the next gem (null when nothing is left to reveal). */
  nextMultiplier: number | null;
  payout: number;
  seedHash: string;
  clientSeed: string;
  /** Only after the game ended. */
  minePositions?: number[];
  serverSeed?: string;
  /** Tile that blew up. */
  hit?: number;
}

export interface MinesState {
  game: MinesGame | null;
  /** Commitment for the next game. */
  nextSeedHash: string;
}

export interface MinesVerify {
  id: number;
  player: string;
  bet: number;
  tiles: number;
  mines: number;
  revealed: number[];
  status: MinesStatus;
  payout: number;
  serverSeed: string;
  seedHash: string;
  clientSeed: string;
  minePositions: number[];
  finishedAt: string;
}
