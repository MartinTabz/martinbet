import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, lost } from './fake-db';
import { UserError } from './errors';

vi.mock('./db', async () => ({ sql: (await import('./fake-db')).db.sql }));
const wallet = await import('./wallet');

const ADMIN = '11111111-1111-4111-8111-111111111111';
const PLAYER = '22222222-2222-4222-8222-222222222222';

let balance: { martin: number; czk: number };
let ledger: { delta: number; reason: string; ref: string }[];

/** The next transaction goes through, but its answer does not arrive. */
const loseAnswer = () => {
  db.committed = () => {
    db.committed = () => {};
    throw lost();
  };
};
async function settle<T>(p: Promise<T>) {
  const done = p.then((value) => ({ value, error: null }), (error: Error) => ({ value: null, error }));
  await vi.advanceTimersByTimeAsync(10_000);
  return done;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  balance = { martin: 1000, czk: 0 };
  ledger = [];
  db.reset();
  db.snapshot = () => {
    const before = structuredClone({ balance, ledger });
    return () => ({ balance, ledger } = before);
  };
  db.on('pg_advisory_xact_lock', () => []);
  db.on("reason = 'deposit' and created_at >", () => ledger.filter((l) => l.reason === 'deposit').map((l) => ({ delta: l.delta, created_at: new Date() })));
  db.on('select 1 from public.ledger', ({ values: [, ref] }) => ledger.filter((l) => l.ref === ref));
  db.on(/^select balance from public.profiles/, () => [{ balance: balance.martin }]);
  db.on(/^select id, username/, () => [
    { id: PLAYER, username: 'Bob', avatar_url: null, discord_id: null, role: 'player', status: 'active', balance: balance.martin, balance_czk: balance.czk, created_at: new Date() },
  ]);
  db.on('set balance = balance + ?', ({ values: [amount] }) => {
    if (balance.martin + (amount as number) < 0) return [];
    return [{ balance: (balance.martin += amount as number) }];
  });
  db.on('set balance_czk = balance_czk + ?', ({ values: [amount] }) => [{ balance: (balance.czk += amount as number) }]);
  db.on('insert into public.ledger', ({ text, values }) => {
    ledger.push({ delta: values[1] as number, reason: /'(deposit|admin)'/.exec(text)![1]!, ref: values[3] as string });
    return [];
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('wallet', () => {
  it('a deposit is credited once when only its answer gets lost, also up to the limit', async () => {
    loseAnswer();
    const { value } = await settle(wallet.deposit(PLAYER, 1_000_000));
    expect(value).toMatchObject({ balance: 1_001_000, limit: { remaining: 0 } });
    expect(ledger).toHaveLength(1);
    // The next one is a new deposit.
    expect((await settle(wallet.deposit(PLAYER, 100))).error).toBeInstanceOf(UserError);
  });

  it('a grant is booked once when only its answer gets lost', async () => {
    loseAnswer();
    const { value } = await settle(wallet.adminUpdate(ADMIN, { userId: PLAYER, grant: -1000, grantCzk: 500 }, () => true));
    expect(value).toMatchObject({ balance: 0, balanceCzk: 500 });
    expect(ledger.map((l) => l.delta)).toEqual([-1000, 500]);
    // Repeating it on purpose is another grant.
    await settle(wallet.adminUpdate(ADMIN, { userId: PLAYER, grantCzk: 500 }, () => true));
    expect(balance.czk).toBe(1000);
  });

  it('a grant is not booked at all when the transaction failed', async () => {
    db.on('insert into public.ledger', () => {
      throw lost();
    });
    expect((await settle(wallet.adminUpdate(ADMIN, { userId: PLAYER, grant: 500 }, () => true))).error?.message).toContain('CONNECTION_CLOSED');
    expect(balance.martin).toBe(1000);
  });

  it.each([undefined, null, 5, 'nobody'])('refuses the user id %s', async (userId) => {
    await expect(wallet.adminUpdate(ADMIN, { userId } as never, () => true)).rejects.toThrow('Uživatel neexistuje.');
  });

  it('an admin cannot block himself, however he writes his id', async () => {
    await expect(wallet.adminUpdate(ADMIN.toLowerCase(), { userId: ADMIN.toUpperCase(), status: 'banned' }, () => true)).rejects.toThrow('Sám sebe');
  });
});
