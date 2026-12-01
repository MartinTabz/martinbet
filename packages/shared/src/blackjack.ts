/**
 * Blackjack (single player vs dealer), RainBet/Stake style:
 * - infinite deck: every card is drawn independently from 52 cards,
 * - blackjack pays 3:2, insurance pays 2:1 (offered when the dealer shows an ace),
 * - dealer peeks for blackjack, stands on all 17s,
 * - double on any first two cards (not on split aces), one split of equal ranks, split aces get one card.
 *
 * Provably fair: card n of the game is floor(f(n) × 52), where f(n) are floats from
 * HMAC_SHA256(serverSeed, `${clientSeed}:${i}`) (8 per hash). Cards are used in the order they are dealt:
 * player, dealer up, player, dealer hole, then every draw in the order it happens.
 */
import { hmacSha256Hex } from './fair';

export type Suit = 's' | 'h' | 'd' | 'c';
export interface Card {
  /** 1 = A, 11 = J, 12 = Q, 13 = K */
  rank: number;
  suit: Suit;
}

const SUITS: Suit[] = ['s', 'h', 'd', 'c'];
export const cardFromIndex = (i: number): Card => ({ rank: (i % 13) + 1, suit: SUITS[Math.floor(i / 13)]! });
export const RANK_LABEL = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
export const SUIT_SYMBOL: Record<Suit, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
export const isRed = (c: Card) => c.suit === 'h' || c.suit === 'd';
export const cardLabel = (c: Card) => `${RANK_LABEL[c.rank]}${SUIT_SYMBOL[c.suit]}`;

/** Card indexes 0–51 for the first `count` draws of a game. */
export async function cardSequence(serverSeed: string, clientSeed: string, count: number): Promise<number[]> {
  const out: number[] = [];
  for (let i = 0; out.length < count; i++) {
    const hash = await hmacSha256Hex(serverSeed, `${clientSeed}:${i}`);
    for (let j = 0; j + 8 <= 64 && out.length < count; j += 8) out.push(Math.floor((parseInt(hash.slice(j, j + 8), 16) / 2 ** 32) * 52));
  }
  return out;
}

const value = (rank: number) => (rank === 1 ? 1 : Math.min(10, rank));

export function handValue(cards: Card[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += value(c.rank);
    if (c.rank === 1) aces++;
  }
  const soft = aces > 0 && total + 10 <= 21;
  return { total: soft ? total + 10 : total, soft };
}

export const isBlackjack = (cards: Card[]) => cards.length === 2 && handValue(cards).total === 21;
export const sameRank = (a: Card, b: Card) => a.rank === b.rank;
export const sameCards = (a: Card[], b: Card[]) => a.length === b.length && a.every((c, i) => c.rank === b[i]!.rank && c.suit === b[i]!.suit);

/**
 * The cards of a finished single-player game in the order they were drawn, rebuilt from where they
 * ended up: player, dealer up, player, dealer hole; after a split both hands get their second card
 * right away; then the draws of the first hand, of the second hand, and of the dealer.
 * `null` when the cards cannot come from a game.
 */
export function bjDealtCards(hands: { cards: Card[] }[], dealer: Card[]): Card[] | null {
  const [h0, h1] = hands;
  if (!h0 || hands.length > 2 || dealer.length < 2 || h0.cards.length < 2) return null;
  const [d0, d1, ...draws] = dealer as [Card, Card, ...Card[]];
  if (!h1) {
    const [p0, p1, ...rest] = h0.cards as [Card, Card, ...Card[]];
    return [p0, d0, p1, d1, ...rest, ...draws];
  }
  if (h1.cards.length < 2) return null;
  const [a0, a1, ...restA] = h0.cards as [Card, Card, ...Card[]];
  const [b0, b1, ...restB] = h1.cards as [Card, Card, ...Card[]];
  return [a0, d0, b0, d1, a1, b1, ...restA, ...restB, ...draws];
}

/** "7 / 17" for soft hands, "17" otherwise. */
export function handLabel(cards: Card[]): string {
  const { total, soft } = handValue(cards);
  return soft && total < 21 ? `${total - 10} / ${total}` : String(total);
}

export type BjResult = 'blackjack' | 'win' | 'push' | 'lose' | 'bust';

export interface BjHand {
  cards: Card[];
  /** Stake of this hand (doubled hands carry 2× the base bet). */
  bet: number;
  doubled: boolean;
  /** Hands from split aces get exactly one card. */
  splitAces: boolean;
  done: boolean;
  result?: BjResult;
  payout?: number;
}

export type BjPhase = 'insurance' | 'player' | 'finished';

export interface BjGame {
  id: number;
  phase: BjPhase;
  bet: number;
  hands: BjHand[];
  /** Index of the hand being played. */
  active: number;
  /** The hole card is `null` until it is revealed. */
  dealer: (Card | null)[];
  insurance: 'none' | 'offered' | 'taken' | 'declined';
  insuranceBet: number;
  insurancePayout: number;
  totalBet: number;
  payout: number;
  actions: { hit: boolean; stand: boolean; double: boolean; split: boolean; insurance: boolean };
  seedHash: string;
  clientSeed: string;
  serverSeed?: string;
  /** Number of cards drawn so far (for verification). */
  drawn: number;
}

/** One visible step of an action, so the client can animate cards in the right order. */
export type BjEvent =
  | { type: 'player'; hand: number; card: Card }
  | { type: 'dealer'; card: Card }
  | { type: 'hole' }
  | { type: 'reveal'; card: Card }
  | { type: 'split' };

export interface BjResponse {
  game: BjGame;
  events: BjEvent[];
  balance?: number;
  nextSeedHash?: string;
}

export interface BjState {
  game: BjGame | null;
  nextSeedHash: string;
}

export interface BjVerify {
  id: number;
  player: string;
  totalBet: number;
  payout: number;
  serverSeed: string;
  seedHash: string;
  clientSeed: string;
  drawn: number;
  cards: Card[];
  /** Final hands and dealer cards (to check them against `cards`). */
  hands: { cards: Card[] }[];
  dealer: Card[];
  finishedAt: string;
}

export type BjAction = 'hit' | 'stand' | 'double' | 'split' | 'insurance' | 'noInsurance';
