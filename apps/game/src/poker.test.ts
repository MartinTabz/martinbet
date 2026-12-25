/**
 * Simulates poker rooms with an in-memory "database" and fake timers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POKER_TIMING, cardFromIndex, pokerDeal, pokerDeck, type Card, type PokerConfig, type PokerHole, type PokerView, type PublicUser } from '@martinbet/shared';
import { PokerRooms, PokerTable, type PokerHandPlayer, type PokerStore } from './poker';
import { UserError } from './errors';

const START = 1_000_00;

class FakeStore implements PokerStore {
  wallets = new Map<string, number>();
  rows = new Map<string, { seat: number; stack: number }>(); // userId → seat at table 1
  hands = new Map<number, { status: 'playing' | 'finished' | 'cancelled'; seed: string; randomness?: string; button: number; board?: Card[]; players?: PokerHandPlayer[]; pot?: number }>();
  private nextId = 0;
  failFinish = false;
  /** The database does not answer at all. */
  down = false;
  /** How long the seats take to load (a connection that hangs until it times out). */
  slowMs = 0;
  /** Statements that go through although the caller gets an error: the connection dropped before the answer. */
  lose = new Set<'sit' | 'topUp' | 'stand' | 'finish'>();

  private alive() {
    if (this.down) throw new Error('db down');
  }
  private answer<T>(op: 'sit' | 'topUp' | 'stand' | 'finish', v: T): T {
    if (this.lose.delete(op)) throw new Error('CONNECTION_CLOSED');
    return v;
  }
  /** Whose writes the last read of the seats waited for. */
  waitedFor: string[] | null = null;
  async seats(_t: number, writers: string[]) {
    this.waitedFor = writers;
    if (this.slowMs) await new Promise((r) => setTimeout(r, this.slowMs));
    this.alive();
    return [...this.rows].map(([userId, r]) => ({ ...r, user: U.find((u) => u.id === userId)! }));
  }
  /** So many reads of a wallet fail. */
  balanceLost = 0;
  async balance(userId: string) {
    this.alive();
    if (this.balanceLost-- > 0) throw new Error('CONNECTION_CLOSED');
    return this.wallet(userId);
  }
  wallet(u: string) {
    return this.wallets.get(u) ?? START;
  }
  /** Money is never created or lost. */
  total() {
    return [...this.wallets.values()].reduce((s, v) => s + v, 0) + [...this.rows.values()].reduce((s, v) => s + v.stack, 0);
  }
  async createHand(_t: number, h: { button: number }) {
    this.alive();
    const id = ++this.nextId;
    this.hands.set(id, { status: 'playing', seed: `seed${id}`, button: h.button });
    return { id, seed: `seed${id}`, seedHash: `hash${id}` };
  }
  async startHand(id: number, randomness: string) {
    this.hands.get(id)!.randomness = randomness;
  }
  async finishHand(_t: number, id: number, _seed: string, board: Card[], pot: number, players: PokerHandPlayer[]) {
    this.alive();
    if (this.failFinish) throw new Error('db down');
    const h = this.hands.get(id)!;
    if (h.status === 'finished') return;
    if (h.status !== 'playing') throw new Error('not playing');
    for (const p of players) {
      const s = this.rows.get(p.userId);
      if (!s || s.seat !== p.seat || s.stack !== p.startStack) throw new Error(`seat ${p.seat} mismatch`);
    }
    for (const p of players) this.rows.get(p.userId)!.stack = p.endStack;
    Object.assign(h, { status: 'finished', board, players, pot });
    this.answer('finish', null);
  }
  async cancelHand(id: number) {
    this.alive();
    const h = this.hands.get(id)!;
    if (h.status === 'finished') return false;
    h.status = 'cancelled';
    return true;
  }
  async sit(_t: number, seat: number, userId: string, amount: number) {
    this.alive();
    if (this.rows.has(userId) || [...this.rows.values()].some((s) => s.seat === seat)) throw new UserError('dup');
    if (this.wallet(userId) < amount) throw new UserError('Nemáš dost Martinů.');
    this.wallets.set(userId, this.wallet(userId) - amount);
    this.rows.set(userId, { seat, stack: amount });
    return this.answer('sit', this.wallet(userId));
  }
  async topUp(_t: number, _seat: number, userId: string, amount: number) {
    if (this.wallet(userId) < amount) throw new UserError('Nemáš dost Martinů.');
    this.wallets.set(userId, this.wallet(userId) - amount);
    this.rows.get(userId)!.stack += amount;
    return this.answer('topUp', this.wallet(userId));
  }
  async stand(_t: number, userId: string) {
    this.alive();
    const s = this.rows.get(userId);
    if (!s) throw new UserError('U stolu nesedíš.');
    this.rows.delete(userId);
    this.wallets.set(userId, this.wallet(userId) + s.stack);
    return this.answer('stand', { stack: s.stack, balance: this.wallet(userId) });
  }
}

const U = ['Alice', 'Bob', 'Cyril', 'Dana', 'Eva', 'Filip'].map((name): PublicUser => ({ id: name.toLowerCase(), name, avatar: null }));
const [A, B, C] = U as [PublicUser, PublicUser, PublicUser];

const CONFIG: PokerConfig = { name: 'Test', currency: 'martin', smallBlind: 50, bigBlind: 100, minBuyIn: 1000, maxBuyIn: 10_000, seats: 6, decisionMs: 20_000 };

function setup(opts: { deck?: number[]; drand?: (r: number) => Promise<string>; config?: Partial<PokerConfig> } = {}) {
  const store = new FakeStore();
  for (const u of U) store.wallets.set(u.id, START);
  let view: PokerView | null = null;
  const holes: [string, PokerHole][] = [];
  const balances: [string, number][] = [];
  const notices: string[] = [];
  let closed = false;
  const table = new PokerTable(
    1,
    { ...CONFIG, ...opts.config },
    store,
    opts.drand ?? (async () => 'ab'.repeat(32)),
    {
      table: (v) => (view = v),
      hole: (u, h) => holes.push([u, h]),
      balance: (u, _c, b) => balances.push([u, b]),
      notice: (m) => notices.push(m),
      lobby: () => {},
      closed: () => (closed = true),
    },
    [],
    opts.deck ? async () => opts.deck! : pokerDeck,
  );
  for (const u of U) table.join(u.id, `sock-${u.id}`);
  const v = () => view ?? table.view();
  async function until(pred: (v: PokerView) => boolean, maxMs = 300_000) {
    for (let t = 0; t <= maxMs; t += 25) {
      if (pred(v())) return v();
      await vi.advanceTimersByTimeAsync(25);
    }
    throw new Error(`table never got there; phase ${v().phase}, turn ${v().turn}`);
  }
  const seatOf = (u: PublicUser) => v().seats.find((s) => s.user?.id === u.id)!;
  /** Waits for the player's turn, then acts. */
  async function act(userId: string, type: 'fold' | 'check' | 'call' | 'raise' | 'allin', to?: number) {
    await until((x) => x.turn !== null && x.seats[x.turn]!.user?.id === userId);
    await table.act(userId, type, to);
  }
  return { store, table, v, until, holes, balances, notices, seatOf, act, isClosed: () => closed };
}

/** Deck where the first cards are the given ones (rest in order). */
function deckWith(first: string[]): number[] {
  const R: Record<string, number> = { A: 1, K: 13, Q: 12, J: 11, T: 10 };
  const S = { s: 0, h: 1, d: 2, c: 3 } as const;
  const idx = first.map((t) => S[t[1] as keyof typeof S] * 13 + ((R[t[0]!] ?? Number(t[0])) - 1));
  return [...idx, ...Array.from({ length: 52 }, (_, i) => i).filter((i) => !idx.includes(i))];
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('poker table', () => {
  it('sits players, plays a hand to showdown and pays the winner', async () => {
    // 2 players, button = seat 0 (first hand: first ready seat). Dealing order: seat 3 (left of button), seat 0.
    // Seat 3: As Ad, seat 0: Kc Kd; burn, flop 2h 7s 9c, burn, turn 3d, burn, river 4h.
    const deck = deckWith(['As', 'Kc', 'Ad', 'Kd', '5c', '2h', '7s', '9c', '6c', '3d', '8c', '4h']);
    const { store, table, v, until, holes, seatOf, act } = setup({ deck });
    await expect(table.sit(A, 0, 500)).rejects.toThrow('mimo povolený rozsah');
    await table.sit(A, 0, 5000);
    await expect(table.sit(A, 1, 5000)).rejects.toThrow('už sedíš');
    await expect(table.sit(B, 0, 5000)).rejects.toThrow('obsazené');
    await table.sit(B, 3, 5000);
    expect(store.wallet('alice')).toBe(START - 5000);

    const pre = await until((x) => x.phase === 'preflop' && x.turn !== null);
    // Heads-up: button (seat 0) posts the small blind and acts first preflop.
    expect([pre.button, pre.sbSeat, pre.bbSeat, pre.turn]).toEqual([0, 0, 3, 0]);
    expect(seatOf(A).bet).toBe(50);
    expect(seatOf(B).bet).toBe(100);
    // Hole cards go only to their owners; the public view hides them.
    expect(holes.map(([u, h]) => [u, h.cards.map((c) => c.rank)])).toEqual([
      ['bob', [1, 1]],
      ['alice', [13, 13]],
    ]);
    expect(pre.seats.every((s) => s.cards === null)).toBe(true);
    expect(table.holeOf('alice')?.cards.map((c) => c.rank)).toEqual([13, 13]);
    expect(table.holeOf('cyril')).toBeNull();

    await expect(table.act('bob', 'call', undefined)).rejects.toThrow('nejsi na tahu');
    await act('alice', 'raise', 300);
    await act('bob', 'call');
    const flop = await until((x) => x.phase === 'flop' && x.turn !== null);
    expect(flop.board.map((c) => c.rank)).toEqual([2, 7, 9]);
    expect(flop.pots).toEqual([{ amount: 600, seats: [3, 0], winners: null }]);
    expect(flop.turn).toBe(3); // big blind acts first after the flop
    await act('bob', 'raise', 1000); // bet
    await act('alice', 'call');
    await until((x) => x.phase === 'turn' && x.turn !== null);
    await act('bob', 'check');
    await act('alice', 'check');
    await until((x) => x.phase === 'river' && x.turn !== null);
    await act('bob', 'check');
    await act('alice', 'check');

    const end = await until((x) => x.phase === 'showdown');
    expect(end.board.map((c) => c.rank)).toEqual([2, 7, 9, 3, 4]);
    expect(seatOf(B).won).toBe(2600);
    expect(seatOf(B).handName).toBe('Pár');
    expect(seatOf(A).cards?.map((c) => c.rank)).toEqual([13, 13]);
    expect(end.serverSeed).toBe('seed1');
    expect(store.rows.get('bob')!.stack).toBe(6300);
    expect(store.rows.get('alice')!.stack).toBe(3700);
    expect(store.total()).toBe(START * U.length);

    // The next hand starts by itself; the button moves.
    const next = await until((x) => x.phase === 'preflop' && x.handId === 2 && x.turn !== null);
    expect(next.button).toBe(3);
  });

  it('a timeout checks or folds and sits the player out', async () => {
    const { table, v, until, seatOf, store, act } = setup();
    await table.sit(A, 0, 5000);
    await table.sit(B, 1, 5000);
    await table.sit(C, 2, 5000);
    const pre = await until((x) => x.phase === 'preflop' && x.turn !== null);
    // 3 players, button 0: sb 1, bb 2, first to act 0.
    expect(pre.turn).toBe(0);
    expect(pre.deadline! - Date.now()).toBeGreaterThan(CONFIG.decisionMs - 200);
    await until((x) => x.turn === 1);
    expect(seatOf(A).folded).toBe(true);
    expect(seatOf(A).last?.move).toBe('timeout');
    expect(seatOf(A).sittingOut).toBe(true);
    await act('bob', 'call');
    await until((x) => x.turn === 2 && x.phase === 'preflop');
    await act('cyril', 'check');
    await until((x) => x.phase === 'flop' && x.turn === 1);
    await act('bob', 'check');
    // Cyril times out with nothing to call: checks.
    await until((x) => x.phase === 'turn' && x.turn !== null);
    expect(seatOf(C).last).toBeNull(); // reset on the new street
    expect(v().seats[2]!.folded).toBe(false);
    expect(seatOf(C).sittingOut).toBe(true);
    // Alice is not dealt in the next hand; she comes back.
    await act('bob', 'check');
    await until((x) => x.phase === 'river' && x.turn === 1);
    await act('bob', 'check');
    await until((x) => x.phase === 'showdown');
    await until((x) => x.phase === 'waiting');
    // Two players sit out → no new hand.
    await vi.advanceTimersByTimeAsync(10_000);
    expect(v().phase).toBe('waiting');
    await table.sitOut('alice', false);
    const h2 = await until((x) => x.phase === 'preflop' && x.turn !== null);
    expect(h2.seats.filter((s) => s.inHand).map((s) => s.index)).toEqual([0, 1]);
    expect(store.total()).toBe(START * U.length);
  });

  it('standing up during a hand folds on the turn and cashes out after the hand', async () => {
    const { table, until, seatOf, store, balances, act } = setup();
    await table.sit(A, 0, 5000);
    await table.sit(B, 1, 5000);
    await table.sit(C, 2, 5000);
    await until((x) => x.phase === 'preflop' && x.turn === 0);
    await table.stand('bob'); // sb, not on turn yet
    expect(seatOf(B).leaving).toBe(true);
    await act('alice', 'call');
    await until((x) => x.turn === 2);
    expect(seatOf(B).folded).toBe(true);
    await act('cyril', 'check');
    await until((x) => x.phase === 'flop' && x.turn !== null);
    await table.stand('cyril'); // on turn: folds right away
    const end = await until((x) => x.phase === 'showdown');
    expect(end.seats[0]!.won).toBe(250);
    await until((x) => x.phase === 'waiting');
    expect(store.rows.has('bob')).toBe(false);
    expect(store.rows.has('cyril')).toBe(false);
    expect(store.wallet('bob')).toBe(START - 50);
    expect(store.wallet('cyril')).toBe(START - 100);
    expect(balances).toContainEqual(['bob', START - 50]);
    expect(store.total()).toBe(START * U.length);
  });

  it('cancels the hand when drand is down: stacks stay as before', async () => {
    const { table, until, store, notices, v } = setup({ drand: () => new Promise((_, rej) => setTimeout(() => rej(new Error('drand down')), 2000)) });
    await table.sit(A, 0, 5000);
    await table.sit(B, 1, 5000);
    await until((x) => x.phase === 'shuffling');
    await until((x) => x.phase === 'waiting');
    expect(store.hands.get(1)!.status).toBe('cancelled');
    expect(notices[0]).toContain('nepovedlo');
    expect(v().seats[0]!.stack).toBe(5000);
    expect(v().seats[1]!.stack).toBe(5000);
  });

  it('a failed payout cancels the hand without moving chips', async () => {
    const { table, until, store, v, act } = setup();
    store.failFinish = true;
    await table.sit(A, 0, 5000);
    await table.sit(B, 1, 5000);
    await until((x) => x.phase === 'preflop' && x.turn === 0);
    await act('alice', 'fold');
    await until((x) => x.phase === 'waiting' && x.handId === null);
    expect(store.hands.get(1)!.status).toBe('cancelled');
    expect(v().seats.slice(0, 2).map((s) => s.stack)).toEqual([5000, 5000]);
    expect(store.total()).toBe(START * U.length);
  });

  it('tops up only between hands and up to the maximum buy-in', async () => {
    const { table, until, store } = setup();
    await table.sit(A, 0, 5000);
    await table.topUp('alice', 4000);
    await expect(table.topUp('alice', 2000)).rejects.toThrow('maximální buy-in');
    await table.sit(B, 1, 5000);
    await until((x) => x.phase === 'preflop');
    await expect(table.topUp('bob', 100)).rejects.toThrow('po skončení hry');
    expect(store.rows.get('alice')!.stack).toBe(9000);
  });

  it('away players are not dealt in and get stood up after 10 minutes', async () => {
    const { table, until, store, v } = setup();
    await table.sit(A, 0, 5000);
    await table.sit(B, 1, 5000);
    await table.sit(C, 2, 5000);
    table.part('cyril', 'sock-cyril');
    const h = await until((x) => x.phase === 'preflop');
    expect(h.seats[2]!.inHand).toBe(false);
    expect(h.seats[2]!.away).toBe(true);
    for (let t = 0; t < POKER_TIMING.standUpMs + 30_000; t += 5000) {
      await vi.advanceTimersByTimeAsync(5000);
      await table.sweep();
    }
    expect(store.rows.has('cyril')).toBe(false);
    expect(store.wallet('cyril')).toBe(START);
    expect(v().seats[2]!.user).toBeNull();
  });

  it('closing the room cashes everybody out after the hand', async () => {
    const { table, until, store, isClosed, act } = setup();
    await table.sit(A, 0, 5000);
    await table.sit(B, 1, 5000);
    await until((x) => x.phase === 'preflop' && x.turn !== null);
    await table.close();
    await expect(table.sit(C, 2, 5000)).rejects.toThrow('zavírá');
    expect(store.rows.size).toBe(2);
    await act('alice', 'fold');
    for (let i = 0; i < 40 && !isClosed(); i++) {
      await vi.advanceTimersByTimeAsync(500);
      await table.sweep();
    }
    expect(isClosed()).toBe(true);
    expect(store.rows.size).toBe(0);
    expect(store.total()).toBe(START * U.length);
  });

  it('random hands: chips add up and the dealt cards replay from the deck', async () => {
    let rnd = 42;
    const rand = () => (rnd = (rnd * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    const { table, v, until, store, holes } = setup({ config: { seats: 9, decisionMs: 10_000 } });
    const players = U.slice(0, 5);
    for (const [i, u] of players.entries()) await table.sit(u, i * 2 - (i > 3 ? 1 : 0), 1000 + Math.floor(rand() * 9000));
    for (let hands = 0, guard = 0; hands < 40; ) {
      if (guard++ > 100_000) throw new Error(`stuck: phase ${v().phase}`);
      const x = v();
      if (x.phase === 'showdown') {
        const id = x.handId!;
        await until((y) => y.handId !== id);
        hands++;
        // Refill busted players so the game goes on.
        for (const u of players) {
          const s = v().seats.find((y) => y.user?.id === u.id);
          if (s && s.stack === 0 && v().phase === 'waiting') await table.topUp(u.id, 2000).catch(() => {});
          if (s?.sittingOut) await table.sitOut(u.id, false);
        }
        continue;
      }
      if (x.turn !== null && x.options) {
        const u = x.seats[x.turn]!.user!;
        const o = x.options;
        const r = rand();
        if (r < 0.03) await vi.advanceTimersByTimeAsync(10_100); // timeout
        else if (r < 0.15) await table.act(u.id, 'fold', undefined);
        else if (r < 0.6) await table.act(u.id, o.canCheck ? 'check' : 'call', undefined);
        else if (r < 0.7) await table.act(u.id, 'allin', undefined);
        else if (o.canRaise) await table.act(u.id, 'raise', o.minTo + Math.floor(rand() * (o.maxTo - o.minTo + 1)));
        else await table.act(u.id, o.canCheck ? 'check' : 'call', undefined);
        expect(store.total()).toBe(START * U.length);
        continue;
      }
      await vi.advanceTimersByTimeAsync(25);
    }
    expect(store.total()).toBe(START * U.length);
    // Every finished hand replays from its deck (what the fairness page checks).
    let finished = 0;
    for (const [id, h] of store.hands) {
      if (h.status !== 'finished') continue;
      finished++;
      const deck = await pokerDeck(h.seed, h.randomness!, id);
      const dealt = pokerDeal(deck, h.players!.length);
      h.players!.forEach((p, i) => expect(p.cards, `hand ${id}`).toEqual(dealt.hole[i]));
      expect(h.board, `hand ${id}`).toEqual(dealt.board.slice(0, h.board!.length));
      expect(holes.filter(([, x]) => x.handId === id).length).toBe(h.players!.length);
      const sum = h.players!.reduce((s, p) => s + p.endStack - p.startStack, 0);
      expect(sum).toBe(0);
    }
    expect(finished).toBeGreaterThanOrEqual(40);
    expect(cardFromIndex(0)).toEqual({ rank: 1, suit: 's' });
  });

  it('a buy-in whose answer got lost seats the player all the same', async () => {
    const { store, table, v, balances, seatOf } = setup();
    store.lose.add('sit');
    expect(await table.sit(A, 0, 5000)).toEqual({ balance: START - 5000 });
    expect(seatOf(A)).toMatchObject({ index: 0, stack: 5000 });
    expect(balances.at(-1)).toEqual(['alice', START - 5000]);
    expect(store.waitedFor).toEqual(['alice']); // her write could still be on the way to the disk

    store.lose.add('topUp');
    expect(await table.topUp('alice', 1000)).toEqual({ balance: START - 6000 });
    expect(seatOf(A).stack).toBe(6000);
    expect(balances.at(-1)).toEqual(['alice', START - 6000]);

    // Standing up went through as well: the player is told so, and gets the chips once.
    store.lose.add('stand');
    await table.stand('alice');
    expect(v().seats[0]!.user).toBeNull();
    expect(balances.at(-1)).toEqual(['alice', START]);
    expect(store.total()).toBe(START * U.length);
    await expect(table.stand('alice')).rejects.toThrow('U stolu nesedíš');
  });

  it('a hand whose last answer got lost is finished, not cancelled', async () => {
    const { store, table, until, notices, act, v } = setup();
    await table.sit(A, 0, 5000);
    await table.sit(B, 1, 5000);
    await until((x) => x.phase === 'preflop' && x.turn === 0);
    store.lose.add('finish');
    await act('alice', 'fold');
    await until((x) => x.phase === 'showdown');
    expect(store.hands.get(1)!.status).toBe('finished');
    expect(v().seats.slice(0, 2).map((s) => s.stack)).toEqual([4950, 5050]);
    // The next hand starts from the same stacks as the database has, and finishes too.
    await until((x) => x.handId === 2 && x.turn === 1);
    await act('bob', 'fold');
    await until((x) => x.phase === 'showdown' && x.handId === 2);
    expect(store.hands.get(2)!.status).toBe('finished');
    expect(notices).toEqual([]);
  });

  it('no chips move while the database is away; afterwards the table agrees with it', async () => {
    const { store, table, until, notices, act, v } = setup();
    await table.sit(A, 0, 5000);
    await table.sit(B, 1, 5000);
    await until((x) => x.phase === 'preflop' && x.turn === 0);
    store.down = true;
    await act('alice', 'fold');
    await until((x) => x.phase === 'waiting');
    expect(notices).toEqual([expect.stringContaining('jakmile to půjde')]);
    await expect(table.sit(C, 2, 5000)).rejects.toThrow('db down');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(v().handId).toBeNull();
    expect(store.hands.size).toBe(1);

    store.down = false;
    await table.sweep();
    expect(store.hands.get(1)!.status).toBe('cancelled');
    expect(notices).toHaveLength(2);
    expect(notices[1]).toContain('žetony zůstaly');
    expect(v().seats.slice(0, 2).map((s) => s.stack)).toEqual([5000, 5000]);
    await until((x) => x.phase === 'preflop' && x.handId === 2);
    expect(store.total()).toBe(START * U.length);
  });

  it('cashes a leaving player out with the next sweep when the first try failed', async () => {
    const { store, table, until, act } = setup();
    await table.sit(A, 0, 5000);
    await table.sit(B, 1, 5000);
    await until((x) => x.phase === 'preflop' && x.turn === 0);
    await act('alice', 'fold');
    await table.stand('alice'); // still in the hand: leaves after it
    await until((x) => x.phase === 'showdown');
    // The result stays on the table for everyone, also when a sweep comes by.
    await table.sweep();
    expect(store.rows.has('alice')).toBe(true);
    store.down = true;
    await until((x) => x.phase === 'waiting');
    expect(store.rows.has('alice')).toBe(true);
    store.down = false;
    await table.sweep();
    expect(store.rows.has('alice')).toBe(false);
    expect(store.wallet('alice')).toBe(START - 50);
  });

  it('a closed room disappears even when a cash-out went through without an answer', async () => {
    const { store, table, isClosed } = setup();
    await table.sit(A, 0, 5000);
    store.lose.add('stand');
    await table.close();
    expect(isClosed()).toBe(true);
    expect(store.wallet('alice')).toBe(START);
  });

  it('a balance that could not be read is sent with the next sweep', async () => {
    const { store, table, balances } = setup();
    await table.sit(A, 0, 5000);
    store.lose.add('stand');
    store.balanceLost = 1;
    await table.stand('alice');
    expect(balances.at(-1)).not.toEqual(['alice', START]);
    await table.sweep();
    expect(balances.at(-1)).toEqual(['alice', START]);
    const n = balances.length;
    await table.sweep();
    expect(balances).toHaveLength(n);
  });

  it('an outage does not hold up the players of a running hand', async () => {
    const { store, table, until } = setup();
    await table.sit(A, 0, 5000);
    await table.sit(B, 1, 5000);
    await until((x) => x.phase === 'preflop' && x.turn === 0);
    store.down = true;
    await expect(table.sit(C, 2, 5000)).rejects.toThrow('db down');
    store.slowMs = 15_000;
    void table.sweep();
    let acted = false;
    void table.act('alice', 'call', undefined).then(() => (acted = true));
    await vi.advanceTimersByTimeAsync(10);
    expect(acted).toBe(true);
  });

  it('gives the full time for a decision even when the table was busy before it', async () => {
    const { store, table, until, act } = setup();
    await table.sit(A, 0, 5000);
    await table.sit(B, 1, 5000);
    await until((x) => x.phase === 'preflop' && x.turn === 0);
    await act('alice', 'call');
    await act('bob', 'check');
    // Somebody keeps trying to sit down while the database hangs, so the flop is dealt after one try and the turn waits for the next.
    store.down = true;
    await expect(table.sit(C, 2, 5000)).rejects.toThrow('db down');
    store.slowMs = 15_000;
    for (let i = 0; i < 3; i++) {
      void table.sit(C, 2, 5000).catch(() => {});
      await vi.advanceTimersByTimeAsync(10_000);
    }
    const x = await until((y) => y.phase === 'flop' && y.turn !== null);
    expect(x.deadline! - Date.now()).toBeGreaterThan(CONFIG.decisionMs - 100);
  });

  it('ignores an action that belongs to an earlier turn', async () => {
    const { table, until, act, seatOf } = setup();
    await table.sit(A, 0, 5000);
    await table.sit(B, 1, 5000);
    await until((x) => x.phase === 'preflop' && x.turn === 0);
    await act('alice', 'call');
    await act('bob', 'check');
    const flop = await until((x) => x.phase === 'flop' && x.turn === 1);
    // Bob clicks all-in, but the packet waits for his connection: the server checks for him and deals on.
    await until((x) => x.turn === 0);
    await act('alice', 'check');
    const turn = await until((x) => x.phase === 'turn' && x.turn === 1);
    await expect(table.act('bob', 'allin', undefined, flop.deadline)).rejects.toThrow('Teď nejsi na tahu');
    expect(seatOf(B).allIn).toBe(false);
    await table.act('bob', 'check', undefined, turn.deadline);
  });
});

describe('poker rooms', () => {
  it('finds rooms only by a number, whatever the browser sends', () => {
    const rooms = new PokerRooms((id, config, seated) => new PokerTable(id, config, new FakeStore(), async () => '', { table() {}, hole() {}, balance() {}, notice() {}, lobby() {}, closed() {} }, seated));
    rooms.add(1, CONFIG);
    expect(rooms.find(1)?.id).toBe(1);
    for (const id of [undefined, null, '1', 2, {}, { valueOf: 1, toString: 1 }]) {
      expect(rooms.find(id)).toBeUndefined();
      expect(() => rooms.get(id)).toThrow(UserError);
    }
  });
});
