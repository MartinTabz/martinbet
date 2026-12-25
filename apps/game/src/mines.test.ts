import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { minePositions, minesPayout } from '@martinbet/shared';
import { db, lost } from './fake-db';

vi.mock('./db', async () => ({ sql: (await import('./fake-db')).db.sql }));
const mines = await import('./mines');

/** The game and the wallet in the "database". */
let row: { status: 'active' | 'cashed' | 'busted'; payout: number; revealed: number[]; seed: string; clientSeed: string; mines: number } | null;
let balance: number;
/** The writes that end a game fail, or go through while only the answer gets lost. */
let trouble: 'none' | 'down' | 'lost';
/** So many writes of a found gem fail. */
let gemsLost: number;
let user = 'u0';

const nums = (v: unknown) => String(v).slice(1, -1).split(',').filter(Boolean).map(Number);
const positions = () => minePositions(row!.seed, row!.clientSeed, row!.mines);
const start = (count = 3) => mines.start(user, { bet: 1000, mines: count, clientSeed: 'abc' });

const realTimeout = setTimeout;
/** Runs `p` to its end, including the pauses between attempts. (The mines are placed by real, asynchronous crypto.) */
async function settle<T>(p: Promise<T>) {
  let over = false;
  const done = p.then((value) => ({ value, error: null }), (error: Error) => ({ value: null, error })).finally(() => (over = true));
  do {
    await vi.advanceTimersByTimeAsync(10_000);
    await new Promise((r) => realTimeout(r, 1));
  } while (!over);
  return done;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  user = `u${Number(user.slice(1)) + 1}`; // running games live in the module
  row = null;
  balance = 10_000;
  trouble = 'none';
  gemsLost = 0;
  db.reset();
  db.on('insert into public.mines_games', ({ values }) => {
    if (row?.status === 'active') throw Object.assign(new Error('duplicate'), { code: '23505' });
    balance -= values[0] as number;
    row = { status: 'active', payout: 0, revealed: [], mines: values[6] as number, seed: values[7] as string, clientSeed: values[9] as string };
    return [{ id: 1, balance }];
  });
  db.on('update public.mines_games set revealed', ({ values }) => {
    if (gemsLost-- > 0) throw lost();
    row!.revealed = nums(values[0]);
    return [];
  });
  const end = (status: 'busted' | 'cashed') => (values: unknown[]) => {
    if (trouble === 'down') throw lost();
    if (row!.status !== 'active') return [];
    Object.assign(row!, { status, revealed: nums(values[0]), payout: status === 'cashed' ? values[1] : 0 });
    balance += row!.payout;
    if (trouble === 'lost') throw lost();
    return [{ balance }];
  };
  // The condition in the SQL is what keeps a repeated write from paying twice; the handlers only imitate it.
  const once = (text: string) => expect(text).toMatch(/where id = \? and status = 'active' returning user_id/);
  db.on("set status = 'busted'", ({ text, values }) => (once(text), end('busted')(values)));
  db.on("set status = 'cashed'", ({ text, values }) => (once(text), end('cashed')(values)));
  db.on('and g.server_seed = ?', ({ values }) => {
    if (trouble === 'down') throw lost();
    return row?.seed === values[1] ? [{ id: 1, balance }] : [];
  });
  db.on('select g.status, g.payout, g.revealed, p.balance', () => {
    if (trouble === 'down') throw lost();
    return [{ ...row!, balance }];
  });
  db.on("from public.mines_games where status = 'active'", () =>
    row?.status === 'active' ? [{ id: 1, user_id: user, bet: 1000, tiles: 25, mines: row.mines, server_seed: row.seed, server_seed_hash: 'h', client_seed: row.clientSeed, revealed: row.revealed }] : [],
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('mines', () => {
  it('writes a bust before anybody learns where the mines are', async () => {
    await start();
    const all = await positions();
    db.on("set status = 'busted'", ({ values }) => {
      expect(mines.state(user).game).not.toHaveProperty('minePositions');
      Object.assign(row!, { status: 'busted', revealed: nums(values[0]) });
      return [{ balance }];
    });
    const { value } = await settle(mines.reveal(user, all[0]));
    expect(row!.status).toBe('busted');
    expect(value!.game).toMatchObject({ status: 'busted', hit: all[0], minePositions: all });
    expect(mines.state(user).game).toBeNull();
  });

  it('a mine stays hit while the database is away, and gives nothing away', async () => {
    await start();
    const all = await positions();
    const gem = [0, 1, 2, 3].find((t) => !all.includes(t))!;
    await mines.reveal(user, gem);
    trouble = 'down';
    expect((await settle(mines.reveal(user, all[0]))).error).toBeTruthy();
    expect(mines.state(user).game).toMatchObject({ status: 'active', revealed: [gem] });
    expect(mines.state(user).game).not.toHaveProperty('minePositions');

    // Whatever the player tries next, the game is lost.
    trouble = 'none';
    const { value } = await settle(mines.cashout(user));
    expect(value!.game).toMatchObject({ status: 'busted', payout: 0, hit: all[0] });
    expect(balance).toBe(9_000);
  });

  it('gives clicks that arrive while a bust is being written the same answer', async () => {
    await start();
    const all = await positions();
    const both = Promise.all([mines.reveal(user, all[0]), mines.reveal(user, all[1])]);
    const { value } = await settle(both);
    expect(value!.map((r) => r.game.hit)).toEqual([all[0], all[0]]);
    expect(db.log.filter((q) => q.includes("set status = 'busted'"))).toHaveLength(1);
  });

  it('pays a cash-out once, also when its answer gets lost', async () => {
    await start();
    const all = await positions();
    const gem = [0, 1, 2, 3].find((t) => !all.includes(t))!;
    await mines.reveal(user, gem);
    trouble = 'lost';
    const { value } = await settle(mines.cashout(user));
    const payout = minesPayout(1000, 3, 1);
    expect(value).toMatchObject({ balance: 9_000 + payout, game: { status: 'cashed', payout } });
    expect(balance).toBe(9_000 + payout);
    expect(mines.state(user).game).toBeNull();
  });

  it('after a cash-out that may have gone through, asks the database before the next move', async () => {
    await start();
    const all = await positions();
    const [a, b] = [0, 1, 2, 3, 4].filter((t) => !all.includes(t));
    await mines.reveal(user, a);
    trouble = 'down';
    expect((await settle(mines.cashout(user))).error).toBeTruthy();
    // It did go through after all.
    Object.assign(row!, { status: 'cashed', payout: 1111 });
    trouble = 'none';
    const { value } = await settle(mines.reveal(user, b));
    expect(value!.game).toMatchObject({ status: 'cashed', payout: 1111, revealed: [a] });
  });

  /** The new game is stored, but the answer does not arrive. */
  const loseStart = () =>
    db.on('insert into public.mines_games', ({ values }) => {
      if (row) throw Object.assign(new Error('duplicate'), { code: '23505' });
      balance -= values[0] as number;
      row = { status: 'active', payout: 0, revealed: [], mines: values[6] as number, seed: values[7] as string, clientSeed: values[9] as string };
      throw lost();
    });

  it('finds a game whose start was written but not answered', async () => {
    loseStart();
    const { value } = await settle(start());
    expect(value).toMatchObject({ balance: 9_000, game: { id: 1, status: 'active' } });
    expect(mines.state(user).game).toMatchObject({ id: 1 });
  });

  it('brings such a game back later when the database does not answer at all', async () => {
    loseStart();
    trouble = 'down';
    expect((await settle(start())).error?.message).toContain('CONNECTION_CLOSED');
    expect(mines.state(user).game).toBeNull();
    trouble = 'none';
    expect((await settle(start())).error?.message).toBe('Už máš rozehranou hru.');
    expect(mines.state(user).game).toMatchObject({ id: 1, status: 'active' });
  });

  it('stores found gems even when the first write fails, and once more before a shutdown', async () => {
    await start();
    const all = await positions();
    const [a, b] = [0, 1, 2, 3, 4].filter((t) => !all.includes(t));
    gemsLost = 1;
    await mines.reveal(user, a);
    await settle(Promise.resolve());
    expect(row!.revealed).toEqual([a]);
    gemsLost = 4;
    await mines.reveal(user, b);
    await settle(Promise.resolve());
    expect(row!.revealed).toEqual([a]);
    await settle(mines.flush());
    expect(row!.revealed).toEqual([a, b]);
  });

  it('a mine that could not be written is written before a shutdown', async () => {
    await start();
    const all = await positions();
    trouble = 'down';
    expect((await settle(mines.reveal(user, all[0]))).error).toBeTruthy();
    trouble = 'none';
    await settle(mines.flush());
    expect(row!.status).toBe('busted');
  });
});
