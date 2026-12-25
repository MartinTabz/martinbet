/**
 * Texas Hold'em poker rooms (rules in shared/poker.ts).
 *
 *   waiting ─2+ ready players─► (3 s) blinds + shuffling (drand) ─► preflop ─► flop ─► turn ─► river ─► showdown ─► waiting
 *
 * Every room is a `PokerTable`: seats, the running hand and its timers live in memory. Every mutation goes
 * through `run` (a queue), so player commands that wait for the database never interleave with the hand
 * loop. Everyone in the room gets the public view after every change; hole cards go only to their owner.
 *
 * Money: chips at the table are money of the room's currency. Sitting down / topping up / standing up
 * moves money between the wallet and `poker_seats` in one statement each. `poker_seats.stack` holds the
 * stack at the start of the running hand; the end of a hand writes all stacks in one transaction. A hand
 * that cannot be finished (drand down, database error, restart) is cancelled: every stack stays as it was
 * before the hand. When a write fails, it may have gone through anyway (only the answer got lost), so the
 * seats are read from the database again before anything else changes at the table (see `sync`).
 *
 * The engine never touches the database itself (see `PokerStore`), so it can be simulated in tests.
 */
import {
  POKER_TIMING,
  drandRoundAt,
  pkAct,
  pkCollected,
  pkEndRound,
  pkNextStreet,
  pkOptions,
  pkRunout,
  pkSettle,
  pkStart,
  pkTimeout,
  pkWonByFold,
  pokerDeal,
  pokerDeck,
  type Card,
  type PkAction,
  type PkHand,
  type PokerActionType,
  type PokerConfig,
  type PokerEval,
  type PokerHole,
  type PokerMove,
  type PokerPhase,
  type PokerPot,
  type PokerRoom,
  type PokerSeatView,
  type PokerView,
  type PublicUser,
} from '@martinbet/shared';
import { UserError } from './errors';
import { retry, sleep } from './retry';

export interface PokerHandPlayer {
  seat: number;
  userId: string;
  user: string;
  cards: Card[];
  startStack: number;
  endStack: number;
  folded: boolean;
  handName: string | null;
}

export interface PokerSeatRow {
  seat: number;
  user: PublicUser;
  stack: number;
}

/** Everything a table needs from the database. */
export interface PokerStore {
  /** Takes the next seed of the table's own chain and stores the new hand. */
  createHand(tableId: number, h: { button: number; smallBlind: number; bigBlind: number; drandRound: number; players: { seat: number; userId: string; user: string; stack: number }[] }): Promise<{ id: number; seed: string; seedHash: string }>;
  startHand(handId: number, drandRandomness: string): Promise<void>;
  /** Writes the new stacks (start stack + delta) and the finished hand in one transaction. Safe to repeat. */
  finishHand(tableId: number, handId: number, serverSeed: string, board: Card[], pot: number, players: PokerHandPlayer[]): Promise<void>;
  /** Marks the hand cancelled (stacks were never changed). False when it was finished after all. */
  cancelHand(handId: number): Promise<boolean>;
  /** Who sits at the table and with how many chips. Waits for writes of `writers` that may still be on the way to the disk. */
  seats(tableId: number, writers: string[]): Promise<PokerSeatRow[]>;
  /** The player's wallet in the room's currency. */
  balance(userId: string, config: PokerConfig): Promise<number | null>;
  /** Buy-in: wallet → new seat. Returns the new wallet balance. */
  sit(tableId: number, seat: number, userId: string, amount: number, config: PokerConfig): Promise<number>;
  /** Wallet → existing seat (up to the maximum buy-in). Returns the new wallet balance. */
  topUp(tableId: number, seat: number, userId: string, amount: number, config: PokerConfig): Promise<number>;
  /** Seat → wallet; removes the seat. Returns the chips paid out and the new wallet balance. */
  stand(tableId: number, userId: string, config: PokerConfig): Promise<{ stack: number; balance: number }>;
}

export interface PokerEvents {
  table(view: PokerView): void;
  hole(userId: string, hole: PokerHole): void;
  balance(userId: string, currency: PokerConfig['currency'], balance: number): void;
  notice(msg: string): void;
  /** Something the lobby shows changed. */
  lobby(): void;
  /** The room is closed and empty. */
  closed(tableId: number): void;
}

interface Seat {
  index: number;
  user: PublicUser | null;
  /** Stack at the start of the running hand (= the database). */
  stack: number;
  sittingOut: boolean;
  leaving: boolean;
  /** Since when the seat cannot be dealt in (away, sitting out, no chips). */
  idleSince: number | null;
  last: { move: PokerMove; amount: number; at: number } | null;
}

interface Hand {
  id: number;
  seed: string;
  seedHash: string;
  phase: PokerPhase;
  drandRound: number;
  pk: PkHand;
  /** Seat → user id of the players dealt in. */
  users: Map<number, PublicUser>;
  start: Map<number, number>;
  hole: Map<number, Card[]>;
  /** All five board cards once the deck is known; `shown` of them are on the table. */
  board: Card[];
  shown: number;
  /** Seats that already have their cards. */
  dealt: Set<number>;
  /** Cards turned face up (all-in or showdown). */
  revealed: Set<number>;
  deadline: number | null;
  timerMs: number | null;
  /** Counts decisions, so the loop knows one arrived. */
  moves: number;
  result: { pots: PokerPot[]; won: Map<number, number>; evals: Map<number, PokerEval> } | null;
  serverSeed: string | null;
}

const DRAND_MARGIN_MS = 1000;
const ACTIONS: PokerActionType[] = ['fold', 'check', 'call', 'raise', 'allin'];

export class PokerTable {
  private seats: Seat[];
  private hand: Hand | null = null;
  private button: number | null = null;
  private lastHandId: number | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private kicker: (() => void) | null = null;
  private looping = false;
  private sweeping: Promise<void> | null = null;
  /** A write failed, so the seats in memory may differ from the database. */
  private stale = false;
  /** Whose write of chips or a seat failed since the seats were read. */
  private writers = new Set<string>();
  /** Players whose wallet changed in a way they were not told yet. */
  private untold = new Set<string>();
  /** A hand that failed and still has to be cancelled. */
  private broken: number | null = null;
  closing = false;
  /** userId → sockets that have the room open */
  private presence = new Map<string, Set<string>>();

  constructor(
    readonly id: number,
    readonly config: PokerConfig,
    private store: PokerStore,
    private drand: (round: number) => Promise<string>,
    private events: PokerEvents,
    seated: PokerSeatRow[] = [],
    /** Deck source (replaced in tests). */
    private deck: typeof pokerDeck = pokerDeck,
  ) {
    this.seats = Array.from({ length: config.seats }, (_, index) => ({ index, user: null, stack: 0, sittingOut: false, leaving: false, idleSince: null, last: null }));
    for (const r of seated) {
      const s = this.seats[r.seat];
      if (s) Object.assign(s, { user: r.user, stack: r.stack, idleSince: Date.now() });
    }
  }

  // --- view ------------------------------------------------------------------------

  view(): PokerView {
    const h = this.hand;
    const pk = h?.pk;
    const betting = h && ['preflop', 'flop', 'turn', 'river'].includes(h.phase);
    return {
      tableId: this.id,
      config: this.config,
      closing: this.closing,
      handId: h?.id ?? null,
      phase: h?.phase ?? 'waiting',
      button: h ? pk!.button : this.button,
      sbSeat: pk?.sbSeat ?? null,
      bbSeat: pk?.bbSeat ?? null,
      board: h ? h.board.slice(0, h.shown) : [],
      pots: h?.result ? h.result.pots : pk ? pkCollected(pk).map((p) => ({ ...p, winners: null })) : [],
      seats: this.seats.map((s) => this.seatView(s)),
      turn: betting && h.deadline !== null ? pk!.toAct : null,
      options: betting && h.deadline !== null ? pkOptions(pk!) : null,
      deadline: h?.deadline ?? null,
      timerMs: h?.timerMs ?? null,
      seedHash: h?.seedHash ?? null,
      drandRound: h?.drandRound ?? null,
      serverSeed: h?.serverSeed ?? null,
      lastHandId: this.lastHandId,
    };
  }

  private seatView(s: Seat): PokerSeatView {
    const h = this.hand;
    const p = h?.pk.players.find((x) => x.seat === s.index && h.users.get(x.seat)?.id === s.user?.id);
    const base: PokerSeatView = {
      index: s.index,
      user: s.user,
      stack: s.stack,
      bet: 0,
      inHand: false,
      folded: false,
      allIn: false,
      hasCards: false,
      cards: null,
      handName: null,
      best: null,
      won: 0,
      sittingOut: s.sittingOut,
      away: !!s.user && !this.presence.has(s.user.id),
      leaving: s.leaving,
      last: s.last,
    };
    if (!h || !p) return base;
    const ev = h.result?.evals.get(s.index);
    return {
      ...base,
      stack: h.result ? s.stack : p.stack,
      bet: h.result ? 0 : p.street,
      inHand: true,
      folded: p.folded,
      allIn: p.allIn,
      hasCards: h.dealt.has(s.index) && !p.folded,
      cards: h.revealed.has(s.index) ? h.hole.get(s.index)! : null,
      handName: ev?.name ?? null,
      best: ev?.best ?? null,
      won: h.result?.won.get(s.index) ?? 0,
    };
  }

  /** The player's hole cards in the running hand. */
  holeOf(userId: string): PokerHole | null {
    const h = this.hand;
    if (!h) return null;
    for (const [seat, u] of h.users) if (u.id === userId && h.dealt.has(seat)) return { tableId: this.id, handId: h.id, cards: h.hole.get(seat)! };
    return null;
  }

  room(): PokerRoom {
    return {
      id: this.id,
      config: this.config,
      seats: this.seats.map((s) => s.user),
      playing: !!this.hand,
      closing: this.closing,
      watching: this.presence.size,
    };
  }

  /** True when nobody sits at the table. */
  empty() {
    return this.seats.every((s) => !s.user);
  }

  private emit() {
    this.events.table(this.view());
    this.events.lobby();
  }

  /** Runs `fn` after every earlier mutation has finished. */
  private run<T>(fn: () => T | Promise<T>): Promise<T> {
    const p = this.queue.then(fn);
    this.queue = p.catch(() => {});
    return p;
  }

  private step(fn: () => void) {
    return this.run(() => {
      fn();
      this.emit();
    });
  }

  private seatOf(userId: string) {
    return this.seats.find((s) => s.user?.id === userId);
  }

  /** Dealt into the current hand; stays true while its result is shown. */
  private dealtIn(s: Seat) {
    return !!s.user && this.hand?.users.get(s.index)?.id === s.user.id;
  }

  /** The seat's chips are in play. */
  private inHand(s: Seat) {
    return this.dealtIn(s) && !this.hand!.result;
  }

  private ready(s: Seat) {
    return !!s.user && s.stack > 0 && !s.sittingOut && !s.leaving && this.presence.has(s.user.id);
  }

  private clear(s: Seat) {
    Object.assign(s, { user: null, stack: 0, sittingOut: false, leaving: false, idleSince: null, last: null });
  }

  // --- database --------------------------------------------------------------------

  /** Moves chips or a seat of `userId`. After a failure the seats are read again, because the write may have gone through. */
  private async write<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      this.stale = true;
      this.writers.add(userId);
      await this.sync().catch((err) => console.error('[poker] cannot read the seats', this.id, err));
      throw e;
    }
  }

  /**
   * After a failed write: cancels the hand it broke and takes the seats over from the database (inside
   * `run`). Throws while the database does not answer; until it does, no chips may move at this table.
   */
  private async sync() {
    if (this.stale) await this.reread();
    // Whoever's chips turned out different gets his balance; when it cannot be read now, the next sweep repeats it.
    for (const userId of this.untold) {
      try {
        const balance = await this.store.balance(userId, this.config);
        this.untold.delete(userId);
        if (balance !== null) this.events.balance(userId, this.config.currency, balance);
      } catch (e) {
        console.error('[poker] cannot read the balance', this.id, userId, e);
        break;
      }
    }
  }

  private async reread() {
    if (this.broken !== null) {
      if (await this.store.cancelHand(this.broken)) this.events.notice('Hru u pokerového stolu se nepovedlo dokončit, žetony zůstaly jako před ní.');
      else this.lastHandId = this.broken;
      this.broken = null;
    }
    const rows = await this.store.seats(this.id, [...this.writers]);
    this.stale = false;
    this.writers.clear();
    let changed = false;
    const differs = (userId: string) => {
      changed = true;
      this.untold.add(userId);
    };
    for (const s of this.seats) {
      const row = rows.find((r) => r.seat === s.index);
      if (row?.user.id !== s.user?.id) {
        if (s.user) differs(s.user.id);
        this.clear(s);
        if (row) s.user = row.user;
      }
      if (row && row.stack !== s.stack) {
        s.stack = row.stack;
        differs(row.user.id);
      }
    }
    if (!changed) return;
    this.emit();
    this.kick();
  }

  /** After a buy-in whose write failed with `e`: when the seats, read again by `write`, show the chips, only the answer got lost. */
  private async arrived(s: Seat, userId: string, stack: number, e: unknown): Promise<{ balance: number }> {
    const here = !this.stale && s.user?.id === userId && s.stack === stack;
    const balance = here ? await this.store.balance(userId, this.config).catch(() => null) : null;
    if (balance === null) throw e;
    return { balance };
  }

  // --- presence --------------------------------------------------------------------

  join(userId: string, socketId: string) {
    let set = this.presence.get(userId);
    if (!set) this.presence.set(userId, (set = new Set()));
    set.add(socketId);
    void this.run(() => {
      this.emit();
      this.kick();
    });
  }

  part(userId: string, socketId: string) {
    const set = this.presence.get(userId);
    if (!set?.delete(socketId) || set.size > 0) return;
    this.presence.delete(userId);
    void this.run(() => this.emit());
  }

  // --- seats -----------------------------------------------------------------------

  sit(user: PublicUser, seat: unknown, buyIn: number): Promise<{ balance: number }> {
    return this.run(async () => {
      if (this.closing) throw new UserError('Místnost se zavírá.');
      await this.sync();
      const s = Number.isInteger(seat) ? this.seats[seat as number] : undefined;
      if (!s) throw new UserError('Takové místo u stolu není.');
      if (this.seatOf(user.id)) throw new UserError('U tohoto stolu už sedíš.');
      if (s.user) throw new UserError('Tohle místo je obsazené.');
      if (!Number.isSafeInteger(buyIn) || buyIn < this.config.minBuyIn || buyIn > this.config.maxBuyIn) throw new UserError('Buy-in je mimo povolený rozsah.');
      try {
        const balance = await this.write(user.id, () => this.store.sit(this.id, s.index, user.id, buyIn, this.config));
        Object.assign(s, { user, stack: buyIn, sittingOut: false, leaving: false, idleSince: null, last: null });
        this.emit();
        this.kick();
        return { balance };
      } catch (e) {
        return this.arrived(s, user.id, buyIn, e);
      }
    });
  }

  topUp(userId: string, amount: number): Promise<{ balance: number }> {
    return this.run(async () => {
      await this.sync();
      const s = this.seatOf(userId);
      if (!s) throw new UserError('U stolu nesedíš.');
      if (this.inHand(s)) throw new UserError('Dokoupit můžeš až po skončení hry.');
      if (!Number.isSafeInteger(amount) || amount <= 0) throw new UserError('Neplatná částka.');
      if (s.stack + amount > this.config.maxBuyIn) throw new UserError('Víc než maximální buy-in mít u stolu nemůžeš.');
      const before = s.stack;
      try {
        const balance = await this.write(userId, () => this.store.topUp(this.id, s.index, userId, amount, this.config));
        s.stack += amount;
        this.emit();
        this.kick();
        return { balance };
      } catch (e) {
        return this.arrived(s, userId, before + amount, e);
      }
    });
  }

  stand(userId: string): Promise<null> {
    return this.run(async () => {
      const seated = this.seatOf(userId);
      if (seated && this.inHand(seated)) {
        // Folds when it's the player's turn; the chips go back after the hand.
        seated.leaving = true;
        if (this.hand!.pk.toAct === seated.index && this.hand!.deadline !== null) this.apply(seated.index, { type: 'fold' }, 'fold');
        this.emit();
        return null;
      }
      await this.sync();
      const s = this.seatOf(userId);
      if (s) await this.cashOut(s);
      // (Seated before, but not after `sync`: an earlier attempt to stand up did go through.)
      else if (!seated) throw new UserError('U stolu nesedíš.');
      this.emit();
      return null;
    });
  }

  sitOut(userId: string, out: boolean): Promise<null> {
    return this.run(() => {
      const s = this.seatOf(userId);
      if (!s) throw new UserError('U stolu nesedíš.');
      s.sittingOut = out;
      this.emit();
      this.kick();
      return null;
    });
  }

  /** Seat → wallet (inside `run`). */
  private async cashOut(s: Seat) {
    const user = s.user!;
    try {
      const { balance } = await this.write(user.id, () => this.store.stand(this.id, user.id, this.config));
      this.clear(s);
      this.events.balance(user.id, this.config.currency, balance);
    } catch (e) {
      // The seat is gone from the database, so the chips are in the wallet already.
      if (s.user?.id === user.id) throw e;
    }
  }

  /**
   * Stands up players who are leaving or could not play for too long; finishes closing. Called every few
   * seconds, so it is also what repeats a cash-out that failed. Never rejects.
   */
  sweep(): Promise<void> {
    this.sweeping ??= this.run(() => this.sweepSeats())
      .catch((e) => console.error('[poker] sweep', this.id, e))
      .finally(() => (this.sweeping = null));
    return this.sweeping;
  }

  private async sweepSeats() {
    // A hand needs no database until it ends, and it syncs then. Waiting for an outage here would hold up its players.
    if (this.hand && !this.hand.result && (this.stale || this.untold.size > 0)) return;
    await this.sync();
    const now = Date.now();
    let changed = false;
    for (const s of this.seats) {
      if (!s.user || this.dealtIn(s)) continue;
      s.idleSince = this.ready(s) ? null : (s.idleSince ?? now);
      const idle = s.idleSince !== null && now - s.idleSince >= POKER_TIMING.standUpMs;
      if (!this.closing && !s.leaving && !idle) continue;
      await this.cashOut(s).catch((e) => console.error('[poker] stand up', this.id, e));
      changed = true;
    }
    if (changed) this.emit();
    if (this.closing && !this.hand && this.empty()) this.events.closed(this.id);
  }

  close() {
    return this.run(() => {
      this.closing = true;
      this.emit();
    }).then(() => this.sweep());
  }

  // --- decisions -------------------------------------------------------------------

  /** `deadline` is the one the player saw; it tells apart a late click from a decision about the current turn. */
  act(userId: string, raw: unknown, to: unknown, deadline?: unknown): Promise<null> {
    return this.run(() => {
      const h = this.hand;
      const type = raw as PokerActionType;
      if (!ACTIONS.includes(type)) throw new UserError('Neznámá akce.');
      const s = this.seatOf(userId);
      if (!h || !s || h.deadline === null || h.pk.toAct !== s.index || !this.inHand(s)) throw new UserError('Teď nejsi na tahu.');
      // (Tabs opened before the update do not send it.)
      if (deadline !== undefined && deadline !== h.deadline) throw new UserError('Teď nejsi na tahu.');
      const r = this.apply(s.index, { type, to: to === undefined || to === null ? undefined : Number(to) });
      if ('error' in r) throw new UserError(r.error);
      this.emit();
      return null;
    });
  }

  /** Applies an action of the seat on turn and wakes up the loop. */
  private apply(seat: number, action: PkAction, label?: PokerMove) {
    const h = this.hand!;
    const r = pkAct(h.pk, seat, action);
    if ('error' in r) return r;
    this.seats[seat]!.last = { move: label ?? r.move, amount: h.pk.players.find((p) => p.seat === seat)!.street, at: Date.now() };
    h.moves++;
    h.deadline = null;
    h.timerMs = null;
    this.signal();
    return r;
  }

  // --- the hand --------------------------------------------------------------------

  private signal() {
    const k = this.kicker;
    this.kicker = null;
    k?.();
  }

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

  /** Starts the hand loop when it is not running and enough players are ready. */
  private kick() {
    if (this.looping || this.closing || this.seats.filter((s) => this.ready(s)).length < 2) return;
    this.looping = true;
    void this.loop();
  }

  private async loop() {
    try {
      for (;;) {
        await sleep(POKER_TIMING.nextHandMs);
        const go = await this.run(() => !this.closing && this.seats.filter((s) => this.ready(s)).length >= 2);
        if (!go) break;
        await this.playHand();
      }
    } catch (e) {
      console.error('[poker] loop', this.id, e);
    } finally {
      this.looping = false;
      await this.sweep();
      void this.run(() => this.kick());
    }
  }

  private async playHand() {
    let h: Hand | null = null;
    try {
      // --- open: button, blinds, seed ---
      h = await this.run(async () => {
        await this.sync();
        const ready = this.seats.filter((s) => this.ready(s));
        if (ready.length < 2) return null;
        const order = ready.map((s) => s.index);
        const prev = this.button ?? -1;
        const button = order.find((i) => i > prev) ?? order[0]!;
        const pk = pkStart(ready.map((s) => ({ seat: s.index, stack: s.stack })), this.config.seats, button, this.config.smallBlind, this.config.bigBlind);
        // A drand round that comes out at least 1 s from now, so it is provably later than the start of the hand.
        const drandRound = drandRoundAt(Date.now() + DRAND_MARGIN_MS) + 1;
        const row = await this.store.createHand(this.id, {
          button,
          smallBlind: this.config.smallBlind,
          bigBlind: this.config.bigBlind,
          drandRound,
          players: pk.players.map((p) => {
            const s = this.seats[p.seat]!;
            return { seat: p.seat, userId: s.user!.id, user: s.user!.name, stack: s.stack };
          }),
        });
        this.button = button;
        const hand: Hand = {
          ...row,
          phase: 'shuffling',
          drandRound,
          pk,
          users: new Map(pk.players.map((p) => [p.seat, this.seats[p.seat]!.user!])),
          start: new Map(pk.players.map((p) => [p.seat, this.seats[p.seat]!.stack])),
          hole: new Map(),
          board: [],
          shown: 0,
          dealt: new Set(),
          revealed: new Set(),
          deadline: null,
          timerMs: null,
          moves: 0,
          result: null,
          serverSeed: null,
        };
        this.hand = hand;
        for (const s of this.seats) s.last = null;
        this.seats[pk.sbSeat]!.last = { move: 'sb', amount: pk.players.find((p) => p.seat === pk.sbSeat)!.street, at: Date.now() };
        this.seats[pk.bbSeat]!.last = { move: 'bb', amount: pk.players.find((p) => p.seat === pk.bbSeat)!.street, at: Date.now() };
        this.emit();
        return hand;
      });
      if (!h) return;
      const hand = h;

      // --- shuffle ---
      const randomness = await this.drand(hand.drandRound);
      const deck = await this.deck(hand.seed, randomness, hand.id);
      await this.store.startHand(hand.id, randomness);
      const dealt = pokerDeal(deck, hand.pk.players.length);
      hand.pk.players.forEach((p, i) => hand.hole.set(p.seat, dealt.hole[i]!));
      hand.board = dealt.board;

      // --- deal ---
      await this.step(() => (hand.phase = 'preflop'));
      for (const p of hand.pk.players) {
        await sleep(POKER_TIMING.dealStepMs);
        await this.step(() => {
          hand.dealt.add(p.seat);
          this.events.hole(hand.users.get(p.seat)!.id, { tableId: this.id, handId: hand.id, cards: hand.hole.get(p.seat)! });
        });
      }
      await sleep(POKER_TIMING.dealStepMs);

      // --- betting rounds ---
      for (;;) {
        while (hand.pk.toAct !== null) await this.turn(hand);
        await sleep(POKER_TIMING.dealStepMs * 2);
        await this.step(() => {
          const { returned } = pkEndRound(hand.pk);
          if (returned) this.seats[returned.seat]!.last = null;
        });
        if (pkWonByFold(hand.pk) || hand.pk.street === 3) break;
        const runout = pkRunout(hand.pk);
        if (runout && hand.revealed.size === 0) {
          await this.step(() => {
            for (const p of hand.pk.players) if (!p.folded) hand.revealed.add(p.seat);
          });
        }
        await sleep(runout ? POKER_TIMING.runoutMs : POKER_TIMING.streetMs);
        await this.step(() => {
          pkNextStreet(hand.pk);
          hand.phase = (['preflop', 'flop', 'turn', 'river'] as const)[hand.pk.street];
          hand.shown = [0, 3, 4, 5][hand.pk.street]!;
          for (const s of this.seats) if (s.last && s.last.move !== 'fold') s.last = null;
        });
      }

      // --- settle ---
      await this.run(async () => {
        const pk = hand.pk;
        const byFold = pkWonByFold(pk);
        const board = hand.board.slice(0, hand.shown);
        const res = pkSettle(pk, hand.hole, board);
        const players: PokerHandPlayer[] = pk.players.map((p) => ({
          seat: p.seat,
          userId: hand.users.get(p.seat)!.id,
          user: hand.users.get(p.seat)!.name,
          cards: hand.hole.get(p.seat)!,
          startStack: hand.start.get(p.seat)!,
          endStack: p.stack + (res.won.get(p.seat) ?? 0),
          folded: p.folded,
          handName: res.evals.get(p.seat)?.name ?? null,
        }));
        const before = players.reduce((s, p) => s + p.startStack, 0);
        const after = players.reduce((s, p) => s + p.endStack, 0);
        if (before !== after) throw new Error(`hand ${hand.id}: chips ${before} → ${after}`);
        const pot = res.pots.reduce((s, p) => s + p.amount, 0);
        await retry(() => this.store.finishHand(this.id, hand.id, hand.seed, board, pot, players));
        for (const p of players) this.seats[p.seat]!.stack = p.endStack;
        hand.result = res;
        hand.phase = 'showdown';
        hand.serverSeed = hand.seed;
        hand.deadline = null;
        hand.timerMs = null;
        if (!byFold) for (const p of pk.players) if (!p.folded) hand.revealed.add(p.seat);
        for (const [seat, won] of res.won) if (won > 0) this.seats[seat]!.last = { move: 'win', amount: won, at: Date.now() };
        this.lastHandId = hand.id;
        this.emit();
      });
      await sleep(POKER_TIMING.showdownMs);
    } catch (e) {
      console.error('[poker] hand failed', this.id, h?.id, e);
      if (h) {
        this.broken = h.id;
        this.stale = true;
      }
    } finally {
      await this.run(async () => {
        this.hand = null;
        await this.sync().catch((e) => {
          console.error('[poker] cannot cancel hand', this.id, this.broken, e);
          if (h) this.events.notice('Hru u pokerového stolu se nepovedlo dokončit. Správný stav žetonů ukážeme, jakmile to půjde.');
        });
        for (const s of this.seats) {
          if (s.last?.move !== 'timeout') s.last = null;
          if (s.user && s.leaving) await this.cashOut(s).catch((e) => console.error('[poker] leave', this.id, e));
        }
        this.emit();
      });
    }
  }

  /** One decision of the player on turn (with the timer). */
  private async turn(h: Hand) {
    const seat = h.pk.toAct!;
    const s = this.seats[seat]!;
    const moves = h.moves;
    if (s.leaving) {
      await this.step(() => this.apply(seat, { type: 'fold' }, 'fold'));
      return;
    }
    let deadline = 0;
    await this.step(() => {
      // Counted from now: the step may have waited for somebody who was sitting down.
      deadline = Date.now() + this.config.decisionMs;
      h.deadline = deadline;
      h.timerMs = this.config.decisionMs;
    });
    await this.waitFor(deadline, () => h.moves !== moves);
    // Time is up: check or fold, and the player sits out from the next hand.
    await this.run(() => {
      if (h.moves !== moves || h.pk.toAct !== seat) return;
      this.apply(seat, pkTimeout(h.pk), 'timeout');
      s.sittingOut = true;
      this.emit();
    });
  }
}

/** All poker rooms of the server. */
export class PokerRooms {
  private tables = new Map<number, PokerTable>();
  private timer: NodeJS.Timeout | null = null;

  constructor(private make: (id: number, config: PokerConfig, seated: PokerSeatRow[]) => PokerTable) {}

  add(id: number, config: PokerConfig, seated: PokerSeatRow[] = [], closing = false) {
    const t = this.make(id, config, seated);
    t.closing = closing;
    this.tables.set(id, t);
    return t;
  }

  remove(id: number) {
    this.tables.delete(id);
  }

  get(id: unknown): PokerTable {
    const t = this.find(id);
    if (!t) throw new UserError('Taková místnost neexistuje.');
    return t;
  }

  find(id: unknown) {
    return typeof id === 'number' ? this.tables.get(id) : undefined;
  }

  all() {
    return [...this.tables.values()];
  }

  rooms(): PokerRoom[] {
    return this.all()
      .map((t) => t.room())
      .sort((a, b) => a.id - b.id);
  }

  startSweeping(ms = 5_000) {
    this.timer ??= setInterval(() => {
      for (const t of this.all()) void t.sweep();
    }, ms);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

