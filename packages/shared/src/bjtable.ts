/**
 * Blackjack table: one shared table with 3 seats, played in rounds against the dealer.
 *
 * - A player may take at most 2 seats. A round starts with the first bet; from then on the others
 *   have 10 s to bet. Only seats with a bet take part in the round.
 * - Same rules as single-player blackjack: infinite deck, blackjack pays 3:2, insurance 2:1 (offered
 *   when the dealer shows an ace), dealer peeks for blackjack and stands on all 17s, double on the
 *   first two cards, one split of equal ranks, split aces get one card. No side bets.
 * - Every decision has a 10 s timer; when it runs out the hand stands.
 *
 * Provably fair like crash: the server seed comes from the blackjack hash chain (its hash is public
 * when the round opens) and the public seed is a drand beacon published only after betting closes.
 *
 *   card n = floor(f(n) × 52), f(n) are floats from HMAC_SHA256(serverSeed, `${drandRandomness}-${roundId}:${i}`)
 *
 * Cards are used in the order they hit the table: seats left to right, dealer up card, seats again,
 * dealer hole card, then every draw in the order it happens.
 */
import { cardSequence, handValue, isBlackjack, sameRank, type BjResult, type Card } from './blackjack';

export const BJT_SEATS = 3;
/** One player can play this many seats (hands) at once. */
export const BJT_MAX_SEATS = 2;
/** A seated player who doesn't bet in this many played rounds in a row is stood up. */
export const BJT_IDLE_ROUNDS = 3;

export const BJT_TIMING = {
  /** Betting window, starts with the first bet of the round. */
  bettingMs: 10_000,
  insuranceMs: 10_000,
  /** Time for every decision; then the hand stands automatically. */
  decisionMs: 10_000,
  /** Pause between dealt cards. */
  dealStepMs: 420,
  /** Pause before the hole card is revealed / between dealer draws. */
  dealerStepMs: 750,
  /** How long the results stay on the table. */
  resultMs: 5_000,
  /** A disconnected player keeps the seat this long. */
  awayMs: 20_000,
} as const;

/**
 * idle      – no round; seated players can bet, the first bet opens the round
 * betting   – 10 s window for bets
 * locked    – bets closed, waiting for the drand beacon
 * dealing   – cards are being dealt
 * insurance – dealer shows an ace, players decide about insurance
 * playing   – seats play their hands one by one
 * dealer    – dealer reveals and draws
 * settled   – results are on the table
 */
export type BjtPhase = 'idle' | 'betting' | 'locked' | 'dealing' | 'insurance' | 'playing' | 'dealer' | 'settled';

export type BjtAction = 'hit' | 'stand' | 'double' | 'split';

/** What a seat did last (shown to everyone at the table for a moment). */
export type BjtMove = BjtAction | 'bet' | 'insurance' | 'noInsurance' | 'timeout';

export interface BjtHand {
  cards: Card[];
  /** Stake of this hand (doubled hands carry 2× the base bet). */
  bet: number;
  doubled: boolean;
  /** The hand came from a split (21 on two cards is then not a blackjack). */
  split: boolean;
  /** Hands from split aces get exactly one card. */
  splitAces: boolean;
  done: boolean;
  result?: BjResult;
  payout?: number;
}

export interface BjtSeat {
  index: number;
  user: { id: string; name: string; avatar: string | null } | null;
  /** Base bet in the current round, 0 = not playing this round. */
  bet: number;
  hands: BjtHand[];
  insurance: 'none' | 'offered' | 'taken' | 'declined';
  insuranceBet: number;
  insurancePayout: number;
  /** Everything paid back for this seat, known once the round is settled. */
  payout: number | null;
  /** The player leaves the seat when the round ends. */
  leaving: boolean;
  /** The player is disconnected. */
  away: boolean;
  last: { move: BjtMove; at: number } | null;
}

export interface BjtView {
  roundId: number | null;
  phase: BjtPhase;
  /** Hash of the round's server seed (public from the first bet). */
  seedHash: string | null;
  drandRound: number | null;
  /** Server time (ms) when the running timer (bets, insurance, decision) ends. */
  deadline: number | null;
  /** Full length of the running timer (ms). */
  timerMs: number | null;
  /** The hole card is `null` until it is revealed. */
  dealer: (Card | null)[];
  seats: BjtSeat[];
  /** Hand that is being played. */
  turn: { seat: number; hand: number } | null;
  /** Revealed after the round. */
  serverSeed: string | null;
  /** Last finished round (for the fairness link). */
  lastRoundId: number | null;
}

export interface BjtState {
  table: BjtView;
  serverTime: number;
}

export interface BjtVerify {
  id: number;
  serverSeed: string;
  seedHash: string;
  drandRound: number;
  drandRandomness: string;
  chainId: number;
  chainIndex: number;
  drawn: number;
  cards: Card[];
  dealer: Card[];
  seats: { seat: number; user: string; bet: number; totalBet: number; insurance: number; payout: number; hands: BjtHand[] }[];
  /** When the last bet of the round was placed (the drand round must come out after it). */
  lastBetAt: string;
  finishedAt: string;
}

export function bjtMessage(drandRandomness: string, roundId: number): string {
  return `${drandRandomness}-${roundId}`;
}

/** Card indexes 0–51 for the first `count` draws of a table round. */
export function bjtCardSequence(serverSeed: string, drandRandomness: string, roundId: number, count: number): Promise<number[]> {
  return cardSequence(serverSeed, bjtMessage(drandRandomness, roundId), count);
}

/**
 * The cards of a finished table round in the order they were drawn, rebuilt from where they ended up
 * (`seats` = the seats that played, left to right): the first card of every seat, the dealer's up card,
 * the second card of every seat, the hole card; then seat after seat, hand after hand, every card the
 * hand got during play (a split hand gets its second card when it comes up); then the dealer's draws.
 * `null` when the cards cannot come from a round.
 */
export function bjtDealtCards(seats: { hands: { cards: Card[] }[] }[], dealer: Card[]): Card[] | null {
  if (dealer.length < 2) return null;
  const firsts: Card[] = [];
  const seconds: Card[] = [];
  const played: Card[] = [];
  for (const { hands } of seats) {
    const [h0, h1] = hands;
    if (!h0 || hands.length > 2 || h0.cards.length < 2 || (h1 && h1.cards.length < 2)) return null;
    // After a split the two dealt cards are the first cards of the two hands.
    firsts.push(h0.cards[0]!);
    seconds.push(h1 ? h1.cards[0]! : h0.cards[1]!);
    if (h1) played.push(...h0.cards.slice(1), ...h1.cards.slice(1));
    else played.push(...h0.cards.slice(2));
  }
  if (!firsts.length) return null;
  return [...firsts, dealer[0]!, ...seconds, dealer[1]!, ...played, ...dealer.slice(2)];
}

export const bjtTotal = (cards: Card[]) => handValue(cards).total;

/** Two-card 21 that did not come from a split. */
export const isNatural = (h: Pick<BjtHand, 'cards' | 'split'>) => !h.split && isBlackjack(h.cards);

export function bjtActions(hand: BjtHand | undefined, handCount: number): Record<BjtAction, boolean> {
  const open = !!hand && !hand.done && bjtTotal(hand.cards) < 21;
  const two = open && hand!.cards.length === 2;
  return {
    hit: open,
    stand: open,
    double: two && !hand!.splitAces,
    split: two && handCount === 1 && sameRank(hand!.cards[0]!, hand!.cards[1]!),
  };
}

/** Result and payout (stake included) of a finished hand against the dealer's final cards. */
export function bjtSettleHand(hand: BjtHand, dealer: Card[]): { result: BjResult; payout: number } {
  const t = bjtTotal(hand.cards);
  const d = bjtTotal(dealer);
  const dealerBj = isBlackjack(dealer);
  if (isNatural(hand)) return dealerBj ? { result: 'push', payout: hand.bet } : { result: 'blackjack', payout: hand.bet + Math.floor(hand.bet * 1.5) };
  if (t > 21) return { result: 'bust', payout: 0 };
  if (dealerBj) return { result: 'lose', payout: 0 };
  if (d > 21 || t > d) return { result: 'win', payout: hand.bet * 2 };
  if (t === d) return { result: 'push', payout: hand.bet };
  return { result: 'lose', payout: 0 };
}

/** Insurance costs half the base bet (rounded down to whole hundredths). */
export const bjtInsuranceCost = (bet: number) => Math.floor(bet / 2);

export function emptySeat(index: number): BjtSeat {
  return { index, user: null, bet: 0, hands: [], insurance: 'none', insuranceBet: 0, insurancePayout: 0, payout: null, leaving: false, away: false, last: null };
}
