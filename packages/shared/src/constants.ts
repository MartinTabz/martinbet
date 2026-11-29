/** All money is stored as integer hundredths of a Martin ("haléře"). 100 = 1 Martin. */
export const CENTS = 100;

export const MIN_BET = 1 * CENTS;
export const MAX_BET = 100_000 * CENTS;

/** Fake payment gateway: at most this much in any rolling hour. */
export const DEPOSIT_LIMIT_PER_HOUR = 10_000 * CENTS;
export const DEPOSIT_PRESETS = [100, 500, 1_000, 2_500, 5_000, 10_000].map((m) => m * CENTS);

export type Color = 'red' | 'black' | 'green';

export const MULTIPLIER: Record<Color, number> = { red: 2, black: 2, green: 14 };

/** 0 is green, 1–7 red, 8–14 black. */
export const SLOTS = 15;

export function colorOf(n: number): Color {
  if (n === 0) return 'green';
  return n <= 7 ? 'red' : 'black';
}

/** Order of tiles on the strip: green, then alternating black/red. */
export const STRIP_ORDER = [0, 11, 5, 10, 6, 9, 7, 8, 1, 14, 2, 13, 3, 12, 4] as const;

export const TIMING = {
  /** Countdown after the first bet. */
  bettingMs: 15_000,
  /** Small delay before the animation starts so every client receives the event in time. */
  rollLeadMs: 600,
  /** Spin animation length. */
  rollMs: 7_000,
  /** How long the result stays on screen before the next round. */
  resultMs: 3_500,
} as const;

/** drand "quicknet" beacon (League of Entropy): a new public random value every 3 s. */
export const DRAND = {
  chainHash: '52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971',
  genesis: 1692803367,
  period: 3,
  relays: ['https://api.drand.sh', 'https://drand.cloudflare.com', 'https://api2.drand.sh', 'https://api3.drand.sh'],
} as const;

/** drand round that is current at the given time (ms). */
export function drandRoundAt(ms: number): number {
  return Math.floor((ms / 1000 - DRAND.genesis) / DRAND.period) + 1;
}

/** Time (ms) at which the given drand round is published. */
export function drandRoundTime(round: number): number {
  return (DRAND.genesis + (round - 1) * DRAND.period) * 1000;
}

export function drandUrl(round: number, relay: string = DRAND.relays[0]): string {
  return `${relay}/${DRAND.chainHash}/public/${round}`;
}
