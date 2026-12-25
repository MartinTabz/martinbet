import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BjGame } from '@martinbet/shared';
import { db, lost } from './fake-db';

/** Ranks in dealing order: player, dealer, player, dealer hole, then the draws. */
let ranks: number[] = [];
vi.mock('@martinbet/shared', async (original) => ({
  ...(await original<typeof import('@martinbet/shared')>()),
  cardSequence: async (_s: string, _c: string, n: number) => [...ranks.map((r) => r - 1), ...Array(n).fill(1)].slice(0, n),
}));
vi.mock('./db', async () => ({ sql: (await import('./fake-db')).db.sql }));
const bj = await import('./blackjack');

/** The game and the wallet in the "database". */
let row: { status: 'active' | 'finished'; total_bet: number; payout: number; state: BjGame & { cursor: number } } | null;
let balance: number;
let ledger: number[];
let trouble: 'none' | 'down' | 'lost';
/** So many background writes fail. */
let movesLost: number;
let user = 'u0';

async function settle<T>(p: Promise<T>) {
  const done = p.then((value) => ({ value, error: null }), (error: Error) => ({ value: null, error }));
  await vi.advanceTimersByTimeAsync(10_000);
  return done;
}
const start = (r: number[]) => {
  ranks = r;
  return bj.start(user, { bet: 1000, clientSeed: 'abc' });
};
const json = (values: unknown[]) => JSON.parse(values.find((v): v is string => typeof v === 'string' && v.startsWith('{"hands"'))!);
const stored = () => ({ id: 1, user_id: user, bet: 1000, server_seed: 's', server_seed_hash: 'h', client_seed: 'c', ...row! });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  user = `u${Number(user.slice(1)) + 1}`; // running games live in the module
  row = null;
  balance = 10_000;
  ledger = [];
  trouble = 'none';
  movesLost = 0;
  db.reset();
  db.on('insert into public.blackjack_games', ({ values }) => {
    const state = json(values);
    const finished = state.phase === 'finished';
    row = { status: finished ? 'finished' : 'active', total_bet: state.totalBet, payout: state.payout, state };
    balance += state.payout - state.totalBet;
    ledger.push(-state.totalBet, ...(state.payout ? [state.payout] : []));
    if (trouble === 'lost') throw lost();
    return [{ id: 1, balance }];
  });
  // `save`: the stake, the hand and the payout in one statement.
  db.on('for update ), u as ( update public.profiles', ({ text, values }) => {
    // What keeps a repeated write from paying twice, and what is paid; the rest of the handler only imitates it.
    expect(text).toContain("status = 'active' and total_bet = ?");
    expect(text).toContain('balance = p.balance - ?::bigint + ?::bigint');
    if (trouble === 'down') throw lost();
    if (row!.status !== 'active' || row!.total_bet !== values[1]) return [];
    const state = json(values);
    const extra = state.totalBet - row!.total_bet;
    if (balance < extra) return [];
    row = { status: state.phase === 'finished' ? 'finished' : 'active', total_bet: state.totalBet, payout: state.payout, state };
    balance += state.payout - extra;
    ledger.push(...(extra ? [-extra] : []), ...(state.payout ? [state.payout] : []));
    if (trouble === 'lost') throw lost();
    return [{ balance }];
  });
  db.on('and g.server_seed = ?', () => {
    if (trouble === 'down') throw lost();
    return row ? [{ id: 1, balance }] : [];
  });
  db.on('update public.blackjack_games set state = ?', ({ text, values }) => {
    expect(text).toContain("status = 'active' and total_bet = ?");
    if (movesLost-- > 0) throw lost();
    if (row!.status === 'active' && row!.total_bet === values[2]) row!.state = json(values);
    return [];
  });
  db.on('select g.status, g.total_bet, g.state, p.balance', () => {
    if (trouble === 'down') throw lost();
    return [{ ...row!, balance }];
  });
  db.on("from public.blackjack_games where status = 'active'", () => (row?.status === 'active' ? [stored()] : []));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  expect(balance).toBe(10_000 + ledger.reduce((a, b) => a + b, 0));
});

describe('blackjack', () => {
  it('keeps the game when the payout cannot be written; the same move ends it later', async () => {
    await start([10, 6, 10, 10, 10]); // 20 against 16, the dealer draws 10 and busts
    trouble = 'down';
    expect((await settle(bj.action(user, 'stand'))).error).toBeTruthy();
    expect(bj.state(user).game).toMatchObject({ phase: 'player', totalBet: 1000 });
    expect(bj.state(user).game!.dealer[1]).toBeNull();
    trouble = 'none';
    const { value } = await settle(bj.action(user, 'stand'));
    expect(value!.game).toMatchObject({ phase: 'finished', payout: 2000 });
    expect(balance).toBe(11_000);
    expect(bj.state(user).game).toBeNull();
  });

  it('pays once when the answer to the payout gets lost', async () => {
    await start([10, 6, 10, 10, 10]);
    trouble = 'lost';
    const { value } = await settle(bj.action(user, 'stand'));
    expect(value).toMatchObject({ balance: 11_000, game: { phase: 'finished', payout: 2000 } });
    expect(value!.events.map((e) => e.type)).toEqual(['reveal', 'dealer']);
    expect(ledger).toEqual([-1000, 2000]);
  });

  it('takes the stake of a split together with the hand', async () => {
    await start([8, 6, 8, 10, 3, 2]);
    trouble = 'down';
    expect((await settle(bj.action(user, 'split'))).error).toBeTruthy();
    expect(bj.state(user).game!.hands).toHaveLength(1);
    expect([row!.total_bet, row!.state.hands.length, balance]).toEqual([1000, 1, 9_000]);
    trouble = 'lost';
    const { value } = await settle(bj.action(user, 'split'));
    expect(value!.game.hands).toHaveLength(2);
    expect([row!.total_bet, row!.state.hands.length, balance]).toEqual([2000, 2, 8_000]);
  });

  it('after a double that may have gone through, shows where the game is instead of doubling again', async () => {
    await start([8, 6, 8, 10, 3, 2]);
    trouble = 'down';
    expect((await settle(bj.action(user, 'split'))).error).toBeTruthy();
    const split = [3, 2].map((r) => ({ cards: [{ rank: 8, suit: 's' }, { rank: r, suit: 's' }], bet: 1000, doubled: false, splitAces: false, done: false }));
    Object.assign(row!, { total_bet: 2000, state: { ...row!.state, hands: split, totalBet: 2000, cursor: 6 } });
    balance -= 1000;
    ledger.push(-1000);
    trouble = 'none';
    const { value } = await settle(bj.action(user, 'double'));
    expect(value!.game).toMatchObject({ totalBet: 2000, phase: 'player' });
    expect(value!.game.hands).toHaveLength(2);
    expect(balance).toBe(8_000);
  });

  it('says so when the money for a double is missing, and the hand goes on', async () => {
    await start([5, 6, 6, 10]);
    ledger.push(-balance);
    balance = 0;
    expect((await settle(bj.action(user, 'double'))).error?.message).toBe('Nemáš dost Martinů.');
    expect(bj.state(user).game).toMatchObject({ phase: 'player', totalBet: 1000 });
  });

  it('a blackjack on the deal is stored finished and paid at once', async () => {
    const { value } = await settle(start([1, 6, 13, 10]));
    expect(value!.game).toMatchObject({ phase: 'finished', payout: 2500 });
    expect(row).toMatchObject({ status: 'finished', payout: 2500 });
    expect(balance).toBe(11_500);
    expect(bj.state(user).game).toBeNull();
  });

  it('finds a deal that was written but not answered', async () => {
    trouble = 'lost';
    const { value } = await settle(start([5, 6, 6, 10]));
    expect(value).toMatchObject({ balance: 9_000, game: { id: 1, phase: 'player' } });
    expect(value!.events).toHaveLength(4);
    expect(bj.state(user).game).toMatchObject({ id: 1 });
  });

  it('a move that ended the hand stands, although it could not be written: the error gave it away', async () => {
    await start([5, 6, 7, 10, 13, 10]); // 12 against 16; the next card busts, after a stand the dealer would bust
    trouble = 'down';
    expect((await settle(bj.action(user, 'hit'))).error).toBeTruthy();
    trouble = 'none';
    const { value } = await settle(bj.action(user, 'stand'));
    expect(value!.game).toMatchObject({ phase: 'finished', payout: 0, hands: [{ result: 'bust' }] });
    expect(balance).toBe(9_000);
  });

  it('a refused double gives nothing away, so another move is fine', async () => {
    await start([5, 6, 7, 10, 13, 10]);
    trouble = 'down';
    expect((await settle(bj.action(user, 'double'))).error).toBeTruthy();
    trouble = 'none';
    const { value } = await settle(bj.action(user, 'stand'));
    expect(value!.game).toMatchObject({ phase: 'finished', payout: 2000, totalBet: 1000 });
  });

  it('stores a card even when the first write fails, and once more before a shutdown', async () => {
    await start([2, 6, 3, 10, 2, 3, 4]);
    movesLost = 1;
    await bj.action(user, 'hit');
    await settle(Promise.resolve());
    expect(row!.state.hands[0]!.cards).toHaveLength(3);
    movesLost = 4;
    await bj.action(user, 'hit');
    await settle(Promise.resolve());
    expect(row!.state.hands[0]!.cards).toHaveLength(3);
    await settle(bj.flush());
    expect(row!.state.hands[0]!.cards).toHaveLength(4);
  });

  it('a move that ended the hand is written before a shutdown, also when it is just being tried again', async () => {
    await start([10, 6, 10, 10, 10]);
    trouble = 'down';
    expect((await settle(bj.action(user, 'stand'))).error).toBeTruthy();
    trouble = 'none';
    await settle(bj.flush());
    expect(row).toMatchObject({ status: 'finished', payout: 2000 });

    await start([10, 6, 10, 10, 10]);
    trouble = 'down';
    const stand = bj.action(user, 'stand');
    await vi.advanceTimersByTimeAsync(10);
    trouble = 'none';
    let flushed = false;
    void bj.flush().then(() => (flushed = true));
    await vi.advanceTimersByTimeAsync(10);
    expect(flushed).toBe(false);
    await settle(stand);
    expect(flushed).toBe(true);
    expect(row).toMatchObject({ status: 'finished', payout: 2000 });
  });

  it('a shutdown in the middle of a split does not put the old hand back', async () => {
    await start([8, 1, 8, 9, 3, 2]);
    movesLost = 4;
    await bj.action(user, 'noInsurance');
    await settle(Promise.resolve());
    db.on('for update ), u as ( update public.profiles', async ({ values }) => {
      row = { status: 'active', total_bet: 2000, payout: 0, state: json(values) };
      balance -= 1000;
      ledger.push(-1000);
      void bj.flush();
      await new Promise((r) => setTimeout(r, 50));
      return [{ balance }];
    });
    await settle(bj.action(user, 'split'));
    expect(row!.state.hands).toHaveLength(2);
    expect(db.log.filter((q) => q.startsWith('update public.blackjack_games set state')).length).toBeGreaterThan(4);
  });

  it('pays a game that ended but was left unpaid, instead of restoring it unplayable', async () => {
    const hand = { cards: [{ rank: 1, suit: 's' }, { rank: 13, suit: 's' }], bet: 1000, doubled: false, splitAces: false, done: true, result: 'blackjack', payout: 2500 };
    row = { status: 'active', total_bet: 1000, payout: 0, state: { hands: [hand], active: 0, dealer: [], holeShown: true, phase: 'finished', insurance: 'none', insuranceBet: 0, insurancePayout: 0, totalBet: 1000, payout: 0, cursor: 4 } as never };
    await settle(bj.restore());
    expect(row).toMatchObject({ status: 'finished', payout: 2500 });
    expect(ledger).toEqual([2500]);
    expect(bj.state(user).game).toBeNull();
  });
});
