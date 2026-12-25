import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TIMING, type PublicUser } from '@martinbet/shared';
import { db, lost } from './fake-db';
import type { Roulette as RouletteClass } from './roulette';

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
  computeRoll: async () => ({ number: 1, color: 'red', offset: 0 }), // red always wins (2×)
}));
const { Roulette } = await import('./roulette');

const A: PublicUser = { id: 'a', name: 'Alice', avatar: null };
const B: PublicUser = { id: 'b', name: 'Bob', avatar: null };
const START = 100_000;

interface Row {
  id: number;
  status: string;
  drand_round: number | null;
  color: string | null;
  server_seed: string | null;
  finished_at: Date | null;
}
let rounds: Row[];
let bets: { id: number; round: number; user: string; color: string; amount: number; payout: number | null }[];
let wallets: Record<string, number>;
/** Statements that contain this text fail; `times` says how often. */
let failing: { text: string; times: number }[];
let events: string[];
let balances: Record<string, number>;
let roulette: RouletteClass;

const fail = (text: string, times = 1) => failing.push({ text, times });
const round = (id: unknown) => rounds.find((r) => r.id === id)!;
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const ROUND = TIMING.bettingMs + TIMING.rollLeadMs + TIMING.rollMs;

/** A handler that first looks whether the statement is supposed to fail. */
function on(match: string | RegExp, fn: (v: unknown[], text: string) => readonly unknown[]) {
  db.on(match, ({ text, values }) => {
    const f = failing.find((x) => x.times > 0 && text.includes(x.text));
    if (f) {
      f.times--;
      throw lost();
    }
    return fn(values, text);
  });
}
const pay = (id: unknown, amount: (b: (typeof bets)[number]) => number) => {
  const paid = new Map<string, number>();
  for (const b of bets) if (b.round === id && amount(b) > 0) paid.set(b.user, (paid.get(b.user) ?? 0) + amount(b));
  return [...paid].map(([user, sum]) => {
    wallets[user]! += sum;
    return { id: user, user_id: user, payout: sum, balance: wallets[user]! };
  });
};
const status = (from: string[], to: string, id: unknown, set: Partial<Row> = {}) => {
  const r = round(id);
  if (!r || !from.includes(r.status)) return [];
  Object.assign(r, { status: to }, set);
  return [{ id, finished_at: r.finished_at }];
};

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(process, 'exit').mockImplementation((() => {
    events.push('exit');
  }) as never);
  drandDown = false;
  rounds = [];
  bets = [];
  wallets = { a: START, b: START };
  failing = [];
  events = [];
  balances = {};
  db.reset();
  db.snapshot = () => {
    const before = structuredClone({ rounds, bets, wallets });
    return () => ({ rounds, bets, wallets } = before);
  };
  on('insert into public.roulette_rounds', () => {
    rounds.push({ id: rounds.length + 1, status: 'waiting', drand_round: null, color: null, server_seed: null, finished_at: null });
    return [{ id: rounds.length }];
  });
  on('update public.profiles set balance = balance - ?', ([amount, user]) => {
    wallets[user as string]! -= amount as number;
    return [{ balance: wallets[user as string] }];
  });
  on('insert into public.roulette_bets', ([r, user, color, amount]) => {
    bets.push({ id: bets.length + 1, round: r as number, user: user as string, color: color as string, amount: amount as number, payout: null });
    return [{ id: bets.length }];
  });
  on(/^insert into public.ledger/, () => []);
  on('set total_bet = total_bet +', ([, id]) => (['waiting', 'betting'].includes(round(id).status) ? [{ id }] : []));
  on("set status = 'betting'", ([, drand, id]) => status(['waiting', 'betting'], 'betting', id, { drand_round: drand as number }));
  on("set status = 'waiting'", ([id]) => status(['waiting', 'betting'], 'waiting', id, { drand_round: null }));
  on("set status = 'locked'", ([, drand, id]) => status(['waiting', 'betting'], 'locked', id, { drand_round: drand as number }));
  on("set status = 'rolling'", ([, , color, , id]) => status(['locked'], 'rolling', id, { color: color as string }));
  on("set status = 'finished'", ([seed, , id]) => status(['rolling'], 'finished', id, { server_seed: seed as string, finished_at: new Date() }));
  on("set status = 'cancelled'", ([seed, id]) => status(['waiting', 'betting', 'locked'], 'cancelled', id, { server_seed: seed as string, finished_at: new Date() }));
  on(/^select (\*|status)/, ([id]) => (round(id) ? [{ ...round(id), chain_id: 1, chain_index: 0 }] : []));
  on('set payout = case', ([color, mult, id]) => {
    for (const b of bets) if (b.round === id) b.payout = b.color === color ? b.amount * (mult as number) : 0;
    return [];
  });
  on('sum(payout)', ([id]) => pay(id, (b) => b.payout ?? 0));
  on('sum(amount)', ([id]) => pay(id, (b) => b.amount));
  on('set payout = amount', ([id]) => {
    for (const b of bets) if (b.round === id) b.payout = b.amount;
    return [];
  });
  // A bet nobody was told about is taken out of the round and given back.
  on('select 1 from public.roulette_rounds', () => [{}]);
  on('delete from public.roulette_bets', ([id, known]) => {
    const ids = (known as string).slice(1, -1).split(',').map(Number);
    const unknown = bets.filter((b) => b.round === id && !ids.includes(b.id));
    bets = bets.filter((b) => !unknown.includes(b));
    return unknown.map((b) => ({ user_id: b.user, amount: b.amount }));
  });
  on('update public.profiles set balance = balance + ?', ([amount, user]) => [{ balance: (wallets[user as string]! += amount as number) }]);
  on('set total_bet = total_bet -', () => []);
  on('sum(b.payout)', ([id]) => bets.filter((b) => b.round === id && b.payout! > 0).map((b) => ({ user_id: b.user, payout: b.payout, balance: wallets[b.user] })));
  on('select id, balance from public.profiles', ([id]) => [...new Set(bets.filter((b) => b.round === id).map((b) => b.user))].map((u) => ({ id: u, balance: wallets[u] })));
  on('select id, balance from public.profiles where id = any', ([ids]) => (ids as string).slice(1, -1).split(',').map((u) => ({ id: u, balance: wallets[u] })));
  on("where status = 'finished' order by id desc", () => []);
  on("where status in ('waiting', 'betting', 'locked', 'rolling') order by id", () => rounds.filter((r) => !['finished', 'cancelled'].includes(r.status)).map((r) => ({ ...r })));

  const push = (b: Map<string, number>) => Object.assign(balances, Object.fromEntries(b));
  roulette = new Roulette({
    newRound: (r) => events.push(`new ${r.id}`),
    betting: (r) => events.push(`betting ${r.id}`),
    waiting: (r) => events.push(`waiting ${r.id}`),
    locked: (r) => events.push(`locked ${r.id}`),
    bet: () => {},
    rolling: (r) => events.push(`rolling ${r.id}`),
    finished: (r, b) => {
      events.push(`finished ${r.round.id}`);
      push(b);
    },
    notice: (m) => events.push(m.includes('vrác') ? 'refund notice' : m),
    balances: push,
  });
  await roulette.start();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Alice wins 1 000 (2×), Bob loses 1 000. */
async function betBoth() {
  await roulette.placeBet(A, 'red', 1000);
  await roulette.placeBet(B, 'black', 1000);
}
const PAID = { a: START + 1000, b: START - 1000 };
const BACK = { a: START, b: START };

describe('roulette', () => {
  it('plays a round and pays it', async () => {
    await betBoth();
    await wait(ROUND + 1000);
    expect(events).toEqual(['new 1', 'betting 1', 'locked 1', 'rolling 1', 'finished 1']);
    expect(wallets).toEqual(PAID);
    expect(balances).toEqual({ a: PAID.a });
  });

  it('does not refund a paid round when the next one cannot be opened', async () => {
    await betBoth();
    fail('insert into public.roulette_rounds');
    await wait(ROUND + TIMING.resultMs + 5000);
    expect(rounds.map((r) => r.status)).toEqual(['finished', 'waiting']);
    expect(wallets).toEqual(PAID);
    expect(events).not.toContain('refund notice');
    expect(events.at(-1)).toBe('new 2');
  });

  it('refunds once when drand is down, also when the next round cannot be opened', async () => {
    drandDown = true;
    await betBoth();
    fail('insert into public.roulette_rounds');
    await wait(TIMING.bettingMs + 10_000);
    expect(rounds.map((r) => r.status)).toEqual(['cancelled', 'waiting']);
    expect(wallets).toEqual(BACK);
    expect(balances).toEqual(BACK);
  });

  it('pays a rolled round even when paying fails at first: everybody has seen the colour', async () => {
    await betBoth();
    fail('sum(payout)', 2);
    await wait(ROUND + 10_000);
    expect(rounds[0]!.status).toBe('finished');
    expect(wallets).toEqual(PAID);
    expect(events.filter((e) => e === 'finished 1')).toHaveLength(1);
    expect(events).not.toContain('refund notice');
  });

  it('pays once when the answer to the payout gets lost', async () => {
    await betBoth();
    await wait(TIMING.bettingMs + 1000);
    db.committed = () => {
      db.committed = () => {};
      throw lost();
    };
    await wait(ROUND);
    expect(wallets).toEqual(PAID);
    expect(balances).toEqual({ a: PAID.a });
    expect(events.filter((e) => e === 'finished 1')).toHaveLength(1);
  });

  it('opens no new round before a broken one is settled', async () => {
    await betBoth();
    fail("set status = 'locked'");
    fail('sum(amount)', 2);
    await wait(TIMING.bettingMs + 1000);
    expect(rounds).toHaveLength(1);
    expect(wallets).toEqual({ a: START - 1000, b: START - 1000 });
    await wait(10_000);
    expect(rounds.map((r) => r.status)).toEqual(['cancelled', 'waiting']);
    expect(wallets).toEqual(BACK);
    expect(events.filter((e) => e === 'refund notice')).toHaveLength(1);
  });

  it('waits for the database as long as it takes, and never ends the process', async () => {
    await betBoth();
    fail("set status = 'locked'");
    fail('sum(amount)', 20);
    await wait(TIMING.bettingMs + 60_000);
    expect(rounds.map((r) => r.status)).toEqual(['betting']);
    await wait(10 * 60_000);
    expect(rounds.map((r) => r.status)).toEqual(['cancelled', 'waiting']);
    expect(wallets).toEqual(BACK);
    expect(events).not.toContain('exit');
  });

  /** The bet is stored, but the player is told that it failed. */
  const loseAnswer = async (user: PublicUser) => {
    db.committed = () => {
      db.committed = () => {};
      throw lost();
    };
    await expect(roulette.placeBet(user, 'red', 1000)).rejects.toThrow('CONNECTION_CLOSED');
  };

  it('gives back a bet whose answer got lost, also when nobody else bets', async () => {
    await loseAnswer(A);
    expect(wallets.a).toBe(START - 1000);
    await wait(TIMING.bettingMs + 100);
    expect(wallets.a).toBe(START);
    expect(balances.a).toBe(START);
    expect(bets).toHaveLength(0);
    expect(events).toEqual(['new 1', 'betting 1', 'waiting 1']);
  });

  it('tells the player about his refund also when the answer to the refund gets lost', async () => {
    await loseAnswer(A);
    db.committed = () => {
      db.committed = () => {};
      throw lost();
    };
    await wait(TIMING.bettingMs + 1000);
    expect(wallets.a).toBe(START);
    expect(balances.a).toBe(START);
  });

  it('goes on when somebody deleted the round in the database', async () => {
    await betBoth();
    rounds = [];
    bets = [];
    await wait(TIMING.bettingMs + 5000);
    expect(events.at(-1)).toBe('new 1');
    await roulette.placeBet(A, 'red', 1000);
    await wait(ROUND);
    expect(events.at(-1)).toBe('finished 1');
  });

  it('gives back a bet whose answer got lost and plays the round with the others', async () => {
    await loseAnswer(A);
    await wait(200);
    await roulette.placeBet(A, 'red', 1000); // he tries again, as he was told
    await roulette.placeBet(B, 'black', 1000);
    fail('delete from public.roulette_bets');
    await wait(ROUND + 2000);
    expect(events.at(-1)).toBe('finished 1');
    expect(wallets).toEqual(PAID);
  });

  it('takes no bets for a round that broke while going idle, and runs only one countdown', async () => {
    await betBoth();
    await wait(ROUND + TIMING.resultMs + 100); // round 2 counts down by itself
    expect(events.at(-1)).toBe('betting 2');
    fail("set status = 'waiting'");
    await wait(TIMING.bettingMs);
    await expect(roulette.placeBet(A, 'red', 1000)).rejects.toThrow('Sázky jsou uzavřené');
    await wait(3000);
    expect(events.at(-1)).toBe('new 3');
    await roulette.placeBet(A, 'red', 1000);
    await wait(TIMING.bettingMs - 100);
    expect(events).not.toContain('locked 3');
    await wait(ROUND);
    expect(events.filter((e) => e === 'locked 3')).toHaveLength(1);
    expect(events.filter((e) => e === 'finished 3')).toHaveLength(1);
  });

  it('stores the drand round even when the first write of it failed', async () => {
    fail("set status = 'betting'");
    await betBoth();
    await wait(ROUND + 1000);
    expect(rounds[0]).toMatchObject({ status: 'finished', drand_round: expect.any(Number) });
  });

  it('after a restart pays what was rolled and refunds the rest', async () => {
    rounds = [
      { id: 1, status: 'rolling', drand_round: 1, color: 'red', server_seed: null, finished_at: null },
      { id: 2, status: 'locked', drand_round: 2, color: null, server_seed: null, finished_at: null },
    ];
    bets = [
      { id: 1, round: 1, user: 'a', color: 'red', amount: 1000, payout: null },
      { id: 2, round: 2, user: 'b', color: 'red', amount: 1000, payout: null },
    ];
    wallets = { a: START - 1000, b: START - 1000 };
    fail('sum(payout)'); // the connection drops once more
    const started = roulette.start();
    await wait(5000);
    await started;
    expect(rounds.map((r) => r.status)).toEqual(['finished', 'cancelled', 'waiting']);
    expect(wallets).toEqual({ a: START + 1000, b: START });
  });
});
