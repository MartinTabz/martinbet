/**
 * Provably fair roulette.
 *
 * - Server seeds come from a pre-generated SHA-256 hash chain used backwards, so the hash of
 *   every round's seed is published before the round, and equals the previous round's seed.
 * - The public seed is a drand beacon value that is published only after betting closes.
 * - result = HMAC_SHA256(key = serverSeed, message = `${drandRandomness}-${roundId}`)
 *
 * Uses Web Crypto so the very same code runs on the game server and in the browser.
 */
import { colorOf, SLOTS, type Color } from './constants';

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(text: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

export async function hmacSha256Hex(key: string, message: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(await crypto.subtle.sign('HMAC', k, enc.encode(message)));
}

export interface RollResult {
  /** 0–14 */
  number: number;
  color: Color;
  /** Where inside the tile the strip stops, 0.1–0.9 (same for everyone). */
  offset: number;
  hash: string;
}

/** Unbiased 0–14 from a hex hash: 52-bit chunks with rejection sampling. */
export function numberFromHash(hash: string): number {
  const max = 2 ** 52;
  const limit = max - (max % SLOTS);
  for (let i = 0; i + 13 <= 52; i += 13) {
    const n = parseInt(hash.slice(i, i + 13), 16);
    if (n < limit) return n % SLOTS;
  }
  // Practically unreachable (probability ~1e-60).
  return parseInt(hash.slice(0, 13), 16) % SLOTS;
}

export function offsetFromHash(hash: string): number {
  const n = parseInt(hash.slice(56, 64), 16) / 2 ** 32;
  return 0.1 + n * 0.8;
}

export function rollMessage(drandRandomness: string, roundId: number): string {
  return `${drandRandomness}-${roundId}`;
}

export async function computeRoll(serverSeed: string, drandRandomness: string, roundId: number): Promise<RollResult> {
  const hash = await hmacSha256Hex(serverSeed, rollMessage(drandRandomness, roundId));
  const number = numberFromHash(hash);
  return { number, color: colorOf(number), offset: offsetFromHash(hash), hash };
}
