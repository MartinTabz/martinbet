/**
 * Mines: 5×5 grid, the player picks how many mines (1–24) and reveals tiles until they cash out
 * or hit a mine.
 *
 * Provably fair: before the game the server commits to SHA-256(serverSeed). Mine positions are a
 * Fisher–Yates shuffle driven by HMAC_SHA256(serverSeed, `${clientSeed}:${i}`), where the client
 * seed comes from the player's browser. The server seed is revealed when the game ends.
 */
import { hmacSha256Hex } from './fair';

export const MINES_TILES = 25;
export const MINES_MIN = 1;
export const MINES_MAX = 24;
/** 1 % house edge (RTP 99 %). */
export const MINES_EDGE = 0.01;

/** Payout multiplier after `safe` revealed gems with `mines` mines on the board. */
export function minesMultiplier(mines: number, safe: number): number {
  if (safe <= 0) return 1;
  let m = 1;
  for (let i = 0; i < safe; i++) m *= (MINES_TILES - i) / (MINES_TILES - mines - i);
  return m * (1 - MINES_EDGE);
}

export function minesPayout(bet: number, mines: number, safe: number): number {
  return Math.floor(bet * minesMultiplier(mines, safe));
}

/** "1,48×" – rounded down to two decimals, like the payout. */
export function formatMultiplier(m: number): string {
  return `${(Math.floor(m * 100) / 100).toLocaleString('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`;
}

/** Deterministic mine positions (sorted tile indexes 0–24). */
export async function minePositions(serverSeed: string, clientSeed: string, mines: number): Promise<number[]> {
  const floats: number[] = [];
  for (let i = 0; floats.length < mines; i++) {
    const hash = await hmacSha256Hex(serverSeed, `${clientSeed}:${i}`);
    for (let j = 0; j + 8 <= 64 && floats.length < mines; j += 8) floats.push(parseInt(hash.slice(j, j + 8), 16) / 2 ** 32);
  }
  const tiles = Array.from({ length: MINES_TILES }, (_, i) => i);
  for (let i = 0; i < mines; i++) {
    const j = i + Math.floor(floats[i]! * (MINES_TILES - i));
    [tiles[i], tiles[j]] = [tiles[j]!, tiles[i]!];
  }
  return tiles.slice(0, mines).sort((a, b) => a - b);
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
