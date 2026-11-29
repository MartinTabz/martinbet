import { DRAND, drandRoundTime, drandUrl } from '@martinbet/shared';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Waits until the given drand round is published and returns its randomness.
 * Tries every relay; gives up after `timeoutMs`.
 */
export async function fetchDrand(round: number, timeoutMs = 60_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  const wait = drandRoundTime(round) - Date.now();
  if (wait > 0) await sleep(wait + 150);

  let lastError: unknown;
  while (Date.now() < deadline) {
    for (const relay of DRAND.relays) {
      try {
        const res = await fetch(drandUrl(round, relay), { signal: AbortSignal.timeout(2500) });
        if (res.ok) {
          const body = (await res.json()) as { round: number; randomness: string };
          if (body.round === round && /^[0-9a-f]{64}$/.test(body.randomness)) return body.randomness;
        }
        lastError = new Error(`${relay}: HTTP ${res.status}`);
      } catch (e) {
        lastError = e;
      }
    }
    await sleep(700);
  }
  throw new Error(`drand round ${round} unavailable: ${String(lastError)}`);
}
