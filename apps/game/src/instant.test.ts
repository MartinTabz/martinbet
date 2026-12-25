/** Dice and Plinko: one statement per bet, nothing kept in memory but the next seed. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UserError } from './errors';
import { db, lost } from './fake-db';

vi.mock('./db', async () => ({ sql: (await import('./fake-db')).db.sql }));
const dice = await import('./dice');
const plinko = await import('./plinko');

const games = {
  dice: { state: dice.state, bet: (u: string) => dice.bet(u, { bet: 1000, side: 'over', target: 5000 }).then((r) => r.bet.seedHash) },
  plinko: { state: plinko.state, bet: (u: string) => plinko.drop(u, { bet: 1000, risk: 'low', rows: 8 }).then((r) => r.drop.seedHash) },
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  db.reset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Runs `p` to its end, including the pauses between attempts. */
async function settle<T>(p: Promise<T>) {
  const done = p.then((value) => ({ value, error: null }), (error: Error) => ({ value: null, error }));
  await vi.advanceTimersByTimeAsync(10_000);
  return done;
}

describe.each(['dice', 'plinko'] as const)('%s', (name) => {
  const g = games[name];

  it('never uses a seed again once the bet may have been written', async () => {
    db.on('insert into', () => {
      throw lost();
    });
    db.on('server_seed = ?', () => []);
    const first = g.state('lost').nextSeedHash;
    expect((await settle(g.bet('lost'))).error?.message).toContain('CONNECTION_CLOSED');
    expect(g.state('lost').nextSeedHash).not.toBe(first);
  });

  it('answers as usual when the bet was written and only the answer got lost', async () => {
    let seed: unknown;
    db.on('insert into', ({ values }) => {
      seed = values.find((v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v));
      throw lost();
    });
    db.on('server_seed = ?', ({ values }) => (values[1] === seed ? [{ id: 7, balance: 0 }] : []));
    const first = g.state('found').nextSeedHash;
    expect((await settle(g.bet('found'))).value).toBe(first);
  });

  it('keeps the promised seed when the bet was refused', async () => {
    db.on('insert into', () => []);
    const first = g.state('poor').nextSeedHash;
    await expect(g.bet('poor')).rejects.toThrow(UserError);
    expect(g.state('poor').nextSeedHash).toBe(first);
    db.on('insert into', () => [{ id: 1, balance: 0 }]);
    expect(await g.bet('poor')).toBe(first);
    expect(g.state('poor').nextSeedHash).not.toBe(first);
  });
});
