import type { Color } from './constants';
import type { MinesGame, MinesState, MinesVerify } from './mines';
import type { BjAction, BjResponse, BjState, BjVerify } from './blackjack';
import type { PlinkoResponse, PlinkoRisk, PlinkoVerify } from './plinko';
import type { DiceResponse, DiceSide, DiceVerify } from './dice';
import type { CrashBetView, CrashEnd, CrashRoundView, CrashState, CrashVerify } from './crash';
import type { BjtAction, BjtState, BjtVerify, BjtView } from './bjtable';
import type { PokerActionType, PokerConfig, PokerHole, PokerRoom, PokerState, PokerVerify, PokerView } from './poker';

export type UserRole = 'player' | 'admin';
export type UserStatus = 'pending' | 'active' | 'banned';

/**
 * waiting  – nobody has bet yet, the wheel is idle
 * betting  – countdown is running
 * locked   – bets closed, waiting for the drand beacon
 * rolling  – result known, wheel is spinning
 * finished – result shown, payouts done
 */
export type RoundPhase = 'waiting' | 'betting' | 'locked' | 'rolling' | 'finished';

export interface PublicUser {
  id: string;
  name: string;
  avatar: string | null;
}

export interface BetView {
  id: number;
  roundId: number;
  user: PublicUser;
  color: Color;
  amount: number;
}

export interface RollInfo {
  number: number;
  color: Color;
  offset: number;
  /** Server time (ms) when the animation starts. */
  startAt: number;
  duration: number;
}

export interface RoundView {
  id: number;
  phase: RoundPhase;
  seedHash: string;
  drandRound: number | null;
  bettingEndsAt: number | null;
  bets: BetView[];
  roll: RollInfo | null;
}

export interface HistoryItem {
  id: number;
  number: number;
  color: Color;
}

export interface FinishedRound extends HistoryItem {
  serverSeed: string;
  seedHash: string;
  drandRound: number;
  drandRandomness: string;
  chainId: number;
  chainIndex: number;
  finishedAt: string;
}

export interface Me {
  id: string;
  name: string;
  avatar: string | null;
  role: UserRole;
  status: UserStatus;
  balance: number;
  /** Kč – only an admin can add them, playable only against other players (poker). */
  balanceCzk: number;
}

export interface ChatMessage {
  id: number;
  user: PublicUser;
  body: string;
  /** ms since epoch */
  createdAt: number;
}

/** Chat messages are kept for this long. */
export const CHAT_TTL_MS = 12 * 60 * 60 * 1000;
export const CHAT_MAX_LENGTH = 300;

export interface AllowlistEntry {
  discordId: string;
  role: UserRole;
  note: string | null;
  createdAt: string;
}

export interface GameState {
  round: RoundView;
  history: HistoryItem[];
  online: number;
  serverTime: number;
  me: Me;
  chat: ChatMessage[];
}

export interface LedgerItem {
  id: number;
  delta: number;
  balanceAfter: number;
  reason: 'deposit' | 'bet' | 'payout' | 'refund' | 'admin' | 'buyin' | 'cashout';
  currency: 'martin' | 'czk';
  ref: string | null;
  createdAt: string;
}

export interface MyStats {
  bets: number;
  wagered: number;
  won: number;
  biggestWin: number;
  deposited: number;
}

export interface DepositLimit {
  remaining: number;
  /** When more of the limit frees up (ISO), null when the full limit is available. */
  nextAt: string | null;
}

export interface FairRound extends FinishedRound {
  bets: { user: string; color: Color; amount: number; payout: number }[];
}

export interface ChainInfo {
  id: number;
  game: 'roulette' | 'crash' | 'blackjack' | 'poker';
  /** Poker: the room the chain belongs to (null for other games and for old poker hands). */
  room: string | null;
  length: number;
  used: number;
  terminalHash: string;
  createdAt: string;
}

export interface AdminUser {
  id: string;
  name: string;
  avatar: string | null;
  discordId: string | null;
  role: UserRole;
  status: UserStatus;
  balance: number;
  balanceCzk: number;
  createdAt: string;
  online: boolean;
}

export type Ack<T> = { ok: true; data: T } | { ok: false; error: string };
export type AckFn<T> = (res: Ack<T>) => void;

export interface ServerToClient {
  state: (s: GameState) => void;
  'round:new': (r: RoundView) => void;
  'round:betting': (r: { id: number; bettingEndsAt: number; drandRound: number }) => void;
  'round:waiting': (r: { id: number }) => void;
  'round:locked': (r: { id: number }) => void;
  'round:bet': (b: BetView) => void;
  'round:rolling': (r: { id: number; roll: RollInfo }) => void;
  'round:finished': (r: { round: FinishedRound; winners: { userId: string; payout: number }[] }) => void;
  balance: (balance: number) => void;
  online: (n: number) => void;
  notice: (msg: string) => void;
  'chat:message': (m: ChatMessage) => void;
  /** Crash events go only to sockets that joined the crash room (`crash:join`). */
  'crash:round': (r: CrashRoundView) => void;
  'crash:bet': (b: CrashBetView) => void;
  'crash:locked': (r: { id: number }) => void;
  'crash:run': (r: { id: number; startAt: number }) => void;
  'crash:cashout': (r: { roundId: number; betId: number; userId: string; cashout: number; payout: number }) => void;
  'crash:end': (r: CrashEnd) => void;
  'crash:idle': () => void;
  /** Blackjack table: the whole table after every change, only to sockets that joined (`bjt:join`). */
  'bjt:table': (t: BjtView) => void;
  /** Kč balance (only for the player). */
  balanceCzk: (balance: number) => void;
  /** Poker: public table view, only to sockets that joined the room (`poker:join`). */
  'poker:table': (t: PokerView) => void;
  /** Poker: my hole cards (only to the player). */
  'poker:hole': (h: PokerHole) => void;
  'poker:chat': (m: { tableId: number; message: ChatMessage }) => void;
  /** Poker lobby: all rooms, only to sockets in the lobby (`poker:lobby`). */
  'poker:rooms': (rooms: PokerRoom[]) => void;
}

export interface ClientToServer {
  time: (cb: (serverTime: number) => void) => void;
  bet: (p: { color: Color; amount: number }, cb: AckFn<{ balance: number }>) => void;
  deposit: (p: { amount: number }, cb: AckFn<{ balance: number; limit: DepositLimit }>) => void;
  'deposit:limit': (cb: AckFn<DepositLimit>) => void;
  ledger: (p: { before?: number }, cb: AckFn<LedgerItem[]>) => void;
  stats: (cb: AckFn<MyStats>) => void;
  'fair:round': (p: { id: number }, cb: AckFn<FairRound>) => void;
  'fair:chains': (cb: AckFn<ChainInfo[]>) => void;
  'admin:users': (cb: AckFn<AdminUser[]>) => void;
  'chat:send': (p: { body: string }, cb: AckFn<ChatMessage>) => void;
  'mines:state': (cb: AckFn<MinesState>) => void;
  'mines:start': (p: { bet: number; tiles: number; mines: number; clientSeed: string }, cb: AckFn<{ game: MinesGame; balance: number }>) => void;
  'mines:reveal': (p: { tile: number }, cb: AckFn<{ game: MinesGame; balance?: number; nextSeedHash?: string }>) => void;
  'mines:cashout': (cb: AckFn<{ game: MinesGame; balance: number; nextSeedHash: string }>) => void;
  'mines:verify': (p: { id: number }, cb: AckFn<MinesVerify>) => void;
  'bj:state': (cb: AckFn<BjState>) => void;
  'bj:start': (p: { bet: number; clientSeed: string }, cb: AckFn<BjResponse>) => void;
  'bj:action': (p: { action: BjAction }, cb: AckFn<BjResponse>) => void;
  'bj:verify': (p: { id: number }, cb: AckFn<BjVerify>) => void;
  'plinko:state': (cb: AckFn<{ nextSeedHash: string }>) => void;
  'plinko:drop': (p: { bet: number; risk: PlinkoRisk; rows: number; clientSeed: string }, cb: AckFn<PlinkoResponse>) => void;
  'plinko:verify': (p: { id: number }, cb: AckFn<PlinkoVerify>) => void;
  'dice:state': (cb: AckFn<{ nextSeedHash: string }>) => void;
  'dice:bet': (p: { bet: number; side: DiceSide; target: number; clientSeed: string }, cb: AckFn<DiceResponse>) => void;
  'dice:verify': (p: { id: number }, cb: AckFn<DiceVerify>) => void;
  'crash:join': (cb: AckFn<CrashState>) => void;
  'crash:leave': () => void;
  'crash:bet': (p: { amount: number; auto: number | null }, cb: AckFn<{ balance: number; bet: CrashBetView }>) => void;
  'crash:cashout': (cb: AckFn<{ balance: number; cashout: number; payout: number }>) => void;
  'crash:verify': (p: { id: number }, cb: AckFn<CrashVerify>) => void;
  'bjt:join': (cb: AckFn<BjtState>) => void;
  'bjt:leave': () => void;
  'bjt:sit': (p: { seat: number }, cb: AckFn<null>) => void;
  'bjt:unseat': (p: { seat: number }, cb: AckFn<null>) => void;
  'bjt:bet': (p: { seat: number; amount: number }, cb: AckFn<{ balance: number }>) => void;
  /** `deadline`: the one the player saw, so a late click never counts as the next decision. */
  'bjt:action': (p: { seat: number; action: BjtAction; deadline?: number | null }, cb: AckFn<{ balance?: number }>) => void;
  'bjt:insurance': (p: { seat: number; take: boolean }, cb: AckFn<{ balance?: number }>) => void;
  'bjt:verify': (p: { id: number }, cb: AckFn<BjtVerify>) => void;
  'poker:lobby': (cb: AckFn<PokerRoom[]>) => void;
  'poker:lobby:leave': () => void;
  'poker:join': (p: { tableId: number }, cb: AckFn<PokerState>) => void;
  'poker:leave': (p: { tableId: number }) => void;
  'poker:sit': (p: { tableId: number; seat: number; buyIn: number }, cb: AckFn<{ balance: number }>) => void;
  'poker:stand': (p: { tableId: number }, cb: AckFn<null>) => void;
  'poker:topup': (p: { tableId: number; amount: number }, cb: AckFn<{ balance: number }>) => void;
  'poker:sitout': (p: { tableId: number; out: boolean }, cb: AckFn<null>) => void;
  /** `deadline`: the one the player saw, so a late click never counts as the next decision. */
  'poker:act': (p: { tableId: number; action: PokerActionType; to?: number; deadline?: number | null }, cb: AckFn<null>) => void;
  'poker:chat': (p: { tableId: number; body: string }, cb: AckFn<ChatMessage>) => void;
  'poker:verify': (p: { id: number }, cb: AckFn<PokerVerify>) => void;
  'poker:create': (p: PokerConfig, cb: AckFn<PokerRoom>) => void;
  'poker:close': (p: { tableId: number }, cb: AckFn<null>) => void;
  'admin:allowlist': (cb: AckFn<AllowlistEntry[]>) => void;
  'admin:allowlist:add': (p: { discordId: string; role?: UserRole; note?: string }, cb: AckFn<AllowlistEntry[]>) => void;
  'admin:allowlist:remove': (p: { discordId: string }, cb: AckFn<AllowlistEntry[]>) => void;
  'admin:update': (
    p: { userId: string; status?: UserStatus; role?: UserRole; grant?: number; grantCzk?: number },
    cb: AckFn<AdminUser>,
  ) => void;
}
