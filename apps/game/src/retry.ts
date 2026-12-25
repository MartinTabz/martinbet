import { UserError } from './errors';

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, ms)));

/**
 * Repeats a database write that failed, with a growing pause. The connection can drop after the commit
 * and before the answer, so `fn` must recognise that an earlier attempt already went through.
 * A UserError is an answer, not a failure: it is thrown on at once.
 */
export async function retry<T>(fn: () => Promise<T>, tries = 4, pauseMs = 400): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof UserError || i >= tries) throw e;
      console.error(`[retry] attempt ${i} of ${tries} failed`, e);
      await sleep(pauseMs * i);
    }
  }
}

/**
 * After a bet whose write failed with `e`: `find` looks for it, because it may be stored and only its answer got
 * lost. Returns what it found, throws `e` when there is nothing (or when the database still does not answer).
 */
export async function findWritten<T>(e: unknown, find: () => PromiseLike<readonly T[]>): Promise<readonly T[]> {
  const rows = await retry(async () => find()).catch(() => []);
  if (rows.length === 0) throw e;
  return rows;
}
