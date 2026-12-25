import type { Ack } from '@martinbet/shared';
import { UserError } from './errors';

/** What the player gets to read. Anything but a UserError is our problem: it goes to the log and the player sees a generic text. */
export function errorText(e: unknown): string {
  if (e instanceof UserError) return e.message;
  console.error(e);
  return 'Něco se pokazilo, zkus to znovu.';
}

/**
 * Wraps a socket handler so it always answers with an Ack and never throws – also when `fn` throws
 * before it returns a promise. An error that escapes from a socket handler ends the whole process.
 */
export function handle<T>(cb: unknown, fn: () => T | Promise<T>): void {
  if (typeof cb !== 'function') return;
  const reply = cb as (r: Ack<T>) => void;
  (async () => fn())()
    .then<Ack<T>, Ack<T>>(
      (data) => ({ ok: true, data }),
      (e) => ({ ok: false, error: errorText(e) }),
    )
    .then(reply)
    .catch((e) => console.error('[ack] could not answer', e));
}
