import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CRASH_TIMING, crashMsFor, type PublicUser } from '@martinbet/shared';
import { db, lost } from './fake-db';
import type { Crash as CrashClass } from './crash';

let drandDown = false;
vi.mock('./db', async () => ({ sql: (await import('./fake-db')).db.sql }));
vi.mock('./chain', () => ({ takeNextSeed: async () => ({ chainId: 1, chainIndex: 0, seed: 's', seedHash: 'h' }), seedFor: async () => 'revealed' }));
vi.mock('./drand', () => ({
  fetchDrand: async () => {
    if (drandDown) throw new Error('drand down');
    return 'ab'.repeat(32);
  },
}));
vi.mock('@martinbet/shared', async (original) => ({
  ...(await original<typeof import('@martinbet/shared')>()),
  computeCrash: async () => ({ x100: 300 }), // every round crashes at 3,00×
}));
const { Crash } = await import('./crash');

const A: PublicUser = { id: 'a', name: 'Alice', avatar: null };
const B: PublicUser = { id: 'b', name: 'Bob', avatar: null };
const START = 100_000;

let rounds: { id: number; status: string; crash: number | null }[];
let bets: { id: number; round: number; user: string; amount: number; auto: number | null; cashout: number | null; payout: number | null }[];
let wallets: Record<string, number>;
let failing: { text: string; times: number }[];
let events: string[];
let balances: Record<string, number>;
let watching: boolean;
/** Money given to players without a ledger entry. */
let unbooked: number;
let crash: CrashClass;

const fail = (text: string, times = 1) => failing.push({ text, times });
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const round = (id: unknown) => rounds.find((r) => r.id === id)!;
const pay = (user: string, amount: number) => ({ user_id: user, balance: (wallets[user]! += amount) });

/** `guard` is the condition in the SQL that keeps a repeated write from paying twice; the handler only imitates it. */
function on(match: string | RegExp, fn: (v: unknown[]) => readonly unknown[], guard = '') {
  db.on(match, ({ text, values }) => {
    expect(text).toContain(guard);
    const f = failing.find((x) => x.times > 0 && text.includes(x.text));
    if (f) {
      f.times--;
      throw lost();
    }
    return fn(values);
  });
}
const status = (from: string, to: string, id: unknown, crashed: number | null = null) => {
  const r = round(id);
  if (r.status !== from) return [];
  Object.assign(r, { status: to, crash: crashed });
  return [{ id }];
};

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  drandDown = false;
  rounds = [];
  bets = [];
  wallets = { a: START, b: START };
  failing = [];
  events = [];
  balances = {};
  watching = true;
  unbooked = 0;
  db.reset();
  db.snapshot = () => {
    const before = structuredClone({ rounds, bets, wallets, unbooked });
    return () => ({ rounds, bets, wallets, unbooked } = before);
  };
  on('insert into public.crash_rounds', () => {
    rounds.push({ id: rounds.length + 1, status: 'betting', crash: null });
    return [{ id: rounds.length }];
  });
  on('insert into public.crash_bets', ([amount, user, , roundId, , , auto]) => {
    bets.push({ id: bets.length + 1, round: roundId as number, user: user as string, amount: amount as number, auto: auto as number | null, cashout: null, payout: null });
    return [{ id: bets.length, balance: pay(user as string, -(amount as number)).balance }];
  });
  on("set status = 'locked'", ([, id]) => status('betting', 'locked', id));
  on("set status = 'running'", ([, x, , id]) => status('locked', 'running', id, x as number));
  // A cash-out: bet, balance and ledger in one statement.
  on('update public.crash_bets set cashout_x100 = ?', ([cashout, payout, id]) => {
    const b = bets.find((x) => x.id === id);
    if (!b || b.payout !== null) return [];
    Object.assign(b, { cashout, payout });
    return [{ balance: pay(b.user, payout as number).balance }];
  }, 'and payout is null');
  on('b.cashout_x100 as cashout, b.payout, p.balance', ([id]) => {
    const b = bets.find((x) => x.id === id);
    if (!b) return [];
    return [{ cashout: b.cashout, payout: b.payout, balance: wallets[b.user] }];
  });
  on(/^select status/, ([id]) => [{ status: round(id).status, chain_id: 1, chain_index: 0, crash_x100: round(id).crash, server_seed: 'revealed' }]);
  // The end of a round: bets the server does not know about are refunded, the rest is lost.
  on('set payout = amount where round_id', ([id, known]) => {
    const ids = (known as string).slice(1, -1).split(',').map(Number);
    return bets
      .filter((b) => b.round === id && b.payout === null && !ids.includes(b.id))
      .map((b) => ({ user_id: b.user, delta: (b.payout = b.amount), reason: 'refund' }));
  }, 'and payout is null');
  on('set payout = 0', ([id]) => {
    for (const b of bets) if (b.round === id && b.payout === null) b.payout = 0;
    return [];
  }, 'and payout is null');
  // An abandoned round: reached targets are paid, the rest is refunded.
  on('set cashout_x100 = case', (v) => {
    const at = v[0] as number | null;
    return bets
      .filter((b) => b.round === v.at(-1) && b.payout === null)
      .map((b) => {
        const won = at !== null && b.auto !== null && b.auto <= at;
        b.cashout = won ? b.auto : null;
        b.payout = won ? Math.floor((b.amount * b.auto!) / 100) : b.amount;
        return { user_id: b.user, delta: b.payout, reason: won ? 'payout' : 'refund' };
      });
  }, 'and payout is null');
  on('update public.profiles set balance = balance + ?', ([amount, user]) => {
    unbooked += amount as number;
    return [pay(user as string, amount as number)];
  });
  on(/^insert into public.ledger/, ([, amount]) => {
    unbooked -= amount as number;
    return [];
  });
  on(/^update public.crash_rounds set status = \?/, ([to, , , id]) => {
    round(id).status = to as string;
    return [];
  });
  on('select id, balance from public.profiles', ([id]) =>
    bets.filter((b) => b.round === id && b.cashout === null && b.payout! > 0).map((b) => ({ id: b.user, balance: wallets[b.user] })),
  );
  on('b.cashout_x100 is null as refund', ([id]) =>
    bets.filter((b) => b.round === id && b.payout! > 0).map((b) => ({ user_id: b.user, balance: wallets[b.user], refund: b.cashout === null })),
  );
  on("where status in ('betting', 'locked', 'running')", () => rounds.filter((r) => ['betting', 'locked', 'running'].includes(r.status)).map((r) => ({ id: r.id })));
  on("where status = 'finished' order by id desc", () => []);

  crash = new Crash(
    {
      round: (r) => events.push(`round ${r.id}`),
      bet: () => {},
      locked: (r) => events.push(`locked ${r.id}`),
      run: (r) => events.push(`run ${r.id}`),
      cashout: (r) => events.push(`cashout ${r.userId} ${r.cashout}`),
      end: (r) => events.push(`end ${r.id}`),
      idle: () => events.push('idle'),
      balance: (user, balance) => (balances[user] = balance),
      notice: () => events.push('refund notice'),
    },
    () => watching,
  );
  await crash.start();
  await wait(0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  expect(unbooked).toBe(0);
});

/** Moves to the moment when the running multiplier reaches `x100`. */
const TAKEOFF = CRASH_TIMING.bettingMs + CRASH_TIMING.startLeadMs;
const fly = (x100: number) => wait(TAKEOFF + crashMsFor(x100) + 5);
const rest = (from: number) => wait(crashMsFor(300) - crashMsFor(from) + 100);

describe('crash', () => {
  it('plays a round: automatic target, manual cash-out, loss', async () => {
    await crash.placeBet(A, 1000, 150);
    await crash.placeBet(B, 1000, null);
    await fly(200);
    const res = await crash.cashout('b');
    expect(res.cashout).toBeGreaterThanOrEqual(200);
    expect(res.payout).toBe(res.cashout * 10);
    await rest(200);
    expect(events).toEqual(['round 1', 'locked 1', 'run 1', 'cashout a 150', `cashout b ${res.cashout}`, 'end 1']);
    expect(wallets).toEqual({ a: START + 500, b: START - 1000 + res.payout });
    expect(balances).toEqual(wallets);
  });

  it('pays an accepted cash-out even when it cannot be written at once', async () => {
    await crash.placeBet(A, 1000, null);
    await fly(200);
    fail('update public.crash_bets set cashout_x100 = ?', 4);
    const answer = crash.cashout('a').then(
      (r) => r.payout,
      (e: Error) => e.message,
    );
    await wait(60_000);
    expect(await answer).toBeTruthy();
    expect(rounds[0]!.status).toBe('finished');
    expect(bets[0]!.payout).toBeGreaterThanOrEqual(2000);
    expect(wallets.a).toBe(START - 1000 + bets[0]!.payout!);
    expect(balances.a).toBe(wallets.a);
    expect(events.filter((e) => e.startsWith('cashout'))).toHaveLength(1);
  });

  it('pays an accepted cash-out also when the round breaks before it can be written', async () => {
    await crash.placeBet(A, 1000, null);
    await crash.placeBet(B, 1000, null);
    await fly(200);
    fail('update public.crash_bets set cashout_x100 = ?', 9); // more than the cash-out and the end of the round try
    const answer = crash.cashout('a').catch((e: Error) => e.message);
    await wait(60_000);
    expect(await answer).toContain('Výběr platí');
    expect(bets[0]).toMatchObject({ cashout: expect.any(Number), payout: expect.any(Number) });
    expect(bets[0]!.payout).toBeGreaterThanOrEqual(2000);
    // The player who did not cash out gets his bet back: nobody saw the end of the round.
    expect(wallets).toEqual({ a: START - 1000 + bets[0]!.payout!, b: START });
    expect(balances).toEqual(wallets);
  });

  it('pays an accepted cash-out once when only the answer gets lost', async () => {
    await crash.placeBet(A, 1000, null);
    await fly(200);
    let first = true;
    db.on('update public.crash_bets set cashout_x100 = ?', ({ values: [cashout, payout, id] }) => {
      const b = bets.find((x) => x.id === id)!;
      if (b.payout !== null) return [];
      Object.assign(b, { cashout, payout });
      const { balance } = pay(b.user, payout as number);
      if (first) {
        first = false;
        throw lost();
      }
      return [{ balance }];
    });
    const answer = crash.cashout('a');
    await wait(5000);
    expect((await answer).balance).toBe(wallets.a);
    expect(wallets.a).toBe(START - 1000 + bets[0]!.payout!);
  });

  it('refunds a broken round before the next one starts', async () => {
    drandDown = true;
    await crash.placeBet(A, 1000, 150);
    fail(/^select status/.source.slice(1), 2); // settling fails twice as well
    await wait(CRASH_TIMING.bettingMs + 100);
    drandDown = false;
    expect(rounds).toHaveLength(1);
    await expect(crash.placeBet(A, 1000, null)).rejects.toThrow('Sázky jsou uzavřené');
    await wait(20_000);
    expect(rounds.map((r) => r.status)[0]).toBe('cancelled');
    expect(rounds.length).toBeGreaterThan(1);
    expect(wallets.a).toBe(START);
    expect(events.filter((e) => e === 'refund notice')).toHaveLength(1);
    expect(events.indexOf('refund notice')).toBeLessThan(events.indexOf('round 2'));
  });

  it('settles a broken round even when everybody has left', async () => {
    drandDown = true;
    await crash.placeBet(A, 1000, null);
    watching = false;
    await wait(CRASH_TIMING.bettingMs + 10_000);
    expect(rounds.map((r) => r.status)).toEqual(['cancelled']);
    expect(wallets.a).toBe(START);
    expect(events.at(-1)).toBe('idle');
  });

  it('goes on when the account of a winning player was deleted during the round', async () => {
    await crash.placeBet(A, 1000, 150);
    await crash.placeBet(B, 1000, null);
    bets = bets.filter((b) => b.user !== 'a');
    await fly(300);
    await wait(CRASH_TIMING.resultMs + 1000);
    expect(rounds.map((r) => r.status)).toEqual(['finished', 'betting']);
    expect(bets[0]).toMatchObject({ user: 'b', payout: 0 });
    expect(events).not.toContain('refund notice');
  });

  it.each([false, true])('refunds a bet that was written although its player saw an error (answer to the refund lost: %s)', async (again) => {
    db.on('insert into public.crash_bets', ({ values: [amount, user, , roundId, , , auto] }) => {
      bets.push({ id: 1, round: roundId as number, user: user as string, amount: amount as number, auto: auto as number | null, cashout: null, payout: null });
      pay(user as string, -(amount as number));
      throw lost();
    });
    await expect(crash.placeBet(A, 1000, null)).rejects.toThrow('CONNECTION_CLOSED');
    await fly(290);
    if (again) {
      db.committed = () => {
        db.committed = () => {};
        throw lost();
      };
    }
    await wait(1000);
    expect(rounds[0]!.status).toBe('finished');
    expect(wallets.a).toBe(START);
    expect(balances.a).toBe(START);
  });

  it('after a restart pays reached targets and refunds the rest', async () => {
    watching = false;
    rounds = [{ id: 1, status: 'running', crash: 200 }];
    const bet = { round: 1, amount: 1000, cashout: null, payout: null };
    bets = [
      { ...bet, id: 1, user: 'a', auto: 150 },
      { ...bet, id: 2, user: 'b', auto: 250 },
    ];
    fail('set cashout_x100 = case'); // the connection drops once more
    const started = new Crash({} as never, () => false).start();
    await wait(5000);
    await started;
    expect(rounds[0]!.status).toBe('finished');
    expect(wallets).toEqual({ a: START + 1500, b: START + 1000 });
  });
});
