/**
 * Blackjack. Like Mines, the running game lives in memory: hit/stand are answered without touching
 * the database; extra stakes (double, split, insurance) and the final payout are single statements.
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
import { UserError } from './wallet';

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
  busy: boolean;
  chain: Promise<unknown>;
}

const games = new Map<string, Game>();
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

function persist(g: Game) {
  const state = JSON.stringify(snapshot(g));
  g.chain = g.chain
    .then(() => sql`update public.blackjack_games set state = ${state}::text::jsonb where id = ${g.id} and status = 'active'`)
    .catch((e) => console.error(`[bj] write for game ${g.id} failed`, e));
}

/** Takes an extra stake (double, split, insurance) from the balance. */
async function debit(g: Game, amount: number): Promise<number> {
  await g.chain;
  const [row] = await sql<{ balance: number }[]>`
    with u as (
      update public.profiles set balance = balance - ${amount}
      where id = ${g.userId} and balance >= ${amount} returning balance
    ), l as (
      insert into public.ledger (user_id, delta, balance_after, reason, ref)
      select ${g.userId}, ${-amount}, u.balance, 'bet', ${'blackjack:' + g.id} from u
    ), gm as (
      update public.blackjack_games set total_bet = total_bet + ${amount} where id = ${g.id} and exists (select 1 from u)
    )
    select balance from u`;
  if (!row) throw new UserError('Nemáš dost Martinů.');
  g.totalBet += amount;
  return row.balance;
}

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

async function finishIfDone(g: Game): Promise<number | undefined> {
  if (g.phase !== 'finished') {
    persist(g);
    return undefined;
  }
  g.payout = g.hands.reduce((s, h) => s + (h.payout ?? 0), 0) + g.insurancePayout;
  games.delete(g.userId);
  await g.chain;
  const state = JSON.stringify(snapshot(g));
  const [row] = await sql<{ balance: number }[]>`
    with gm as (
      update public.blackjack_games set status = 'finished', payout = ${g.payout}, total_bet = ${g.totalBet},
        state = ${state}::text::jsonb, finished_at = now()
      where id = ${g.id} and status = 'active' returning user_id
    ), u as (
      update public.profiles p set balance = p.balance + ${g.payout} from gm where p.id = gm.user_id returning p.balance
    ), l as (
      insert into public.ledger (user_id, delta, balance_after, reason, ref)
      select ${g.userId}, ${g.payout}, u.balance, 'payout', ${'blackjack:' + g.id} from u where ${g.payout} > 0
    )
    select balance from u`;
  return row?.balance;
}

// --- public API ------------------------------------------------------------------------

export function state(userId: string): BjState {
  const g = games.get(userId);
  return { game: g ? view(g) : null, nextSeedHash: nextSeed(userId).hash };
}

export async function start(userId: string, p: { bet?: unknown; clientSeed?: unknown }): Promise<BjResponse> {
  const bet = Number(p.bet);
  if (!Number.isSafeInteger(bet) || bet < MIN_BET) throw new UserError('Minimální sázka je 1 Martin.');
  if (bet > MAX_BET) throw new UserError('Maximální sázka je 100 000 Martinů.');
  if (games.has(userId)) throw new UserError('Už máš rozehranou hru.');
  const clientSeed = typeof p.clientSeed === 'string' && /^[\w-]{1,64}$/.test(p.clientSeed) ? p.clientSeed : randomBytes(12).toString('hex');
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
    busy: false,
    chain: Promise.resolve(),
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

  const [row] = await sql<{ id: number; balance: number }[]>`
    with u as (
      update public.profiles set balance = balance - ${bet}
      where id = ${userId} and status = 'active' and balance >= ${bet} returning balance
    ), gm as (
      insert into public.blackjack_games (user_id, bet, total_bet, server_seed, server_seed_hash, client_seed, state)
      select ${userId}, ${bet}, ${bet}, ${seed}, ${hash}, ${clientSeed}, ${JSON.stringify(snapshot(g))}::text::jsonb from u
      returning id
    ), l as (
      insert into public.ledger (user_id, delta, balance_after, reason, ref)
      select ${userId}, ${-bet}, u.balance, 'bet', 'blackjack:' || gm.id from u, gm
    )
    select gm.id, u.balance from u, gm`.catch((e: { code?: string }) => {
    if (e.code === '23505') throw new UserError('Už máš rozehranou hru.');
    throw e;
  });
  if (!row) {
    nextSeeds.set(userId, { seed, hash });
    throw new UserError('Nemáš dost Martinů.');
  }
  g.id = row.id;
  games.set(userId, g);
  let balance: number | undefined = row.balance;
  if (g.phase === 'finished') balance = (await finishIfDone(g)) ?? balance;
  return { game: view(g), events, balance, ...(g.phase === 'finished' ? { nextSeedHash: nextSeed(userId).hash } : {}) };
}

export async function action(userId: string, raw: unknown): Promise<BjResponse> {
  const g = games.get(userId);
  if (!g) throw new UserError('Žádná rozehraná hra.');
  if (g.busy) throw new UserError('Chvilku…');
  const a = raw as BjAction;
  const v = view(g);
  const events: BjEvent[] = [];
  let balance: number | undefined;
  g.busy = true;
  try {
    const hand = g.hands[g.active]!;
    switch (a) {
      case 'insurance':
      case 'noInsurance': {
        if (!v.actions.insurance) throw new UserError('Pojištění teď nejde.');
        if (a === 'insurance') {
          const extra = Math.floor(g.bet / 2);
          if (extra > 0) balance = await debit(g, extra);
          g.insuranceBet = extra;
          g.insurance = 'taken';
          if (isBlackjack(g.dealer)) g.insurancePayout = extra * 3;
        } else {
          g.insurance = 'declined';
        }
        afterPeek(g, events);
        break;
      }
      case 'hit': {
        if (!v.actions.hit) throw new UserError('Teď nemůžeš brát kartu.');
        const c = draw(g);
        hand.cards.push(c);
        events.push({ type: 'player', hand: g.active, card: c });
        if (total(hand.cards) >= 21) {
          hand.done = true;
          advance(g, events);
        }
        break;
      }
      case 'stand': {
        if (!v.actions.stand) throw new UserError('Teď nemůžeš stát.');
        hand.done = true;
        advance(g, events);
        break;
      }
      case 'double': {
        if (!v.actions.double) throw new UserError('Zdvojit jde jen na prvních dvou kartách.');
        balance = await debit(g, hand.bet);
        hand.bet *= 2;
        hand.doubled = true;
        const c = draw(g);
        hand.cards.push(c);
        events.push({ type: 'player', hand: g.active, card: c });
        hand.done = true;
        advance(g, events);
        break;
      }
      case 'split': {
        if (!v.actions.split) throw new UserError('Rozdělit jde jen dvě stejné karty.');
        balance = await debit(g, hand.bet);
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
        break;
      }
      default:
        throw new UserError('Neznámá akce.');
    }
    const fin = await finishIfDone(g);
    if (fin !== undefined) balance = fin;
    return {
      game: view(g),
      events,
      balance,
      ...(g.phase === 'finished' ? { nextSeedHash: nextSeed(userId).hash } : {}),
    };
  } finally {
    g.busy = false;
  }
}

/** After a restart: bring running games back into memory. */
export async function restore() {
  const rows = await sql<{ id: number; user_id: string; bet: number; total_bet: number; server_seed: string; server_seed_hash: string; client_seed: string; state: ReturnType<typeof snapshot> }[]>`
    select id, user_id, bet, total_bet, server_seed, server_seed_hash, client_seed, state from public.blackjack_games where status = 'active'`;
  for (const r of rows) {
    const s = typeof r.state === 'string' ? (JSON.parse(r.state) as ReturnType<typeof snapshot>) : r.state;
    games.set(r.user_id, {
      id: r.id,
      userId: r.user_id,
      bet: r.bet,
      seed: r.server_seed,
      seedHash: r.server_seed_hash,
      clientSeed: r.client_seed,
      deck: await cardSequence(r.server_seed, r.client_seed, DECK),
      cursor: s.cursor,
      hands: s.hands,
      active: s.active,
      dealer: s.dealer,
      holeShown: s.holeShown,
      phase: s.phase,
      insurance: s.insurance,
      insuranceBet: s.insuranceBet,
      insurancePayout: s.insurancePayout,
      totalBet: r.total_bet,
      payout: 0,
      busy: false,
      chain: Promise.resolve(),
    });
  }
  if (rows.length) console.log(`[bj] restored ${rows.length} running game(s)`);
}

export async function verify(id: unknown): Promise<BjVerify> {
  const [r] = await sql<{ id: number; username: string; total_bet: number; payout: number; server_seed: string; server_seed_hash: string; client_seed: string; state: ReturnType<typeof snapshot> | string; finished_at: Date }[]>`
    select g.id, p.username, g.total_bet, g.payout, g.server_seed, g.server_seed_hash, g.client_seed, g.state, g.finished_at
    from public.blackjack_games g join public.profiles p on p.id = g.user_id
    where g.id = ${Number(id) || 0} and g.status = 'finished'`;
  if (!r) throw new UserError('Hra neexistuje nebo ještě běží.');
  const st = typeof r.state === 'string' ? (JSON.parse(r.state) as ReturnType<typeof snapshot>) : r.state;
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
