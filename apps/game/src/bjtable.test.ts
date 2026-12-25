/**
 * Simulates the whole blackjack table with an in-memory "database" and fake timers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BJT_IDLE_ROUNDS, BJT_TIMING, bjtDealtCards, cardFromIndex, sameCards, type BjtHand, type BjtView, type Card, type PublicUser } from '@martinbet/shared';
import { BjTable, type BjtSettleBet, type BjtStore } from './bjtable';
import { UserError } from './errors';

const START = 1_000_000; // every player's starting balance (cents)

class FakeStore implements BjtStore {
  balances = new Map<string, number>();
  rounds = new Map<number, { status: 'betting' | 'playing' | 'finished' | 'cancelled'; drawn?: number; dealer?: Card[] }>();
  bets = new Map<number, { roundId: number; userId: string; seat: number; bet: number; total: number; insurance: number; payout: number | null; hands?: BjtHand[] }>();
  private ids = { round: 0, bet: 0 };
  failSettle = false;
  failAbandon = false;
  /** Statements that go through although the caller gets an error: the connection dropped before the answer. */
  lose = new Set<'bet' | 'extra' | 'settle' | 'abandon'>();
  settles = 0;

  private answer<T>(op: 'bet' | 'extra' | 'settle' | 'abandon', v: T): T {
    if (this.lose.delete(op)) throw new Error('CONNECTION_CLOSED');
    return v;
  }
  private give(u: string, amount: number, balances: Map<string, number>) {
    this.balances.set(u, this.balance(u) + amount);
    balances.set(u, this.balance(u));
  }
  private balancesOf(roundId: number) {
    return new Map([...this.bets.values()].filter((b) => b.roundId === roundId).map((b) => [b.userId, this.balance(b.userId)]));
  }

  balance(u: string) {
    return this.balances.get(u) ?? START;
  }
  private take(u: string, amount: number, msg: string) {
    if (this.balance(u) < amount) throw new UserError(msg);
    this.balances.set(u, this.balance(u) - amount);
    return this.balance(u);
  }
  async createRound() {
    const id = ++this.ids.round;
    this.rounds.set(id, { status: 'betting' });
    return { id, seed: `seed${id}`, seedHash: `hash${id}` };
  }
  async bet(roundId: number, userId: string, seat: number, amount: number) {
    if ([...this.bets.values()].some((b) => b.roundId === roundId && b.seat === seat)) throw new UserError('Na tomhle místě už sázka je.');
    const balance = this.take(userId, amount, 'Nemáš dost Martinů.');
    const betId = ++this.ids.bet;
    this.bets.set(betId, { roundId, userId, seat, bet: amount, total: amount, insurance: 0, payout: null });
    return this.answer('bet', { betId, balance });
  }
  async extra(_roundId: number, betId: number, userId: string, amount: number, insurance: boolean) {
    const balance = this.take(userId, amount, 'Na tohle nemáš dost Martinů.');
    const b = this.bets.get(betId)!;
    b.total += amount;
    if (insurance) b.insurance += amount;
    return this.answer('extra', balance);
  }
  async lock() {}
  async start(roundId: number) {
    this.rounds.get(roundId)!.status = 'playing';
  }
  /** The same rules as in bjtable-db.ts. */
  async settle(roundId: number, _seed: string, drawn: number, dealer: Card[], bets: BjtSettleBet[]) {
    this.settles++;
    if (this.failSettle) throw new Error('db down');
    const rd = this.rounds.get(roundId)!;
    if (rd.status === 'finished') return this.balancesOf(roundId);
    if (rd.status !== 'playing') throw new Error('not playing');
    const balances = new Map<string, number>();
    for (const [id, b] of this.bets) {
      if (b.roundId !== roundId || b.payout !== null) continue;
      const s = bets.find((x) => x.betId === id);
      if (!s) {
        b.payout = b.total;
        this.give(b.userId, b.total, balances);
        continue;
      }
      if (b.total > s.stake) this.give(b.userId, b.total - s.stake, balances);
      Object.assign(b, { payout: s.payout, hands: structuredClone(s.hands), total: Math.min(b.total, s.stake), insurance: Math.min(b.insurance, s.insurance) });
      if (s.payout > 0) this.give(b.userId, s.payout, balances);
    }
    Object.assign(rd, { status: 'finished', drawn, dealer });
    return this.answer('settle', balances);
  }
  async abandon(roundId: number) {
    if (this.failAbandon) throw new Error('db down');
    const rd = this.rounds.get(roundId)!;
    const balances = new Map<string, number>();
    if (rd.status === 'finished' || rd.status === 'cancelled') return { refunded: rd.status === 'cancelled', balances: this.balancesOf(roundId) };
    for (const b of this.bets.values()) {
      if (b.roundId !== roundId || b.payout !== null) continue;
      b.payout = b.total;
      this.give(b.userId, b.total, balances);
    }
    rd.status = 'cancelled';
    return this.answer('abandon', { refunded: true, balances });
  }
  async openRounds() {
    return [...this.rounds].filter(([, r]) => r.status === 'betting' || r.status === 'playing').map(([id]) => id);
  }
  /** Money is never created or lost: balances + house result = starting balances. */
  house() {
    let h = 0;
    for (const b of this.bets.values()) h += b.total - (b.payout ?? 0);
    return h;
  }
}

const A: PublicUser = { id: 'a', name: 'Alice', avatar: null };
const B: PublicUser = { id: 'b', name: 'Bob', avatar: null };
const C: PublicUser = { id: 'c', name: 'Cyril', avatar: null };

/** Card index of a rank (spades). */
const deckOf = (ranks: number[]) => [...ranks.map((r) => r - 1), ...Array(200).fill(1)];

/** Checks run after every test: each finished round must replay from its deck (what the fairness page checks). */
const replayChecks: (() => void)[] = [];

function setup(ranks: number[] = [], drand: (r: number) => Promise<string> = async () => 'ab'.repeat(32)) {
  const store = new FakeStore();
  let view: BjtView | null = null;
  const balances: [string, number][] = [];
  const notices: string[] = [];
  const table = new BjTable(
    store,
    drand,
    { table: (v) => (view = v), balance: (u, b) => balances.push([u, b]), notice: (m) => notices.push(m) },
    async () => deckOf(ranks),
  );
  for (const u of [A, B, C]) table.join(u.id, `sock-${u.id}`);
  const v = () => view ?? table.view();
  /** Advances time until the table matches. */
  async function until(pred: (v: BjtView) => boolean, maxMs = 120_000) {
    for (let t = 0; t <= maxMs; t += 25) {
      if (pred(v())) return v();
      await vi.advanceTimersByTimeAsync(25);
    }
    throw new Error(`table never got there; phase ${v().phase}, turn ${JSON.stringify(v().turn)}`);
  }
  const total = () => [...[A, B, C].map((u) => store.balance(u.id))].reduce((a, b) => a + b, 0) + store.house();
  replayChecks.push(() => {
    const deck = deckOf(ranks).map(cardFromIndex);
    for (const [id, rd] of store.rounds) {
      if (rd.status !== 'finished') continue;
      const seats = [...store.bets.values()].filter((b) => b.roundId === id && b.hands).sort((a, b) => a.seat - b.seat);
      const dealt = bjtDealtCards(seats.map((b) => ({ hands: b.hands ?? [] })), rd.dealer!);
      expect(dealt, `round ${id}`).not.toBeNull();
      expect(dealt!.length, `round ${id}: cards drawn`).toBe(rd.drawn);
      expect(sameCards(dealt!, deck.slice(0, rd.drawn)), `round ${id}: dealing order`).toBe(true);
    }
  });
  return { store, table, v, until, balances, notices, total };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  for (const check of replayChecks.splice(0)) check();
});

describe('blackjack table', () => {
  it('plays a full round: 10 s bets, deal order, timeout stands, double, payouts', async () => {
    // seat0 10, seat1 9, seat2 5, dealer 10 | seat0 7, seat1 9, seat2 6, dealer hole 7 | seat2 doubles: 10
    const { store, table, v, until, total } = setup([10, 9, 5, 10, 7, 9, 6, 7, 10]);
    await table.sit(A, 0);
    await table.sit(A, 1);
    await expect(table.sit(A, 2)).rejects.toThrow('nejvýš na dvou');
    await table.sit(B, 2);
    await expect(table.sit(C, 2)).rejects.toThrow('obsazené');

    expect(v().phase).toBe('idle');
    await table.bet(A, 0, 1000);
    expect(v().phase).toBe('betting');
    expect(v().deadline).toBe(Date.now() + BJT_TIMING.bettingMs);
    await expect(table.bet(B, 0, 1000)).rejects.toThrow('nesedíš');
    await expect(table.bet(A, 0, 1000)).rejects.toThrow('už máš sázku');

    await vi.advanceTimersByTimeAsync(6000);
    await table.bet(A, 1, 1000);
    await table.bet(B, 2, 1000);
    expect(v().seats.map((s) => s.bet)).toEqual([1000, 1000, 1000]);
    // Nothing happens before the 10 s are up.
    await vi.advanceTimersByTimeAsync(3900);
    expect(v().phase).toBe('betting');
    await vi.advanceTimersByTimeAsync(200);
    expect(v().phase).not.toBe('betting');
    await expect(table.bet(A, 0, 1000)).rejects.toThrow('Kolo už běží');

    // Someone sitting down now waits for the next round.
    await table.unseat('b', 2);
    expect(v().seats[2]!.leaving).toBe(true);
    await table.sit(B, 2); // changed their mind
    expect(v().seats[2]!.leaving).toBe(false);

    const t0 = await until((x) => x.phase === 'playing' && x.turn?.seat === 0);
    expect(t0.seats.map((s) => s.hands[0]!.cards.map((c) => c.rank))).toEqual([[10, 7], [9, 9], [5, 6]]);
    expect(t0.dealer).toEqual([{ rank: 10, suit: 's' }, null]);
    await expect(table.action('b', 0, 'stand')).rejects.toThrow('nejsi na tahu');
    await table.action('a', 0, 'stand');

    // Seat 1: nobody answers → stands after 10 s.
    const t1 = await until((x) => x.turn?.seat === 1);
    expect(t1.timerMs).toBe(BJT_TIMING.decisionMs);
    await until((x) => x.turn?.seat === 2);
    expect(Date.now()).toBeGreaterThanOrEqual(t1.deadline!);
    expect(v().seats[1]!.last?.move).toBe('timeout');
    expect(t1.seats[1]!.hands[0]!.done).toBe(false);

    await table.action('b', 2, 'double');
    const end = await until((x) => x.phase === 'settled');
    expect(end.dealer.map((c) => c!.rank)).toEqual([10, 7]);
    expect(end.seats.map((s) => s.hands.map((h) => h.result))).toEqual([['push'], ['win'], ['win']]);
    expect(end.seats.map((s) => s.payout)).toEqual([1000, 2000, 4000]);
    expect(store.balance('a')).toBe(START - 2000 + 3000);
    expect(store.balance('b')).toBe(START - 2000 + 4000);
    expect(end.serverSeed).toBe('seed1');
    expect(total()).toBe(3 * START);

    await until((x) => x.phase === 'idle');
    expect(v().lastRoundId).toBe(1);
    expect(v().seats.map((s) => s.user?.id ?? null)).toEqual(['a', 'a', 'b']);
  });

  it('insurance pays 2:1 when the dealer has blackjack; naturals push', async () => {
    // seat0 10, seat1 A, dealer A | seat0 9, seat1 K, dealer hole K
    const { store, table, v, until, total } = setup([10, 1, 1, 9, 13, 13]);
    await table.sit(A, 0);
    await table.sit(B, 1);
    await table.bet(A, 0, 1000);
    await table.bet(B, 1, 2000);
    await until((x) => x.phase === 'insurance');
    expect(v().seats.map((s) => s.insurance)).toEqual(['offered', 'offered', 'none']);
    await expect(table.action('a', 0, 'hit')).rejects.toThrow();
    await table.insurance('a', 0, true);
    await expect(table.insurance('a', 0, true)).rejects.toThrow('Pojištění teď nejde');
    expect(store.balance('a')).toBe(START - 1500);
    // Bob does not answer; insurance times out as declined.
    const end = await until((x) => x.phase === 'settled');
    expect(end.seats[1]!.insurance).toBe('declined');
    expect(end.dealer.map((c) => c!.rank)).toEqual([1, 13]);
    expect(end.seats[0]!.hands[0]!.result).toBe('lose');
    expect(end.seats[0]!.insurancePayout).toBe(1500);
    expect(end.seats[1]!.hands[0]!.result).toBe('push');
    expect(store.balance('a')).toBe(START); // lost 1000 on the hand, won it back on insurance
    expect(store.balance('b')).toBe(START);
    expect(total()).toBe(3 * START);
  });

  it('insurance is lost when the dealer has no blackjack; the round goes on', async () => {
    // seat0 10, dealer A | seat0 8, hole 6 (17) → seat0 stands on 18, dealer 17
    const { store, table, until, total } = setup([10, 1, 8, 6]);
    await table.sit(A, 0);
    await table.bet(A, 0, 1000);
    await until((x) => x.phase === 'insurance');
    await table.insurance('a', 0, true);
    await until((x) => x.phase === 'playing' && x.turn?.seat === 0);
    await table.action('a', 0, 'stand');
    const end = await until((x) => x.phase === 'settled');
    expect(end.seats[0]!.hands[0]!.result).toBe('win');
    expect(end.seats[0]!.payout).toBe(2000);
    expect(store.balance('a')).toBe(START + 1000 - 500);
    expect(total()).toBe(3 * START);
  });

  it('splits: two hands, second card dealt when the hand comes up, extra stake taken', async () => {
    // seat0 8, dealer 6 | seat0 8, hole 10 | split: hand0 gets 3, then double → 10; hand1 gets 9 → stand; dealer 16 draws 10 → bust
    const { store, table, v, until, total } = setup([8, 6, 8, 10, 3, 10, 9, 10]);
    await table.sit(A, 0);
    await table.bet(A, 0, 1000);
    await until((x) => x.turn?.seat === 0 && x.deadline !== null);
    await table.action('a', 0, 'split');
    expect(store.balance('a')).toBe(START - 2000);
    await expect(table.action('a', 0, 'stand')).rejects.toThrow('Chvilku');
    await until((x) => x.seats[0]!.hands[0]!.cards.length === 2 && x.deadline !== null);
    expect(v().seats[0]!.hands[1]!.cards.length).toBe(1);
    await expect(table.action('a', 0, 'split')).rejects.toThrow('Tohle teď nejde');
    await table.action('a', 0, 'double');
    await until((x) => x.turn?.hand === 1 && x.deadline !== null);
    expect(v().seats[0]!.hands[1]!.cards.map((c) => c.rank)).toEqual([8, 9]);
    await table.action('a', 0, 'stand');
    const end = await until((x) => x.phase === 'settled');
    expect(end.dealer.map((c) => c!.rank)).toEqual([6, 10, 10]);
    expect(end.seats[0]!.hands.map((h) => [h.result, h.payout])).toEqual([['win', 4000], ['win', 2000]]);
    expect(store.balance('a')).toBe(START - 3000 + 6000);
    expect(total()).toBe(3 * START);
  });

  it('split aces get one card each; 21 after a split is not a blackjack', async () => {
    const { table, until } = setup([1, 9, 1, 8, 10, 5]);
    await table.sit(A, 0);
    await table.bet(A, 0, 1000);
    await until((x) => x.turn?.seat === 0 && x.deadline !== null);
    await table.action('a', 0, 'split');
    const end = await until((x) => x.phase === 'settled');
    expect(end.seats[0]!.hands.map((h) => h.cards.map((c) => c.rank))).toEqual([[1, 10], [1, 5]]);
    expect(end.seats[0]!.hands.map((h) => h.result)).toEqual(['win', 'lose']); // 21 (not blackjack) vs 17, 16 vs 17
  });

  it('refunds everything when the drand beacon never comes', async () => {
    const { store, table, until, notices, total } = setup([], async () => {
      throw new Error('drand down');
    });
    await table.sit(A, 0);
    await table.sit(B, 1);
    await table.bet(A, 0, 1000);
    await table.bet(B, 1, 5000);
    await until((x) => x.phase === 'idle' && x.seats[0]!.bet === 0);
    expect(store.balance('a')).toBe(START);
    expect(store.balance('b')).toBe(START);
    expect(store.rounds.get(1)!.status).toBe('cancelled');
    expect(notices.length).toBe(1);
    expect(total()).toBe(3 * START);
  });

  it('refunds doubles and insurance too when paying out fails', async () => {
    const { store, table, until, total } = setup([10, 1, 5, 6, 9]);
    await table.sit(A, 0);
    await table.bet(A, 0, 1000);
    await until((x) => x.phase === 'insurance');
    await table.insurance('a', 0, true);
    await until((x) => x.turn?.seat === 0 && x.deadline !== null);
    store.failSettle = true;
    await table.action('a', 0, 'double');
    expect(store.balance('a')).toBe(START - 2500);
    await until((x) => x.phase === 'idle');
    expect(store.balance('a')).toBe(START);
    expect(total()).toBe(3 * START);
  });

  it('cancels an empty round when the first bet bounces', async () => {
    const { store, table, v } = setup();
    store.balances.set('a', 50);
    await table.sit(A, 0);
    await expect(table.bet(A, 0, 1000)).rejects.toThrow('Nemáš dost');
    expect(v().phase).toBe('idle');
    expect(store.rounds.get(1)!.status).toBe('cancelled');
  });

  it('stands up idle players, players who left and players who went away', async () => {
    const { table, v, until } = setup();
    await table.sit(A, 0);
    await table.sit(B, 1);
    await table.sit(C, 2);
    // C leaves mid-round with a bet → seat freed after the round.
    for (let round = 0; round < BJT_IDLE_ROUNDS; round++) {
      await table.bet(A, 0, 100);
      if (round === 0) {
        await table.bet(C, 2, 100);
        await table.unseat('c', 2);
        expect(v().seats[2]!.user?.id).toBe('c');
      }
      await until((x) => x.phase !== 'betting');
      // Nobody decides anything: every hand stands when its timer runs out.
      await until((x) => x.phase === 'idle', 600_000);
      if (round === 0) expect(v().seats[2]!.user).toBeNull();
    }
    expect(v().seats[1]!.user).toBeNull(); // Bob never bet in 3 rounds
    expect(v().seats[0]!.user?.id).toBe('a');

    // Alice disconnects: seat is kept for 20 s.
    table.part('a', 'sock-a');
    await vi.advanceTimersByTimeAsync(100);
    expect(v().seats[0]!.away).toBe(true);
    await vi.advanceTimersByTimeAsync(BJT_TIMING.awayMs - 1000);
    expect(v().seats[0]!.user?.id).toBe('a');
    table.join('a', 'sock-a2');
    await vi.advanceTimersByTimeAsync(5000);
    expect(v().seats[0]!.user?.id).toBe('a');
    expect(v().seats[0]!.away).toBe(false);
    table.part('a', 'sock-a2');
    await vi.advanceTimersByTimeAsync(BJT_TIMING.awayMs + 100);
    expect(v().seats[0]!.user).toBeNull();
  });

  it('refunds interrupted rounds on start', async () => {
    const { store, table } = setup();
    await store.createRound();
    await store.bet(1, 'a', 0, 700);
    await table.recover();
    expect(store.balance('a')).toBe(START);
    expect(store.rounds.get(1)!.status).toBe('cancelled');
  });

  it('keeps trying to refund a round while the database is away, and tells the players', async () => {
    const { store, table, until, notices, balances, total } = setup([10, 7, 9, 10]);
    await table.sit(A, 0);
    await table.bet(A, 0, 5000);
    await until((x) => x.turn?.seat === 0 && x.deadline !== null);
    store.failSettle = store.failAbandon = true;
    await table.action('a', 0, 'stand');
    await until((x) => x.phase === 'idle');
    expect(store.balance('a')).toBe(START - 5000);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toContain('vrátíme');

    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(notices).toHaveLength(1); // said once, not with every attempt
    store.failSettle = store.failAbandon = false;
    await vi.advanceTimersByTimeAsync(61_000);
    expect(store.balance('a')).toBe(START);
    expect(balances.at(-1)).toEqual(['a', START]);
    expect(notices).toHaveLength(2);
    expect(notices[1]).toContain('vráceny');
    expect(total()).toBe(3 * START);
  });

  it('returns a bet whose answer got lost when the round is paid out', async () => {
    const { store, table, v, until, balances, total } = setup([10, 6, 10, 10, 10]);
    await table.sit(A, 0);
    await table.sit(B, 1);
    await table.bet(A, 0, 1000);
    store.lose.add('bet');
    await expect(table.bet(B, 1, 5000)).rejects.toThrow('CONNECTION_CLOSED');
    expect(v().seats[1]!.bet).toBe(0);
    expect(store.balance('b')).toBe(START - 5000);
    await until((x) => x.turn?.seat === 0 && x.deadline !== null);
    await table.action('a', 0, 'stand');
    await until((x) => x.phase === 'settled');
    expect(store.balance('b')).toBe(START);
    expect(balances).toContainEqual(['b', START]);
    expect(total()).toBe(3 * START);
  });

  it('a first bet whose answer got lost is returned right away', async () => {
    const { store, table, v, balances } = setup();
    await table.sit(A, 0);
    store.lose.add('bet');
    await expect(table.bet(A, 0, 1000)).rejects.toThrow('CONNECTION_CLOSED');
    expect(v().phase).toBe('idle');
    expect(store.balance('a')).toBe(START);
    expect(balances).toEqual([['a', START]]);
  });

  it('a double whose answer got lost is charged once, however often the player tries', async () => {
    // seat0 5, dealer 6 | seat0 6, hole 10 | double: 10 → 21, dealer 16 draws 10 → bust
    const { store, table, until, total } = setup([5, 6, 6, 10, 10, 10]);
    await table.sit(A, 0);
    await table.bet(A, 0, 1000);
    await until((x) => x.turn?.seat === 0 && x.deadline !== null);
    store.lose.add('extra');
    await expect(table.action('a', 0, 'double')).rejects.toThrow('CONNECTION_CLOSED');
    await table.action('a', 0, 'double');
    expect(store.balance('a')).toBe(START - 3000);
    await until((x) => x.phase === 'settled');
    expect(store.balance('a')).toBe(START + 2000);
    expect(store.bets.get(1)!.total).toBe(2000);
    expect(total()).toBe(3 * START);
  });

  it('a payout whose answer got lost still ends the round normally', async () => {
    const { store, table, until, notices, balances } = setup([10, 6, 10, 10, 10]);
    await table.sit(A, 0);
    await table.bet(A, 0, 1000);
    await until((x) => x.turn?.seat === 0 && x.deadline !== null);
    store.lose.add('settle');
    await table.action('a', 0, 'stand');
    const end = await until((x) => x.phase === 'settled');
    expect(store.settles).toBe(2);
    expect(end.seats[0]!.payout).toBe(2000);
    expect(end.serverSeed).toBe('seed1');
    expect(store.balance('a')).toBe(START + 1000); // paid once
    expect(balances).toEqual([['a', START + 1000]]);
    expect(notices).toEqual([]);
  });

  it('ignores a decision that belongs to an earlier turn', async () => {
    // seat0 8, dealer 6 | seat0 8, hole 10 | split: hand0 gets 10, hand1 gets 9; dealer draws 10 → bust
    const { table, until } = setup([8, 6, 8, 10, 10, 9, 10]);
    await table.sit(A, 0);
    await table.bet(A, 0, 1000);
    await until((x) => x.turn?.seat === 0 && x.deadline !== null);
    await table.action('a', 0, 'split');
    const first = await until((x) => x.turn?.hand === 0 && x.deadline !== null);
    const second = await until((x) => x.turn?.hand === 1 && x.deadline !== null);
    await expect(table.action('a', 0, 'hit', first.deadline)).rejects.toThrow('Teď nejsi na tahu');
    expect(second.seats[0]!.hands[1]!.cards).toHaveLength(2);
    await table.action('a', 0, 'stand', second.deadline);
    await until((x) => x.phase === 'settled');
  });

  it('takes one decision per turn, even when two arrive together', async () => {
    const { table, v, until } = setup([2, 6, 2, 10, 2, 2, 2]);
    await table.sit(A, 0);
    await table.bet(A, 0, 1000);
    const turn = await until((x) => x.turn?.seat === 0 && x.deadline !== null);
    const two = [table.action('a', 0, 'hit', turn.deadline), table.action('a', 0, 'hit', turn.deadline)];
    expect((await Promise.allSettled(two)).map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
    expect(v().seats[0]!.hands[0]!.cards).toHaveLength(3);
  });

  it('shows a player who came back as present in the very first snapshot', async () => {
    const { table } = setup();
    await table.sit(A, 0);
    table.part('a', 'sock-a');
    await vi.advanceTimersByTimeAsync(100);
    expect(table.view().seats[0]!.away).toBe(true);
    table.join('a', 'sock-a2');
    expect(table.view().seats[0]!.away).toBe(false); // the answer to bjt:join is taken right here
  });

  it('frees seats taken without ever opening the table', async () => {
    const { table, v } = setup();
    const D: PublicUser = { id: 'd', name: 'Dana', avatar: null };
    await table.sit(D, 0);
    await table.sit(D, 1);
    expect(v().seats[0]!.away).toBe(true);
    await vi.advanceTimersByTimeAsync(BJT_TIMING.awayMs + 100);
    expect(v().seats.map((s) => s.user)).toEqual([null, null, null]);
  });
});
