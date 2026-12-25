/**
 * Blackjack table: one shared table with 3 seats, played in rounds (rules in shared/bjtable.ts).
 *
 *   idle ─first bet─► betting (10 s) ─► locked (drand) ─► dealing ─► [insurance 10 s] ─► playing ─► dealer ─► settled ─► idle
 *
 * The round lives in memory and every change is broadcast as the whole table view (it is small), so
 * everyone at the table – players and spectators – sees the same bets, cards, moves and timers.
 * The server deals card by card with pauses, so the dealing is in sync for everybody.
 *
 * Every mutation goes through `run` (a queue), so player commands that wait for the database never
 * interleave with the round loop. Money: a bet or an extra stake (double, split, insurance) is one
 * statement; the round is paid out in one transaction. A round that cannot be finished (drand down,
 * database error, restart) is refunded in full; while the database is away, the refund keeps trying.
 * A stake that was debited although the answer got lost never reaches the table: settling returns it.
 *
 * The engine itself never touches the database (see `BjtStore`), so it can be simulated in tests.
 */
import {
  BJT_IDLE_ROUNDS,
  BJT_MAX_SEATS,
  BJT_SEATS,
  BJT_TIMING,
  MAX_BET,
  MIN_BET,
  bjtActions,
  bjtCardSequence,
  bjtInsuranceCost,
  bjtSettleHand,
  bjtTotal,
  cardFromIndex,
  drandRoundAt,
  isBlackjack,
  isNatural,
  type BjtAction,
  type BjtHand,
  type BjtMove,
  type BjtPhase,
  type BjtSeat,
  type BjtState,
  type BjtView,
  type Card,
  type PublicUser,
} from '@martinbet/shared';
import { UserError } from './errors';
import { retry, sleep } from './retry';

export interface BjtSettleBet {
  betId: number;
  userId: string;
  /** Everything the table knows was staked: the bets of all hands and insurance. */
  stake: number;
  insurance: number;
  payout: number;
  hands: BjtHand[];
}

/** Everything the table needs from the database. */
export interface BjtStore {
  /** Takes the next seed of the blackjack chain and opens a round. */
  createRound(): Promise<{ id: number; seed: string; seedHash: string }>;
  /** Debits the bet; throws a UserError when the balance is too low. */
  bet(roundId: number, userId: string, seat: number, amount: number): Promise<{ betId: number; balance: number }>;
  /** Debits an extra stake (double, split, insurance); returns the new balance. */
  extra(roundId: number, betId: number, userId: string, amount: number, insurance: boolean): Promise<number>;
  lock(roundId: number, drandRound: number): Promise<void>;
  start(roundId: number, drandRandomness: string): Promise<void>;
  /**
   * Pays the round out in one transaction and returns stakes the table does not know about; returns new
   * balances. Safe to repeat: a round that is already paid out only returns the balances.
   */
  settle(roundId: number, serverSeed: string, drawn: number, dealer: Card[], bets: BjtSettleBet[]): Promise<Map<string, number>>;
  /** Refunds everything still open in the round (idempotent). `refunded` is false when it was paid out before. */
  abandon(roundId: number): Promise<{ refunded: boolean; balances: Map<string, number> }>;
  openRounds(): Promise<number[]>;
}

export interface BjtEvents {
  table(view: BjtView): void;
  balance(userId: string, balance: number): void;
  notice(msg: string): void;
}

interface Seat {
  index: number;
  user: PublicUser | null;
  /** Played rounds in a row without a bet. */
  idle: number;
  leaving: boolean;
  /** When the player sat down (idle rounds count only after that). */
  since: number;
  last: { move: BjtMove; at: number } | null;
}

/** A seat that bet in the current round. */
interface Play {
  betId: number;
  user: PublicUser;
  bet: number;
  hands: BjtHand[];
  insurance: BjtSeat['insurance'];
  insuranceBet: number;
  insurancePayout: number;
  payout: number | null;
}

interface Round {
  id: number;
  seed: string;
  seedHash: string;
  phase: BjtPhase;
  deadline: number | null;
  timerMs: number | null;
  drandRound: number | null;
  /** When betting closed. */
  closedAt: number;
  deck: number[];
  cursor: number;
  dealer: Card[];
  holeShown: boolean;
  plays: Map<number, Play>;
  turn: { seat: number; hand: number } | null;
  /** Counts player decisions, so the loop knows one arrived. */
  moves: number;
  serverSeed: string | null;
}

/** Far more cards than a round can use (6 hands of at most 21 cards + the dealer). */
const DECK = 200;
const ACTIONS: BjtAction[] = ['hit', 'stand', 'double', 'split'];
const DRAND_MARGIN_MS = 1000;
/** Pause before a failed refund is tried again; doubles up to the maximum. */
const REFUND_RETRY_MS = 2_000;
const REFUND_RETRY_MAX_MS = 60_000;

export class BjTable {
  private seats: Seat[] = Array.from({ length: BJT_SEATS }, (_, index) => ({ index, user: null, idle: 0, leaving: false, since: 0, last: null }));
  private round: Round | null = null;
  private lastRoundId: number | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private kicker: (() => void) | null = null;
  /** userId → sockets that have the table open */
  private presence = new Map<string, Set<string>>();
  private awayTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    private store: BjtStore,
    private drand: (round: number) => Promise<string>,
    private events: BjtEvents,
    /** Card source (replaced in tests to deal chosen cards). */
    private cards: typeof bjtCardSequence = bjtCardSequence,
  ) {}

  /** After a restart: refund rounds that were interrupted. */
  async recover() {
    for (const id of await this.store.openRounds()) {
      console.log(`[bjt] refunding interrupted round ${id}`);
      await this.refund(id, false);
    }
  }

  // --- view ------------------------------------------------------------------------

  view(): BjtView {
    const r = this.round;
    return {
      roundId: r?.id ?? null,
      phase: r?.phase ?? 'idle',
      seedHash: r?.seedHash ?? null,
      drandRound: r?.drandRound ?? null,
      deadline: r?.deadline ?? null,
      timerMs: r?.timerMs ?? null,
      dealer: r ? r.dealer.map((c, i) => (i === 1 && !r.holeShown ? null : { ...c })) : [],
      seats: this.seats.map((s) => {
        const p = r?.plays.get(s.index);
        return {
          index: s.index,
          user: s.user,
          bet: p?.bet ?? 0,
          hands: p ? structuredClone(p.hands) : [],
          insurance: p?.insurance ?? 'none',
          insuranceBet: p?.insuranceBet ?? 0,
          insurancePayout: p?.insurancePayout ?? 0,
          payout: p?.payout ?? null,
          leaving: s.leaving,
          away: !!s.user && !this.presence.has(s.user.id),
          last: s.last,
        };
      }),
      turn: r?.turn ? { ...r.turn } : null,
      serverSeed: r?.serverSeed ?? null,
      lastRoundId: this.lastRoundId,
    };
  }

  state(): BjtState {
    return { table: this.view(), serverTime: Date.now() };
  }

  private emit() {
    this.events.table(this.view());
  }

  /** Runs `fn` after every earlier mutation has finished. */
  private run<T>(fn: () => T | Promise<T>): Promise<T> {
    const p = this.queue.then(fn);
    this.queue = p.catch(() => {});
    return p;
  }

  /** A mutation of the round followed by a broadcast. */
  private step(fn: () => void) {
    return this.run(() => {
      fn();
      this.emit();
    });
  }

  private seatAt(index: unknown): Seat {
    const s = Number.isInteger(index) ? this.seats[index as number] : undefined;
    if (!s) throw new UserError('Takové místo u stolu není.');
    return s;
  }

  private free(s: Seat) {
    Object.assign(s, { user: null, idle: 0, leaving: false, since: 0, last: null });
  }

  /** Frees the seat now, or after the round when it has a bet in it. */
  private leave(s: Seat) {
    const r = this.round;
    if (r && r.plays.has(s.index)) s.leaving = true;
    else this.free(s);
  }

  // --- presence --------------------------------------------------------------------

  /** A socket opened the table. */
  join(userId: string, socketId: string) {
    const set = this.presence.get(userId);
    clearTimeout(this.awayTimers.get(userId));
    this.awayTimers.delete(userId);
    if (set) {
      set.add(socketId);
      return;
    }
    this.presence.set(userId, new Set([socketId]));
    void this.run(() => {
      if (this.seats.some((s) => s.user?.id === userId)) this.emit();
    });
  }

  /** A socket closed the table (or disconnected). */
  part(userId: string, socketId: string) {
    const set = this.presence.get(userId);
    if (!set?.delete(socketId) || set.size > 0) return;
    this.presence.delete(userId);
    void this.run(() => {
      if (!this.seats.some((s) => s.user?.id === userId)) return;
      this.emit();
      this.armAway(userId);
    });
  }

  /** Frees the seats of a player who does not have the table open, unless they come back in time. */
  private armAway(userId: string) {
    clearTimeout(this.awayTimers.get(userId));
    this.awayTimers.set(
      userId,
      setTimeout(() => {
        this.awayTimers.delete(userId);
        void this.run(() => {
          if (this.presence.has(userId)) return;
          for (const s of this.seats) if (s.user?.id === userId) this.leave(s);
          this.emit();
        });
      }, BJT_TIMING.awayMs),
    );
  }

  // --- seats -----------------------------------------------------------------------

  sit(user: PublicUser, seat: unknown): Promise<null> {
    return this.run(() => {
      const s = this.seatAt(seat);
      if (s.user) {
        if (s.user.id !== user.id) throw new UserError('Tohle místo je obsazené.');
        s.leaving = false; // changed their mind
      } else {
        if (this.seats.filter((x) => x.user?.id === user.id).length >= BJT_MAX_SEATS) {
          throw new UserError('Hrát můžeš nejvýš na dvou místech.');
        }
        Object.assign(s, { user, idle: 0, leaving: false, since: Date.now(), last: null });
      }
      // Sat down without having the table open (after a reconnect the sit can arrive before the join).
      if (!this.presence.has(user.id)) this.armAway(user.id);
      this.emit();
      return null;
    });
  }

  unseat(userId: string, seat: unknown): Promise<null> {
    return this.run(() => {
      const s = this.seatAt(seat);
      if (s.user?.id !== userId) throw new UserError('Na tomhle místě nesedíš.');
      this.leave(s);
      this.emit();
      return null;
    });
  }

  // --- bets and decisions ---------------------------------------------------------

  bet(user: PublicUser, seat: unknown, amount: number): Promise<{ balance: number }> {
    if (!Number.isSafeInteger(amount) || amount < MIN_BET) return Promise.reject(new UserError('Minimální sázka je 1 Martin.'));
    if (amount > MAX_BET) return Promise.reject(new UserError('Maximální sázka je 100 000 Martinů.'));
    return this.run(async () => {
      const s = this.seatAt(seat);
      if (s.user?.id !== user.id) throw new UserError('Na tomhle místě nesedíš.');
      if (s.leaving) throw new UserError('Od stolu odcházíš.');
      let r = this.round;
      if (r && (r.phase !== 'betting' || Date.now() >= (r.deadline ?? 0))) throw new UserError('Kolo už běží, vsadit můžeš v dalším.');
      if (r?.plays.has(s.index)) throw new UserError('Na tomhle místě už máš sázku.');

      // The first bet opens the round.
      const fresh = !r;
      if (!r) {
        const row = await this.store.createRound();
        r = {
          ...row,
          phase: 'betting',
          deadline: null,
          timerMs: null,
          drandRound: null,
          closedAt: 0,
          deck: [],
          cursor: 0,
          dealer: [],
          holeShown: false,
          plays: new Map(),
          turn: null,
          moves: 0,
          serverSeed: null,
        };
      }
      let res: { betId: number; balance: number };
      try {
        res = await this.store.bet(r.id, user.id, s.index, amount);
      } catch (e) {
        if (fresh) await this.refund(r.id, false);
        throw e;
      }
      r.plays.set(s.index, { betId: res.betId, user, bet: amount, hands: [], insurance: 'none', insuranceBet: 0, insurancePayout: 0, payout: null });
      s.idle = 0;
      s.last = { move: 'bet', at: Date.now() };
      if (fresh) {
        // The 10 s for everyone else start with the first bet.
        r.deadline = Date.now() + BJT_TIMING.bettingMs;
        r.timerMs = BJT_TIMING.bettingMs;
        this.round = r;
        void this.play(r);
      }
      this.emit();
      return { balance: res.balance };
    });
  }

  /** `deadline` is the one the player saw; it tells apart a late click from a decision about the current hand. */
  action(userId: string, seat: unknown, raw: unknown, deadline?: unknown): Promise<{ balance?: number }> {
    return this.run(async () => {
      const r = this.round;
      const a = raw as BjtAction;
      if (!ACTIONS.includes(a)) throw new UserError('Neznámá akce.');
      const p = r?.plays.get(Number(seat));
      if (!r || r.phase !== 'playing' || !r.turn || r.turn.seat !== Number(seat) || p?.user.id !== userId) throw new UserError('Teď nejsi na tahu.');
      // No decisions while a card is still on its way (second card of a split hand).
      if (r.deadline === null) throw new UserError('Chvilku…');
      // (Tabs opened before the update do not send it.)
      if (deadline !== undefined && deadline !== r.deadline) throw new UserError('Teď nejsi na tahu.');
      const hand = p.hands[r.turn.hand]!;
      if (!bjtActions(hand, p.hands.length)[a]) throw new UserError('Tohle teď nejde.');
      let balance: number | undefined;
      switch (a) {
        case 'hit':
          hand.cards.push(this.draw(r));
          if (bjtTotal(hand.cards) >= 21) hand.done = true;
          break;
        case 'stand':
          hand.done = true;
          break;
        case 'double':
          balance = await this.store.extra(r.id, p.betId, userId, hand.bet, false);
          hand.bet *= 2;
          hand.doubled = true;
          hand.cards.push(this.draw(r));
          hand.done = true;
          break;
        case 'split': {
          balance = await this.store.extra(r.id, p.betId, userId, hand.bet, false);
          const [c1, c2] = hand.cards as [Card, Card];
          const aces = c1.rank === 1;
          // The second cards are dealt by the loop, one hand after the other.
          p.hands = [c1, c2].map((c) => ({ cards: [c], bet: hand.bet, doubled: false, split: true, splitAces: aces, done: false }));
          r.deadline = null;
          r.timerMs = null;
          break;
        }
      }
      this.seats[Number(seat)]!.last = { move: a, at: Date.now() };
      r.moves++;
      this.emit();
      // This decision is used up; the loop sets a new deadline for the next one.
      r.deadline = null;
      this.signal();
      return { balance };
    });
  }

  insurance(userId: string, seat: unknown, take: boolean): Promise<{ balance?: number }> {
    return this.run(async () => {
      const r = this.round;
      const p = r?.plays.get(Number(seat));
      if (!r || r.phase !== 'insurance' || p?.user.id !== userId || p.insurance !== 'offered') throw new UserError('Pojištění teď nejde.');
      let balance: number | undefined;
      if (take) {
        const cost = bjtInsuranceCost(p.bet);
        balance = await this.store.extra(r.id, p.betId, userId, cost, true);
        p.insuranceBet = cost;
        p.insurance = 'taken';
      } else {
        p.insurance = 'declined';
      }
      this.seats[Number(seat)]!.last = { move: take ? 'insurance' : 'noInsurance', at: Date.now() };
      this.emit();
      this.signal();
      return { balance };
    });
  }

  // --- the round -------------------------------------------------------------------

  private draw(r: Round): Card {
    const i = r.deck[r.cursor];
    if (i === undefined) throw new Error(`round ${r.id}: out of cards`);
    r.cursor++;
    return cardFromIndex(i);
  }

  private signal() {
    const k = this.kicker;
    this.kicker = null;
    k?.();
  }

  /** Waits until `done()` or the deadline, waking up whenever a player decides something. */
  private async waitFor(deadline: number, done: () => boolean) {
    while (!done()) {
      const left = deadline - Date.now();
      if (left <= 0) return;
      let timer: NodeJS.Timeout | undefined;
      await new Promise<void>((res) => {
        this.kicker = res;
        timer = setTimeout(res, left);
      });
      clearTimeout(timer);
    }
  }

  private async play(r: Round) {
    try {
      await this.waitFor(r.deadline!, () => false);

      // --- lock: a drand round that is not out yet ---
      await this.run(async () => {
        r.phase = 'locked';
        r.deadline = null;
        r.timerMs = null;
        r.closedAt = Date.now();
        // The next drand round that comes out at least 1 s from now, so it is provably later than the
        // last bet even with a little clock difference between the database and drand.
        r.drandRound = drandRoundAt(Date.now() + DRAND_MARGIN_MS) + 1;
        this.emit();
        await this.store.lock(r.id, r.drandRound);
      });
      const randomness = await this.drand(r.drandRound!);
      r.deck = await this.cards(r.seed, randomness, r.id, DECK);
      await this.store.start(r.id, randomness);

      // --- deal: seats left to right, dealer up, again, dealer hole ---
      const order = [...r.plays.keys()].sort((a, b) => a - b);
      await this.step(() => {
        r.phase = 'dealing';
        for (const p of r.plays.values()) p.hands = [{ cards: [], bet: p.bet, doubled: false, split: false, splitAces: false, done: false }];
      });
      for (let pass = 0; pass < 2; pass++) {
        for (const i of order) {
          await sleep(BJT_TIMING.dealStepMs);
          await this.step(() => r.plays.get(i)!.hands[0]!.cards.push(this.draw(r)));
        }
        await sleep(BJT_TIMING.dealStepMs);
        await this.step(() => r.dealer.push(this.draw(r)));
      }

      // --- insurance ---
      const up = r.dealer[0]!;
      if (up.rank === 1) {
        await sleep(BJT_TIMING.dealStepMs);
        await this.step(() => {
          r.phase = 'insurance';
          for (const p of r.plays.values()) p.insurance = 'offered';
          r.deadline = Date.now() + BJT_TIMING.insuranceMs;
          r.timerMs = BJT_TIMING.insuranceMs;
        });
        await this.waitFor(r.deadline!, () => [...r.plays.values()].every((p) => p.insurance !== 'offered'));
        await this.step(() => {
          for (const p of r.plays.values()) if (p.insurance === 'offered') p.insurance = 'declined';
          r.deadline = null;
          r.timerMs = null;
        });
      }

      // --- peek, then the players ---
      const dealerBj = (up.rank === 1 || up.rank >= 10) && isBlackjack(r.dealer);
      if (!dealerBj) {
        await this.step(() => (r.phase = 'playing'));
        for (const i of order) {
          const p = r.plays.get(i)!;
          for (let h = 0; h < p.hands.length; h++) await this.playHand(r, i, p, h);
        }
      }

      // --- dealer ---
      await this.step(() => {
        r.phase = 'dealer';
        r.turn = null;
        r.deadline = null;
        r.timerMs = null;
      });
      await sleep(BJT_TIMING.dealerStepMs);
      await this.step(() => (r.holeShown = true));
      const live = !dealerBj && [...r.plays.values()].some((p) => p.hands.some((h) => bjtTotal(h.cards) <= 21 && !isNatural(h)));
      while (live && bjtTotal(r.dealer) < 17) {
        await sleep(BJT_TIMING.dealerStepMs);
        await this.step(() => r.dealer.push(this.draw(r)));
      }
      await sleep(BJT_TIMING.dealStepMs);

      // --- settle ---
      await this.run(async () => {
        const bets = [...r.plays.values()].map((p) => {
          for (const h of p.hands) Object.assign(h, bjtSettleHand(h, r.dealer), { done: true });
          p.insurancePayout = p.insurance === 'taken' && dealerBj ? p.insuranceBet * 3 : 0;
          p.payout = p.hands.reduce((s, h) => s + (h.payout ?? 0), 0) + p.insurancePayout;
          const stake = p.hands.reduce((s, h) => s + h.bet, 0) + p.insuranceBet;
          return { betId: p.betId, userId: p.user.id, stake, insurance: p.insuranceBet, payout: p.payout, hands: p.hands };
        });
        const balances = await retry(() => this.store.settle(r.id, r.seed, r.cursor, r.dealer, bets));
        r.phase = 'settled';
        r.serverSeed = r.seed;
        this.lastRoundId = r.id;
        this.emit();
        for (const [userId, balance] of balances) this.events.balance(userId, balance);
      });
      await sleep(BJT_TIMING.resultMs);
    } catch (e) {
      console.error('[bjt] round failed', r.id, e);
      // In the queue, so nobody can still double in a round that is being refunded.
      await this.run(() => this.refund(r.id, true));
    } finally {
      await this.run(() => this.endRound(r));
    }
  }

  /**
   * Gives the bets of an unfinished round back. When the database does not answer, it keeps trying in the
   * background (outside the queue, so the table can go on). `played` = the players know about the round.
   */
  private async refund(roundId: number, played: boolean, pauseMs = REFUND_RETRY_MS) {
    try {
      const { refunded, balances } = await this.store.abandon(roundId);
      for (const [userId, balance] of balances) this.events.balance(userId, balance);
      if (played && refunded) this.events.notice('Kolo u blackjackového stolu se nepovedlo dokončit, sázky byly vráceny.');
    } catch (e) {
      console.error('[bjt] cannot refund round', roundId, e);
      if (played && pauseMs === REFUND_RETRY_MS) this.events.notice('Kolo u blackjackového stolu se nepovedlo dokončit. Peníze vrátíme, jakmile to půjde.');
      setTimeout(() => void this.refund(roundId, played, Math.min(pauseMs * 2, REFUND_RETRY_MAX_MS)), pauseMs).unref();
    }
  }

  private async playHand(r: Round, seat: number, p: Play, h: number) {
    for (;;) {
      const hand = p.hands[h];
      if (!hand) return;
      if (hand.cards.length === 1) {
        // Second card of a split hand.
        await this.step(() => {
          r.turn = { seat, hand: h };
          r.deadline = null;
          r.timerMs = null;
        });
        await sleep(BJT_TIMING.dealStepMs);
        await this.step(() => {
          hand.cards.push(this.draw(r));
          if (hand.splitAces) hand.done = true;
        });
      }
      if (hand.done || bjtTotal(hand.cards) >= 21) {
        hand.done = true;
        return;
      }
      const moves = r.moves;
      let deadline = 0;
      await this.step(() => {
        deadline = Date.now() + BJT_TIMING.decisionMs;
        r.turn = { seat, hand: h };
        r.deadline = deadline;
        r.timerMs = BJT_TIMING.decisionMs;
      });
      await this.waitFor(deadline, () => r.moves !== moves);
      // Time is up: the hand stands.
      await this.run(() => {
        if (r.moves !== moves || hand.done) return;
        hand.done = true;
        r.moves++;
        this.seats[seat]!.last = { move: 'timeout', at: Date.now() };
        this.emit();
      });
      if (hand.done && p.hands[h] === hand) return;
    }
  }

  private endRound(r: Round) {
    for (const s of this.seats) {
      if (!s.user) continue;
      const played = r.plays.get(s.index)?.user.id === s.user.id;
      if (played) s.idle = 0;
      else if (r.closedAt > 0 && s.since < r.closedAt) s.idle++;
      if (s.leaving || s.idle >= BJT_IDLE_ROUNDS) this.free(s);
    }
    if (this.round === r) this.round = null;
    this.emit();
  }
}
