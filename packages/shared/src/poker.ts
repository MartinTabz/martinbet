/**
 * No-Limit Texas Hold'em (cash game, no ante, no rake) – players against each other.
 *
 * This module is pure: types shared by the server and the web, the hand evaluator, the provably fair
 * deck, and the betting rules of one hand (`PkHand`). The game server drives the hand (timers, dealing
 * with pauses, money); the rules here decide what is legal and who wins what.
 *
 * Provably fair like the blackjack table: the server seed comes from the poker hash chain (its hash is
 * public when the hand starts) and the public seed is a drand beacon published after the hand started.
 * The deck is a real 52-card deck shuffled with Fisher–Yates:
 *
 *   for i = 51…1: j = uniform 0…i from 32-bit numbers of HMAC_SHA256(serverSeed, `${drandRandomness}-${handId}:${k}`)
 *
 * Dealing: one card at a time starting left of the button, two rounds; burn, flop (3), burn, turn, burn, river.
 */
import { hmacSha256Hex } from './fair';
import { cardFromIndex, type Card } from './blackjack';
import type { ChatMessage, PublicUser } from './events';

// --- configuration -------------------------------------------------------------------

export type PokerCurrency = 'martin' | 'czk';

export const POKER_MIN_SEATS = 2;
export const POKER_MAX_SEATS = 9;

export interface PokerConfig {
  name: string;
  currency: PokerCurrency;
  smallBlind: number;
  bigBlind: number;
  minBuyIn: number;
  maxBuyIn: number;
  /** Number of seats, 2–9. */
  seats: number;
  /** Time for every decision. */
  decisionMs: number;
}

export const POKER_TIMING = {
  /** Pause before a new hand starts (also lets players sit down). */
  nextHandMs: 3_000,
  /** Pause between dealt cards. */
  dealStepMs: 180,
  /** Pause after a street before the next cards come out. */
  streetMs: 900,
  /** Pause between board cards when everyone is all-in. */
  runoutMs: 1_400,
  /** How long the results stay on the table. */
  showdownMs: 5_000,
  /** A player who is sitting out or away this long is stood up (chips go back to the wallet). */
  standUpMs: 10 * 60_000,
  decisionMinMs: 10_000,
  decisionMaxMs: 60_000,
  decisionDefaultMs: 20_000,
} as const;

/** Checks an admin's new room; returns the error text or null. */
export function pokerConfigError(c: PokerConfig): string | null {
  const name = c.name?.trim() ?? '';
  if (name.length < 1 || name.length > 40) return 'Název musí mít 1–40 znaků.';
  if (c.currency !== 'martin' && c.currency !== 'czk') return 'Neplatná měna.';
  const ints = [c.smallBlind, c.bigBlind, c.minBuyIn, c.maxBuyIn, c.seats, c.decisionMs];
  if (!ints.every((n) => Number.isSafeInteger(n) && n > 0)) return 'Neplatná čísla.';
  if (c.bigBlind < c.smallBlind) return 'Big blind nemůže být menší než small blind.';
  if (c.minBuyIn < c.bigBlind) return 'Minimální buy-in musí být aspoň big blind.';
  if (c.maxBuyIn < c.minBuyIn) return 'Maximální buy-in nemůže být menší než minimální.';
  if (c.maxBuyIn > 100_000_000_00) return 'Maximální buy-in je moc vysoký.';
  if (c.seats < POKER_MIN_SEATS || c.seats > POKER_MAX_SEATS) return `Počet míst musí být ${POKER_MIN_SEATS}–${POKER_MAX_SEATS}.`;
  if (c.decisionMs < POKER_TIMING.decisionMinMs || c.decisionMs > POKER_TIMING.decisionMaxMs) return 'Čas na tah musí být 10–60 s.';
  return null;
}

// --- views (socket payloads) -----------------------------------------------------------

/**
 * waiting   – not enough players, or the pause between hands
 * shuffling – blinds are posted, waiting for the drand beacon
 * preflop / flop / turn / river – betting rounds (cards are dealt at the start of each)
 * showdown  – the hand is over, results are on the table
 */
export type PokerPhase = 'waiting' | 'shuffling' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';

export type PokerActionType = 'fold' | 'check' | 'call' | 'raise' | 'allin';

/** What a seat did last (shown at the seat for a moment). */
export type PokerMove = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'allin' | 'sb' | 'bb' | 'timeout' | 'win';

export interface PokerSeatView {
  index: number;
  user: PublicUser | null;
  /** Chips behind (not counting `bet`). */
  stack: number;
  /** Chips put in during the current betting round. */
  bet: number;
  /** Dealt into the current hand. */
  inHand: boolean;
  folded: boolean;
  allIn: boolean;
  /** Holds two cards (shown face down to others). */
  hasCards: boolean;
  /** Face-up cards (showdown). */
  cards: Card[] | null;
  /** Name of the best hand at showdown ("Dva páry"). */
  handName: string | null;
  /** The 5 cards that make the best hand at showdown. */
  best: Card[] | null;
  /** Chips won in the last hand (showdown phase). */
  won: number;
  sittingOut: boolean;
  /** No socket of the player has the room open. */
  away: boolean;
  /** Stands up after the running hand. */
  leaving: boolean;
  last: { move: PokerMove; amount: number; at: number } | null;
}

export interface PokerPot {
  amount: number;
  /** Seats that can win it. */
  seats: number[];
  /** Filled in at showdown. */
  winners: number[] | null;
}

/** What the player on turn may do. */
export interface PokerOptions {
  toCall: number;
  canCheck: boolean;
  canRaise: boolean;
  /** Smallest legal "raise to" (street total). */
  minTo: number;
  /** Largest legal "raise to" = all-in. */
  maxTo: number;
}

export interface PokerView {
  tableId: number;
  config: PokerConfig;
  /** The admin closed the room: no new hands. */
  closing: boolean;
  handId: number | null;
  phase: PokerPhase;
  button: number | null;
  sbSeat: number | null;
  bbSeat: number | null;
  board: Card[];
  /** Collected pots (bets of the running round are still at the seats). */
  pots: PokerPot[];
  seats: PokerSeatView[];
  turn: number | null;
  options: PokerOptions | null;
  /** Server time (ms) when the running timer ends. */
  deadline: number | null;
  timerMs: number | null;
  seedHash: string | null;
  drandRound: number | null;
  /** Revealed after the hand. */
  serverSeed: string | null;
  lastHandId: number | null;
}

export interface PokerHole {
  tableId: number;
  handId: number;
  cards: Card[];
}

export interface PokerState {
  table: PokerView;
  /** My cards in the running hand. */
  hole: PokerHole | null;
  chat: ChatMessage[];
  serverTime: number;
}

/** A room in the lobby. */
export interface PokerRoom {
  id: number;
  config: PokerConfig;
  /** Seat → player. */
  seats: (PublicUser | null)[];
  /** A hand is being played. */
  playing: boolean;
  closing: boolean;
  /** People with the room open (players and spectators). */
  watching: number;
}

export interface PokerVerify {
  id: number;
  tableId: number;
  tableName: string;
  currency: PokerCurrency;
  serverSeed: string;
  seedHash: string;
  drandRound: number;
  drandRandomness: string;
  chainId: number;
  chainIndex: number;
  button: number;
  smallBlind: number;
  bigBlind: number;
  board: Card[];
  /** Players in dealing order (left of the button first). */
  players: { seat: number; user: string; cards: Card[]; startStack: number; endStack: number; folded: boolean; handName: string | null }[];
  pot: number;
  startedAt: string;
  finishedAt: string;
}

// --- hand evaluation -------------------------------------------------------------------

export const POKER_HAND_NAMES = [
  'Nejvyšší karta',
  'Pár',
  'Dva páry',
  'Trojice',
  'Postupka',
  'Barva',
  'Full house',
  'Čtveřice',
  'Čistá postupka',
  'Královská postupka',
] as const;

export interface PokerEval {
  /** 0 = high card … 8 = straight flush, 9 = royal flush. */
  category: number;
  /** Higher is better; equal scores split the pot. */
  score: number;
  best: Card[];
  name: string;
}

/** Ace high: 2…14. */
const hi = (c: Card) => (c.rank === 1 ? 14 : c.rank);

function scoreOf(category: number, ranks: number[]): number {
  let s = Math.min(category, 8);
  for (let i = 0; i < 5; i++) s = s * 15 + (ranks[i] ?? 0);
  return s;
}

/** Highest straight in a set of high ranks; returns its top rank (5 for the wheel) or 0. */
function straightTop(ranks: Set<number>): number {
  for (let top = 14; top >= 5; top--) {
    let ok = true;
    for (let r = top; r > top - 5; r--) {
      if (!ranks.has(r === 1 ? 14 : r)) {
        ok = false;
        break;
      }
    }
    if (ok) return top;
  }
  return 0;
}

const straightCards = (cards: Card[], top: number): Card[] => {
  const out: Card[] = [];
  for (let r = top; r > top - 5; r--) {
    const want = r === 1 ? 14 : r;
    out.push(cards.find((c) => hi(c) === want)!);
  }
  return out;
};

/** Best five-card hand out of 5–7 cards. */
export function evaluatePoker(cards: Card[]): PokerEval {
  const sorted = [...cards].sort((a, b) => hi(b) - hi(a));
  const make = (category: number, best: Card[]): PokerEval => ({
    category,
    score: scoreOf(category, best.map(hi)),
    best,
    name: POKER_HAND_NAMES[category]!,
  });

  // Flush / straight flush.
  const bySuit = new Map<string, Card[]>();
  for (const c of sorted) bySuit.set(c.suit, [...(bySuit.get(c.suit) ?? []), c]);
  const flush = [...bySuit.values()].find((s) => s.length >= 5);
  if (flush) {
    const top = straightTop(new Set(flush.map(hi)));
    if (top) {
      const best = straightCards(flush, top);
      // Wheel: score by top card 5.
      return { ...make(top === 14 ? 9 : 8, best), score: scoreOf(8, [top]) };
    }
  }

  const groups = new Map<number, Card[]>();
  for (const c of sorted) groups.set(hi(c), [...(groups.get(hi(c)) ?? []), c]);
  // Bigger groups first, then higher rank.
  const g = [...groups.entries()].sort((a, b) => b[1].length - a[1].length || b[0] - a[0]);
  const kickers = (used: Card[], n: number) => sorted.filter((c) => !used.includes(c)).slice(0, n);

  const [g0, g1] = g;
  if (g0![1].length === 4) {
    const quad = g0![1];
    return make(7, [...quad, ...kickers(quad, 1)]);
  }
  if (g0![1].length === 3 && g1 && g1[1].length >= 2) {
    return make(6, [...g0![1], ...g1[1].slice(0, 2)]);
  }
  if (flush) return make(5, flush.slice(0, 5));
  const top = straightTop(new Set(sorted.map(hi)));
  if (top) {
    const best = straightCards(sorted, top);
    return { ...make(4, best), score: scoreOf(4, [top]) };
  }
  if (g0![1].length === 3) return make(3, [...g0![1], ...kickers(g0![1], 2)]);
  if (g0![1].length === 2 && g1 && g1[1].length === 2) {
    const two = [...g0![1], ...g1[1]];
    return make(2, [...two, ...kickers(two, 1)]);
  }
  if (g0![1].length === 2) return make(1, [...g0![1], ...kickers(g0![1], 3)]);
  return make(0, sorted.slice(0, 5));
}

// --- deck --------------------------------------------------------------------------------

export function pokerMessage(drandRandomness: string, handId: number): string {
  return `${drandRandomness}-${handId}`;
}

/** The shuffled deck of a hand: 52 card indexes (0–51). */
export async function pokerDeck(serverSeed: string, drandRandomness: string, handId: number): Promise<number[]> {
  const msg = pokerMessage(drandRandomness, handId);
  let pool: number[] = [];
  let k = 0;
  const next = async () => {
    if (pool.length === 0) {
      const hash = await hmacSha256Hex(serverSeed, `${msg}:${k++}`);
      pool = Array.from({ length: 8 }, (_, j) => parseInt(hash.slice(j * 8, j * 8 + 8), 16));
    }
    return pool.shift()!;
  };
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const n = i + 1;
    const limit = 2 ** 32 - (2 ** 32 % n);
    let x = await next();
    while (x >= limit) x = await next();
    const j = x % n;
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  return deck;
}

/**
 * Where the cards of a hand come from: `players` players in dealing order (left of the button first)
 * get deck[r·players + i] in round r; then burn, flop, burn, turn, burn, river.
 */
export function pokerDeal(deck: number[], players: number): { hole: Card[][]; board: Card[] } {
  const hole = Array.from({ length: players }, (_, i) => [cardFromIndex(deck[i]!), cardFromIndex(deck[players + i]!)]);
  const b = 2 * players;
  const board = [b + 1, b + 2, b + 3, b + 5, b + 7].map((i) => cardFromIndex(deck[i]!));
  return { hole, board };
}

// --- one hand: betting rules ---------------------------------------------------------------

export interface PkPlayer {
  seat: number;
  /** Chips behind. */
  stack: number;
  /** Put in during this betting round. */
  street: number;
  /** Put in during the whole hand. */
  total: number;
  folded: boolean;
  allIn: boolean;
  /** Acted in this betting round. */
  acted: boolean;
  /** Number of full raises in this round when the player last acted. */
  raiseSeen: number;
}

export type PkStreet = 0 | 1 | 2 | 3;

export interface PkHand {
  /** Players dealt in, in dealing order (left of the button first). */
  players: PkPlayer[];
  seatCount: number;
  button: number;
  sbSeat: number;
  bbSeat: number;
  bigBlind: number;
  street: PkStreet;
  /** Highest `street` of anyone. */
  currentBet: number;
  /** Size of the last full raise (at least the big blind). */
  minRaise: number;
  /** Full raises (and the opening bet) in this round. */
  fullRaises: number;
  /** Seat on turn, null when the betting round is over. */
  toAct: number | null;
}

export type PkAction = { type: PokerActionType; to?: number };

/** Seats clockwise starting after `from`. */
function clockwise(seatCount: number, from: number): number[] {
  return Array.from({ length: seatCount }, (_, i) => (from + 1 + i) % seatCount);
}

const live = (p: PkPlayer) => !p.folded;
const canAct = (p: PkPlayer) => !p.folded && !p.allIn;

function put(p: PkPlayer, amount: number) {
  const a = Math.min(amount, p.stack);
  p.stack -= a;
  p.street += a;
  p.total += a;
  if (p.stack === 0) p.allIn = true;
  return a;
}

/**
 * Starts a hand: `seats` = seats dealt in (with their stacks), `button` must be one of them.
 * Posts the blinds and sets the first player to act.
 */
export function pkStart(seats: { seat: number; stack: number }[], seatCount: number, button: number, smallBlind: number, bigBlind: number): PkHand {
  if (seats.length < 2) throw new Error('need 2 players');
  const order = clockwise(seatCount, button);
  const players: PkPlayer[] = order
    .map((s) => seats.find((x) => x.seat === s))
    .filter((x): x is { seat: number; stack: number } => !!x)
    .map((x) => ({ seat: x.seat, stack: x.stack, street: 0, total: 0, folded: false, allIn: false, acted: false, raiseSeen: 0 }));
  if (!players.some((p) => p.seat === button)) throw new Error('button must be dealt in');
  // Heads-up: the button posts the small blind.
  const sb = players.length === 2 ? players.find((p) => p.seat === button)! : players[0]!;
  const bb = players.length === 2 ? players.find((p) => p.seat !== button)! : players[1]!;
  put(sb, smallBlind);
  put(bb, bigBlind);
  const h: PkHand = {
    players,
    seatCount,
    button,
    sbSeat: sb.seat,
    bbSeat: bb.seat,
    bigBlind,
    street: 0,
    currentBet: bigBlind,
    minRaise: bigBlind,
    fullRaises: 0,
    toAct: null,
  };
  h.toAct = nextToAct(h, bb.seat);
  return h;
}

const player = (h: PkHand, seat: number) => h.players.find((p) => p.seat === seat);

function needsAction(h: PkHand, p: PkPlayer): boolean {
  return canAct(p) && (!p.acted || p.street < h.currentBet);
}

/** True when nobody can or has to act anymore in this round. */
function roundOver(h: PkHand): boolean {
  if (h.players.filter(live).length <= 1) return true;
  const actors = h.players.filter(canAct);
  // Alone against all-ins with nothing to call: nothing left to bet against. What counts is what the others
  // really put in – a big blind that is all-in for less does not have to be called up to the full blind.
  const [last] = actors;
  if (!last) return true;
  if (actors.length === 1 && h.players.every((p) => p === last || !live(p) || p.street <= last.street)) return true;
  return !h.players.some((p) => needsAction(h, p));
}

function nextToAct(h: PkHand, after: number): number | null {
  if (roundOver(h)) return null;
  for (const s of clockwise(h.seatCount, after)) {
    const p = player(h, s);
    if (p && needsAction(h, p)) return s;
  }
  return null;
}

export function pkOptions(h: PkHand): PokerOptions | null {
  const p = h.toAct === null ? undefined : player(h, h.toAct);
  if (!p) return null;
  const toCall = Math.min(p.stack, Math.max(0, h.currentBet - p.street));
  const maxTo = p.street + p.stack;
  const reopened = !p.acted || p.raiseSeen < h.fullRaises;
  const canRaise = reopened && maxTo > h.currentBet;
  return { toCall, canCheck: p.street >= h.currentBet, canRaise, minTo: Math.min(maxTo, h.currentBet + h.minRaise), maxTo };
}

/**
 * Applies the action of the player on turn. Returns what happened (move + chips put in), or an error text.
 * Afterwards `toAct` is the next player, or null when the betting round is over.
 */
export function pkAct(h: PkHand, seat: number, action: PkAction): { move: PokerMove; amount: number } | { error: string } {
  const p = player(h, seat);
  const o = pkOptions(h);
  if (!p || h.toAct !== seat || !o) return { error: 'Teď nejsi na tahu.' };
  let move: PokerMove;
  let amount = 0;
  let type = action.type;
  if (type === 'allin') type = o.canRaise ? 'raise' : o.canCheck ? 'check' : 'call';
  const to = action.type === 'allin' ? o.maxTo : Math.floor(Number(action.to));

  switch (type) {
    case 'fold':
      p.folded = true;
      move = 'fold';
      break;
    case 'check':
      if (!o.canCheck) return { error: 'Nemůžeš checkovat, musíš dorovnat nebo složit.' };
      move = 'check';
      break;
    case 'call':
      if (o.canCheck) return { error: 'Není co dorovnávat.' };
      amount = put(p, o.toCall);
      move = p.allIn ? 'allin' : 'call';
      break;
    case 'raise': {
      if (!o.canRaise) return { error: 'Navýšit teď nemůžeš.' };
      if (!Number.isSafeInteger(to) || to > o.maxTo) return { error: 'Na to nemáš dost žetonů.' };
      if (to < o.minTo) return { error: 'Navýšení je moc malé.' };
      const raise = to - h.currentBet;
      const opening = h.currentBet === 0;
      amount = put(p, to - p.street);
      if (raise >= h.minRaise) {
        h.minRaise = raise;
        h.fullRaises++;
      }
      h.currentBet = to;
      move = p.allIn ? 'allin' : opening ? 'bet' : 'raise';
      break;
    }
    default:
      return { error: 'Neznámá akce.' };
  }
  p.acted = true;
  p.raiseSeen = h.fullRaises;
  h.toAct = nextToAct(h, seat);
  return { move, amount };
}

/** The action for a player whose time ran out: check when free, otherwise fold. */
export function pkTimeout(h: PkHand): PkAction {
  return pkOptions(h)?.canCheck ? { type: 'check' } : { type: 'fold' };
}

/** Only one player has not folded. */
export const pkWonByFold = (h: PkHand) => h.players.filter(live).length === 1;

/** No more betting in the hand (at most one player can still act): deal the rest and show down. */
export const pkRunout = (h: PkHand) => h.players.filter(canAct).length <= 1;

/**
 * Ends the betting round: returns the uncalled part of the biggest bet (returned to its owner),
 * resets the round and, unless the hand is over, moves to the next street.
 */
export function pkEndRound(h: PkHand): { returned: { seat: number; amount: number } | null } {
  const byStreet = [...h.players].sort((a, b) => b.street - a.street);
  const [top, second] = byStreet;
  let returned: { seat: number; amount: number } | null = null;
  if (top && top.street > (second?.street ?? 0)) {
    const amount = top.street - (second?.street ?? 0);
    top.street -= amount;
    top.total -= amount;
    top.stack += amount;
    if (top.stack > 0) top.allIn = false;
    returned = { seat: top.seat, amount };
  }
  for (const p of h.players) {
    p.street = 0;
    p.acted = false;
    p.raiseSeen = 0;
  }
  h.currentBet = 0;
  h.minRaise = h.bigBlind;
  h.fullRaises = 0;
  h.toAct = null;
  return { returned };
}

/** Starts the next street (after `pkEndRound`). */
export function pkNextStreet(h: PkHand) {
  if (h.street >= 3) throw new Error('no street after the river');
  h.street = (h.street + 1) as PkStreet;
  h.toAct = nextToAct(h, h.button);
}

/** Pots from what everyone put in (main pot first). Bets of the running round count too. */
export function pkPots(h: PkHand): { amount: number; seats: number[] }[] {
  const left = new Map(h.players.map((p) => [p.seat, p.total]));
  const pots: { amount: number; seats: number[] }[] = [];
  for (;;) {
    const contenders = h.players.filter((p) => live(p) && left.get(p.seat)! > 0);
    if (!contenders.length) break;
    const level = Math.min(...contenders.map((p) => left.get(p.seat)!));
    let amount = 0;
    for (const [seat, v] of left) {
      const a = Math.min(v, level);
      amount += a;
      left.set(seat, v - a);
    }
    const seats = contenders.map((p) => p.seat);
    const last = pots.at(-1);
    // Same contenders as the pot before (a folded player's extra chips): one pot.
    if (last && last.seats.length === seats.length && last.seats.every((s, i) => s === seats[i])) last.amount += amount;
    else pots.push({ amount, seats });
  }
  // Chips of folded players above everyone still in (cannot happen in a normal hand) go to the last pot.
  const rest = [...left.values()].reduce((s, v) => s + v, 0);
  if (rest > 0) {
    if (pots.length) pots.at(-1)!.amount += rest;
    else pots.push({ amount: rest, seats: h.players.filter(live).map((p) => p.seat) });
  }
  return pots;
}

/** Collected pots without the bets of the running round (for the table view). */
export function pkCollected(h: PkHand): { amount: number; seats: number[] }[] {
  const copy: PkHand = { ...h, players: h.players.map((p) => ({ ...p, total: p.total - p.street })) };
  return pkPots(copy).filter((p) => p.amount > 0);
}

export interface PkResult {
  pots: PokerPot[];
  /** Seat → chips won. */
  won: Map<number, number>;
  /** Seat → evaluation (only players who showed down). */
  evals: Map<number, PokerEval>;
}

/**
 * Splits the pots. `cards` = hole cards by seat, `board` = the five community cards (or fewer when
 * the hand was won by everyone else folding). Odd chips go to the first winners left of the button.
 */
export function pkSettle(h: PkHand, cards: Map<number, Card[]>, board: Card[]): PkResult {
  const won = new Map<number, number>();
  const evals = new Map<number, PokerEval>();
  const showdown = !pkWonByFold(h);
  if (showdown) for (const p of h.players.filter(live)) evals.set(p.seat, evaluatePoker([...cards.get(p.seat)!, ...board]));
  const order = h.players.map((p) => p.seat); // left of the button first
  const pots: PokerPot[] = pkPots(h).map((pot) => {
    let winners: number[];
    if (pot.seats.length === 1 || !showdown) winners = pot.seats.length === 1 ? pot.seats : [h.players.find(live)!.seat];
    else {
      const best = Math.max(...pot.seats.map((s) => evals.get(s)!.score));
      winners = pot.seats.filter((s) => evals.get(s)!.score === best);
    }
    winners.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const share = Math.floor(pot.amount / winners.length);
    let odd = pot.amount - share * winners.length;
    for (const s of winners) {
      const extra = odd > 0 ? 1 : 0;
      odd -= extra;
      won.set(s, (won.get(s) ?? 0) + share + extra);
    }
    return { amount: pot.amount, seats: pot.seats, winners };
  });
  return { pots, won, evals };
}

/** An empty seat of the table view. */
export const pokerEmptySeat = (index: number): PokerSeatView => ({
  index,
  user: null,
  stack: 0,
  bet: 0,
  inHand: false,
  folded: false,
  allIn: false,
  hasCards: false,
  cards: null,
  handName: null,
  best: null,
  won: 0,
  sittingOut: false,
  away: false,
  leaving: false,
  last: null,
});
