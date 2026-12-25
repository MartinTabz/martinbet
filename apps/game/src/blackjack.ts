/**
 * Blackjack. Like Mines, the running game lives in memory: a hit or stand that does not end the hand is
 * answered without touching the database.
 *
 * A move that touches money (double, split, insurance, the end of the hand) is worked out on a copy and
 * written in one statement together with the balance and the ledger. The game in memory follows only when
 * the write succeeded, so the cards, the stake and the payout can never disagree.
 */
import { createHash, randomBytes } from 'node:crypto';
import {
  MAX_BET,
  MIN_BET,
  cardFromIndex,
  cardSequence,
  handValue,
  isBlackjack,
  sameRank,
  type BjAction,
  type BjEvent,
  type BjGame,
  type BjHand,
  type BjPhase,
  type BjResponse,
  type BjState,
  type BjVerify,
  type Card,
} from '@martinbet/shared';
import { sql } from './db';
import { UserError } from './errors';
import { toId } from './ids';
import { findWritten, retry } from './retry';

const DECK = 96; // far more cards than one game can use

interface Game {
  id: number;
  userId: string;
  bet: number;
  seed: string;
  seedHash: string;
  clientSeed: string;
  deck: number[];
  cursor: number;
  hands: BjHand[];
  active: number;
  dealer: Card[];
  holeShown: boolean;
  phase: BjPhase;
  insurance: BjGame['insurance'];
  insuranceBet: number;
  insurancePayout: number;
  totalBet: number;
  payout: number;
  /** The last write failed and nobody knows if it went through: ask the database before the next move. */
  unsure: boolean;
  /**
   * A move that ended the hand but could not be written. The error gave it away (other moves are answered from
   * memory), so it stands: it is played again instead of whatever the player chooses next.
   */
  decided: unknown;
  /** The last move is not in the database yet. */
  dirty: boolean;
  /** Background writes, in order. */
  chain: Promise<unknown>;
  /** The latest write of a move that takes a stake or ends the hand. */
  saving: Promise<unknown> | null;
}

const games = new Map<string, Game>();
/** Players with a deal or a move on the way. */
const busy = new Set<string>();
const nextSeeds = new Map<string, { seed: string; hash: string }>();
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

function nextSeed(userId: string) {
  let s = nextSeeds.get(userId);
  if (!s) {
    const seed = randomBytes(32).toString('hex');
    s = { seed, hash: sha(seed) };
    nextSeeds.set(userId, s);
  }
  return s;
}

const draw = (g: Game): Card => cardFromIndex(g.deck[g.cursor++]!);
const total = (cards: Card[]) => handValue(cards).total;
const tenOrAce = (c: Card) => c.rank === 1 || c.rank >= 10;

type Snapshot = ReturnType<typeof snapshot>;

/** The part of a game that changes, as it is stored in the database. */
function snapshot(g: Game) {
  return {
    hands: g.hands,
    active: g.active,
    dealer: g.dealer,
    holeShown: g.holeShown,
    phase: g.phase,
    insurance: g.insurance,
    insuranceBet: g.insuranceBet,
    insurancePayout: g.insurancePayout,
    totalBet: g.totalBet,
    payout: g.payout,
    cursor: g.cursor,
  };
}

function view(g: Game): BjGame {
  const hand = g.hands[g.active];
  const playing = g.phase === 'player' && !!hand && !hand.done;
  const showHole = g.holeShown || g.phase === 'finished';
  return {
    id: g.id,
    phase: g.phase,
    bet: g.bet,
    hands: structuredClone(g.hands),
    active: g.active,
    dealer: showHole ? [...g.dealer] : [g.dealer[0]!, null],
    insurance: g.insurance,
    insuranceBet: g.insuranceBet,
    insurancePayout: g.insurancePayout,
    totalBet: g.totalBet,
    payout: g.payout,
    actions: {
      hit: playing,
      stand: playing,
      double: playing && hand.cards.length === 2 && !hand.splitAces,
      split: playing && g.hands.length === 1 && hand.cards.length === 2 && sameRank(hand.cards[0]!, hand.cards[1]!),
      insurance: g.phase === 'insurance',
    },
    seedHash: g.seedHash,
    clientSeed: g.clientSeed,
    ...(g.phase === 'finished' ? { serverSeed: g.seed } : {}),
    drawn: g.cursor,
  };
}

/** Stores the hand in the background. Writes that queued up behind a slow one are done by the first of them. */
function persist(g: Game) {
  g.dirty = true;
  g.chain = g.chain
    .then(async () => {
      if (!g.dirty) return;
      const state = JSON.stringify(snapshot(g));
      const stake = g.totalBet;
      // (The stake keeps an older hand from replacing a split or a double that `save` has written meanwhile.)
      await retry(
        () => sql`update public.blackjack_games set state = ${state}::text::jsonb
                  where id = ${g.id} and status = 'active' and total_bet = ${stake}`,
      );
      if (JSON.stringify(snapshot(g)) === state) g.dirty = false;
    })
    .catch((e) => console.error(`[bj] write for game ${g.id} failed`, e));
}

interface Row {
  id: number;
  user_id: string;
  bet: number;
  total_bet: number;
  server_seed: string;
  server_seed_hash: string;
  client_seed: string;
  state: Snapshot | string;
}

const parseState = (s: Snapshot | string) => (typeof s === 'string' ? (JSON.parse(s) as Snapshot) : s);

/**
 * Writes `next`, a move that takes an extra stake, ends the hand or both. Returns the new balance, or null
 * when nothing was written: too little money, or the stored game is not where `g` is.
 */
async function save(g: Game, next: Game): Promise<number | null> {
  const extra = next.totalBet - g.totalBet;
  const finished = next.phase === 'finished';
  const ref = 'blackjack:' + g.id;
  // The game row is locked first, so a repeated attempt waits for the previous one and then finds nothing to do.
  const [row] = await sql<{ balance: number }[]>`
    with g as (
      select id, user_id from public.blackjack_games
      where id = ${g.id} and status = 'active' and total_bet = ${g.totalBet} for update
    ), u as (
      update public.profiles p set balance = p.balance - ${extra}::bigint + ${next.payout}::bigint
      from g where p.id = g.user_id and p.balance >= ${extra}::bigint returning p.id, p.balance
    ), gm as (
      update public.blackjack_games b set state = ${JSON.stringify(snapshot(next))}::text::jsonb, total_bet = ${next.totalBet},
        payout = ${next.payout}, status = ${finished ? 'finished' : 'active'}, finished_at = case when ${finished}::boolean then now() end
      from g, u where b.id = g.id
    ), l as (
      insert into public.ledger (user_id, delta, balance_after, reason, ref)
      select id, -${extra}::bigint, balance - ${next.payout}::bigint, 'bet'::public.ledger_reason, ${ref} from u where ${extra}::bigint > 0
      union all
      select id, ${next.payout}::bigint, balance, 'payout'::public.ledger_reason, ${ref} from u where ${next.payout}::bigint > 0
    )
    select balance from u`;
  return row?.balance ?? null;
}

/** The game as the database has it. */
async function stored(g: Game) {
  const [r] = await retry(
    () => sql<{ status: 'active' | 'finished'; total_bet: number; state: Snapshot | string; balance: number }[]>`
      select g.status, g.total_bet, g.state, p.balance
      from public.blackjack_games g join public.profiles p on p.id = g.user_id where g.id = ${g.id}`,
  );
  if (!r) throw new Error(`blackjack game ${g.id} is gone`);
  return { status: r.status, totalBet: r.total_bet, balance: r.balance, state: parseState(r.state) };
}

/** Moves the game in memory to `s`; a finished game leaves the memory. */
function apply(g: Game, s: Snapshot) {
  Object.assign(g, s);
  if (g.phase === 'finished' && games.get(g.userId) === g) games.delete(g.userId);
}

const answer = (g: Game, events: BjEvent[], balance?: number): BjResponse => ({
  game: view(g),
  events,
  balance,
  ...(g.phase === 'finished' ? { nextSeedHash: nextSeed(g.userId).hash } : {}),
});

// --- game flow ---------------------------------------------------------------------

function settleHand(h: BjHand, dealerTotal: number, dealerBust: boolean) {
  const t = total(h.cards);
  if (t > 21) {
    h.result = 'bust';
    h.payout = 0;
  } else if (dealerBust || t > dealerTotal) {
    h.result = 'win';
    h.payout = h.bet * 2;
  } else if (t === dealerTotal) {
    h.result = 'push';
    h.payout = h.bet;
  } else {
    h.result = 'lose';
    h.payout = 0;
  }
}

/** Ends the round right after the deal (dealer or player blackjack). */
function endOnBlackjack(g: Game, events: BjEvent[]) {
  const h = g.hands[0]!;
  const dealerBj = isBlackjack(g.dealer);
  const playerBj = isBlackjack(h.cards);
  g.holeShown = true;
  events.push({ type: 'reveal', card: g.dealer[1]! });
  if (dealerBj && playerBj) {
    h.result = 'push';
    h.payout = h.bet;
  } else if (dealerBj) {
    h.result = 'lose';
    h.payout = 0;
  } else {
    h.result = 'blackjack';
    h.payout = h.bet + Math.floor(h.bet * 1.5);
  }
  h.done = true;
  g.phase = 'finished';
}

/** After the deal (or the insurance decision): peek for dealer blackjack, check player blackjack. */
function afterPeek(g: Game, events: BjEvent[]) {
  const up = g.dealer[0]!;
  if ((tenOrAce(up) && isBlackjack(g.dealer)) || isBlackjack(g.hands[0]!.cards)) {
    endOnBlackjack(g, events);
  } else {
    g.phase = 'player';
  }
}

/** Moves to the next unfinished hand, or lets the dealer play. */
function advance(g: Game, events: BjEvent[]) {
  for (let i = 0; i < g.hands.length; i++) {
    const h = g.hands[i]!;
    if (!h.done && total(h.cards) >= 21) h.done = true;
    if (!h.done) {
      g.active = i;
      return;
    }
  }
  // Dealer's turn.
  g.holeShown = true;
  events.push({ type: 'reveal', card: g.dealer[1]! });
  const live = g.hands.some((h) => total(h.cards) <= 21);
  if (live) {
    while (total(g.dealer) < 17) {
      const c = draw(g);
      g.dealer.push(c);
      events.push({ type: 'dealer', card: c });
    }
  }
  const dt = total(g.dealer);
  for (const h of g.hands) settleHand(h, dt, dt > 21);
  g.phase = 'finished';
}

const payoutOf = (g: Game) => g.hands.reduce((s, h) => s + (h.payout ?? 0), 0) + g.insurancePayout;

// --- public API ------------------------------------------------------------------------

export function state(userId: string): BjState {
  const g = games.get(userId);
  return { game: g ? view(g) : null, nextSeedHash: nextSeed(userId).hash };
}

export async function start(userId: string, p: { bet?: unknown; clientSeed?: unknown }): Promise<BjResponse> {
  const bet = Number(p.bet);
  if (!Number.isSafeInteger(bet) || bet < MIN_BET) throw new UserError('Minimální sázka je 1 Martin.');
  if (bet > MAX_BET) throw new UserError('Maximální sázka je 100 000 Martinů.');
  if (games.has(userId) || busy.has(userId)) throw new UserError('Už máš rozehranou hru.');
  const clientSeed = typeof p.clientSeed === 'string' && /^[\w-]{1,64}$/.test(p.clientSeed) ? p.clientSeed : randomBytes(12).toString('hex');
  busy.add(userId);
  try {
    return await deal(userId, bet, clientSeed);
  } finally {
    busy.delete(userId);
  }
}

async function deal(userId: string, bet: number, clientSeed: string): Promise<BjResponse> {
  const { seed, hash } = nextSeed(userId);
  nextSeeds.delete(userId);

  const g: Game = {
    id: 0,
    userId,
    bet,
    seed,
    seedHash: hash,
    clientSeed,
    deck: await cardSequence(seed, clientSeed, DECK),
    cursor: 0,
    hands: [{ cards: [], bet, doubled: false, splitAces: false, done: false }],
    active: 0,
    dealer: [],
    holeShown: false,
    phase: 'player',
    insurance: 'none',
    insuranceBet: 0,
    insurancePayout: 0,
    totalBet: bet,
    payout: 0,
    unsure: false,
    decided: null,
    dirty: false,
    chain: Promise.resolve(),
    saving: null,
  };

  // Deal: player, dealer up, player, dealer hole.
  const events: BjEvent[] = [];
  const hand = g.hands[0]!;
  let c = draw(g);
  hand.cards.push(c);
  events.push({ type: 'player', hand: 0, card: c });
  c = draw(g);
  g.dealer.push(c);
  events.push({ type: 'dealer', card: c });
  c = draw(g);
  hand.cards.push(c);
  events.push({ type: 'player', hand: 0, card: c });
  g.dealer.push(draw(g));
  events.push({ type: 'hole' });

  if (g.dealer[0]!.rank === 1) {
    g.phase = 'insurance';
    g.insurance = 'offered';
  } else {
    afterPeek(g, events);
  }

  // A blackjack on the deal ends the hand right away; it is stored finished and paid in the same statement.
  const finished = g.phase === 'finished';
  if (finished) g.payout = payoutOf(g);
  const [row] = await sql<{ id: number; balance: number }[]>`
    with u as (
      update public.profiles set balance = balance - ${bet}::bigint + ${g.payout}::bigint
      where id = ${userId} and status = 'active' and balance >= ${bet}::bigint returning id, balance
    ), gm as (
      insert into public.blackjack_games (user_id, bet, total_bet, server_seed, server_seed_hash, client_seed, state, payout, status, finished_at)
      select id, ${bet}, ${bet}, ${seed}, ${hash}, ${clientSeed}, ${JSON.stringify(snapshot(g))}::text::jsonb,
             ${g.payout}, ${finished ? 'finished' : 'active'}, case when ${finished}::boolean then now() end from u
      returning id
    ), l as (
      insert into public.ledger (user_id, delta, balance_after, reason, ref)
      select u.id, -${bet}::bigint, u.balance - ${g.payout}::bigint, 'bet'::public.ledger_reason, 'blackjack:' || gm.id from u, gm
      union all
      select u.id, ${g.payout}::bigint, u.balance, 'payout'::public.ledger_reason, 'blackjack:' || gm.id from u, gm where ${g.payout}::bigint > 0
    )
    select gm.id, u.balance from u, gm`.catch(async (e: { code?: string }) => {
    if (e.code === '23505') {
      // A game we do not know about, because its answer got lost. Bring it back so it can be finished.
      await load(userId);
      throw new UserError(games.has(userId) ? 'Už máš rozehranou hru.' : 'Předchozí hra se právě dopočítala, vsaď znovu.');
    }
    return findWritten(
      e,
      () => sql<{ id: number; balance: number }[]>`
        select g.id, p.balance from public.blackjack_games g join public.profiles p on p.id = g.user_id
        where g.user_id = ${userId} and g.server_seed = ${seed}`,
    );
  });
  if (!row) {
    nextSeeds.set(userId, { seed, hash }); // unused, keep the commitment
    throw new UserError('Nemáš dost Martinů.');
  }
  g.id = row.id;
  if (!finished) games.set(userId, g);
  return answer(g, events, row.balance);
}

export async function action(userId: string, raw: unknown): Promise<BjResponse> {
  const g = games.get(userId);
  if (!g) throw new UserError('Žádná rozehraná hra.');
  if (busy.has(userId)) throw new UserError('Chvilku…');
  busy.add(userId);
  try {
    if (g.unsure) {
      const now = await stored(g);
      g.unsure = false;
      if (now.status === 'finished' || now.totalBet !== g.totalBet) {
        // The move we could not confirm did go through: show where the game is instead of making another one.
        apply(g, now.state);
        return answer(g, [], now.balance);
      }
    }

    const next: Game = { ...g, ...structuredClone(snapshot(g)) };
    const events: BjEvent[] = [];
    move(next, g.decided ?? raw, events);
    if (next.phase === 'finished') next.payout = payoutOf(next);
    else if (next.totalBet === g.totalBet) {
      apply(g, snapshot(next));
      persist(g);
      return answer(g, events);
    }

    await g.chain;
    let balance: number | null;
    try {
      const saving = retry(() => save(g, next));
      g.saving = saving;
      balance = await saving;
      if (balance === null) {
        const now = await stored(g);
        if (now.status === 'active' && now.totalBet === g.totalBet) throw new UserError('Nemáš dost Martinů.');
        // An earlier attempt went through and only its answer got lost.
        apply(g, now.state);
        return answer(g, g.cursor === next.cursor && g.totalBet === next.totalBet ? events : [], now.balance);
      }
    } catch (e) {
      if (!(e instanceof UserError)) {
        g.unsure = true;
        // (A move with an extra stake always waits for the database, so its error gives nothing away.)
        if (next.totalBet === g.totalBet) g.decided ??= raw;
      }
      throw e;
    }
    apply(g, snapshot(next));
    return answer(g, events, balance);
  } finally {
    busy.delete(userId);
  }
}

/** Plays one move on `g` (a copy of the running game): the cards, the stakes and, at the end, the results. */
function move(g: Game, raw: unknown, events: BjEvent[]) {
  const can = view(g).actions;
  const hand = g.hands[g.active]!;
  switch (raw as BjAction) {
    case 'insurance':
    case 'noInsurance': {
      if (!can.insurance) throw new UserError('Pojištění teď nejde.');
      if (raw === 'insurance') {
        g.insuranceBet = Math.floor(g.bet / 2);
        g.totalBet += g.insuranceBet;
        g.insurance = 'taken';
        if (isBlackjack(g.dealer)) g.insurancePayout = g.insuranceBet * 3;
      } else {
        g.insurance = 'declined';
      }
      afterPeek(g, events);
      return;
    }
    case 'hit': {
      if (!can.hit) throw new UserError('Teď nemůžeš brát kartu.');
      const c = draw(g);
      hand.cards.push(c);
      events.push({ type: 'player', hand: g.active, card: c });
      if (total(hand.cards) >= 21) {
        hand.done = true;
        advance(g, events);
      }
      return;
    }
    case 'stand': {
      if (!can.stand) throw new UserError('Teď nemůžeš stát.');
      hand.done = true;
      advance(g, events);
      return;
    }
    case 'double': {
      if (!can.double) throw new UserError('Zdvojit jde jen na prvních dvou kartách.');
      g.totalBet += hand.bet;
      hand.bet *= 2;
      hand.doubled = true;
      const c = draw(g);
      hand.cards.push(c);
      events.push({ type: 'player', hand: g.active, card: c });
      hand.done = true;
      advance(g, events);
      return;
    }
    case 'split': {
      if (!can.split) throw new UserError('Rozdělit jde jen dvě stejné karty.');
      g.totalBet += hand.bet;
      const [a1, a2] = hand.cards as [Card, Card];
      const aces = a1.rank === 1;
      g.hands = [
        { cards: [a1], bet: hand.bet, doubled: false, splitAces: aces, done: false },
        { cards: [a2], bet: hand.bet, doubled: false, splitAces: aces, done: false },
      ];
      events.push({ type: 'split' });
      for (let i = 0; i < 2; i++) {
        const c = draw(g);
        g.hands[i]!.cards.push(c);
        events.push({ type: 'player', hand: i, card: c });
        if (aces) g.hands[i]!.done = true;
      }
      g.active = 0;
      advance(g, events);
      return;
    }
    default:
      throw new UserError('Neznámá akce.');
  }
}

/** Brings running games (all of them, or one player's) from the database into memory. */
async function load(userId?: string): Promise<number> {
  const rows = await sql<Row[]>`
    select id, user_id, bet, total_bet, server_seed, server_seed_hash, client_seed, state from public.blackjack_games
    where status = 'active' ${userId === undefined ? sql`` : sql`and user_id = ${userId}`}`;
  for (const r of rows) {
    const g: Game = {
      ...parseState(r.state),
      id: r.id,
      userId: r.user_id,
      bet: r.bet,
      seed: r.server_seed,
      seedHash: r.server_seed_hash,
      clientSeed: r.client_seed,
      deck: await cardSequence(r.server_seed, r.client_seed, DECK),
      totalBet: r.total_bet,
      payout: 0,
      unsure: false,
      decided: null,
      dirty: false,
      chain: Promise.resolve(),
      saving: null,
    };
    if (games.has(r.user_id)) continue;
    if (g.phase === 'finished') {
      // The hand ended, but its payout was never written. Nobody can play it on, so pay it now.
      await save(g, { ...g, payout: payoutOf(g) }).catch((e) => console.error(`[bj] cannot pay game ${g.id}`, e));
      continue;
    }
    games.set(r.user_id, g);
  }
  return rows.length;
}

/** After a restart: bring running games back into memory. */
export async function restore() {
  const n = await load();
  if (n) console.log(`[bj] restored ${n} running game(s)`);
}

/** Before a shutdown: waits for everything that is still being written, and tries again what could not be. */
export const flush = () => {
  for (const g of games.values()) if (g.dirty) persist(g);
  return Promise.allSettled(
    // A decided move that is not written would be forgotten, and the player could choose another one.
    [...games.values()].flatMap((g) => [g.chain, g.decided !== null && !busy.has(g.userId) ? action(g.userId, g.decided) : g.saving]),
  );
};

export async function verify(id: unknown): Promise<BjVerify> {
  const [r] = await sql<{ id: number; username: string; total_bet: number; payout: number; server_seed: string; server_seed_hash: string; client_seed: string; state: Snapshot | string; finished_at: Date }[]>`
    select g.id, p.username, g.total_bet, g.payout, g.server_seed, g.server_seed_hash, g.client_seed, g.state, g.finished_at
    from public.blackjack_games g join public.profiles p on p.id = g.user_id
    where g.id = ${toId(id)} and g.status = 'finished'`;
  if (!r) throw new UserError('Hra neexistuje nebo ještě běží.');
  const st = parseState(r.state);
  const drawn = st.cursor ?? 0;
  return {
    id: r.id,
    player: r.username,
    totalBet: r.total_bet,
    payout: r.payout,
    serverSeed: r.server_seed,
    seedHash: r.server_seed_hash,
    clientSeed: r.client_seed,
    drawn,
    cards: (await cardSequence(r.server_seed, r.client_seed, drawn)).map(cardFromIndex),
    hands: (st.hands ?? []).map((h) => ({ cards: h.cards })),
    dealer: (st.dealer ?? []).filter((c): c is Card => !!c),
    finishedAt: r.finished_at.toISOString(),
  };
}
