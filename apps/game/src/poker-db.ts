/** Database side of poker (see poker.ts). */
import { pokerConfigError, type Card, type PokerConfig, type PokerCurrency, type PokerVerify } from '@martinbet/shared';
import { sql } from './db';
import { seedFor, takeNextSeed } from './chain';
import { UserError } from './errors';
import { toId } from './ids';
import type { PokerSeatRow, PokerStore } from './poker';

interface SeatRow {
  table_id: number;
  seat: number;
  user_id: string;
  username: string;
  avatar_url: string | null;
  stack: number;
}
const toSeat = (s: SeatRow): PokerSeatRow => ({ seat: s.seat, stack: s.stack, user: { id: s.user_id, name: s.username, avatar: s.avatar_url } });

const ref = (tableId: number) => `poker:${tableId}`;
const col = (c: PokerCurrency) => (c === 'czk' ? sql`balance_czk` : sql`balance`);
const short = (c: PokerCurrency) => (c === 'czk' ? 'Nemáš dost Kč.' : 'Nemáš dost Martinů.');

export const pokerStore: PokerStore = {
  async createHand(tableId, h) {
    return sql.begin(async (tx) => {
      const s = await takeNextSeed(tx, 'poker', tableId);
      const players = h.players.map((p) => ({ seat: p.seat, userId: p.userId, user: p.user, startStack: p.stack }));
      const [row] = await tx<{ id: number }[]>`
        insert into public.poker_hands (table_id, chain_id, chain_index, server_seed_hash, drand_round, button, small_blind, big_blind, players)
        values (${tableId}, ${s.chainId}, ${s.chainIndex}, ${s.seedHash}, ${h.drandRound}, ${h.button}, ${h.smallBlind}, ${h.bigBlind},
                ${JSON.stringify(players)}::text::jsonb)
        returning id`;
      return { id: row!.id, seed: s.seed, seedHash: s.seedHash };
    });
  },

  async startHand(handId, drandRandomness) {
    await sql`update public.poker_hands set drand_randomness = ${drandRandomness} where id = ${handId}`;
  },

  async finishHand(tableId, handId, serverSeed, board, pot, players) {
    await sql.begin(async (tx) => {
      const [h] = await tx<{ status: string }[]>`select status from public.poker_hands where id = ${handId} for update`;
      if (h?.status === 'finished') return;
      if (h?.status !== 'playing') throw new Error(`poker hand ${handId} is ${h?.status ?? 'missing'}`);
      for (const p of players) {
        const delta = p.endStack - p.startStack;
        const [row] = await tx<{ stack: number }[]>`
          update public.poker_seats set stack = stack + ${delta}
          where table_id = ${tableId} and seat = ${p.seat} and user_id = ${p.userId} returning stack`;
        if (!row || row.stack !== p.endStack) throw new Error(`poker hand ${handId}: seat ${p.seat} does not match`);
      }
      await tx`update public.poker_hands set status = 'finished', server_seed = ${serverSeed}, pot = ${pot},
               board = ${JSON.stringify(board)}::text::jsonb, players = ${JSON.stringify(players)}::text::jsonb, finished_at = now()
               where id = ${handId}`;
    });
  },

  async cancelHand(handId) {
    return sql.begin(async (tx) => {
      const [h] = await tx<{ status: string; chain_id: number; chain_index: number }[]>`
        select status, chain_id, chain_index from public.poker_hands where id = ${handId} for update`;
      if (!h || h.status === 'finished') return false;
      if (h.status === 'playing') {
        const seed = await seedFor(tx, h.chain_id, h.chain_index);
        await tx`update public.poker_hands set status = 'cancelled', server_seed = ${seed}, finished_at = now() where id = ${handId}`;
      }
      return true;
    });
  },

  async seats(tableId, writers) {
    // A write whose connection was cut may still be committing. Every such write changes the wallet, so waiting for
    // that row waits for a new seat too, which nobody can see yet. Two statements: together they could deadlock.
    if (writers.length > 0) await sql`select 1 from public.profiles where id = any(${`{${writers.join(',')}}`}::uuid[]) order by id for update`;
    const rows = await sql<SeatRow[]>`
      select s.table_id, s.seat, s.user_id, p.username, p.avatar_url, s.stack
      from public.poker_seats s join public.profiles p on p.id = s.user_id
      where s.table_id = ${tableId} order by s.seat for update of s`;
    return rows.map(toSeat);
  },

  async balance(userId, config) {
    const [row] = await sql<{ balance: number }[]>`select ${col(config.currency)} as balance from public.profiles where id = ${userId}`;
    return row?.balance ?? null;
  },

  async sit(tableId, seat, userId, amount, config) {
    try {
      const [row] = await sql<{ balance: number }[]>`
        with u as (
          update public.profiles set ${col(config.currency)} = ${col(config.currency)} - ${amount}
          where id = ${userId} and status = 'active' and ${col(config.currency)} >= ${amount}
          returning ${col(config.currency)} as balance
        ), s as (
          insert into public.poker_seats (table_id, seat, user_id, stack)
          select ${tableId}, ${seat}, ${userId}, ${amount} from u
          returning seat
        ), l as (
          insert into public.ledger (user_id, delta, balance_after, reason, ref, currency)
          select ${userId}, ${-amount}, u.balance, 'buyin', ${ref(tableId)}, ${config.currency} from u
        )
        select u.balance from u, s`;
      if (!row) throw new UserError(short(config.currency));
      return row.balance;
    } catch (e) {
      if ((e as { code?: string }).code === '23505') throw new UserError('Místo je obsazené, nebo už u stolu sedíš.');
      throw e;
    }
  },

  async topUp(tableId, seat, userId, amount, config) {
    const [row] = await sql<{ balance: number }[]>`
      with u as (
        update public.profiles set ${col(config.currency)} = ${col(config.currency)} - ${amount}
        where id = ${userId} and status = 'active' and ${col(config.currency)} >= ${amount}
          and exists (select 1 from public.poker_seats where table_id = ${tableId} and seat = ${seat} and user_id = ${userId}
                      and stack + ${amount} <= ${config.maxBuyIn})
        returning ${col(config.currency)} as balance
      ), s as (
        update public.poker_seats set stack = stack + ${amount}
        where table_id = ${tableId} and seat = ${seat} and user_id = ${userId} and exists (select 1 from u)
      ), l as (
        insert into public.ledger (user_id, delta, balance_after, reason, ref, currency)
        select ${userId}, ${-amount}, u.balance, 'buyin', ${ref(tableId)}, ${config.currency} from u
      )
      select balance from u`;
    if (!row) throw new UserError(short(config.currency));
    return row.balance;
  },

  async stand(tableId, userId, config) {
    const [row] = await sql<{ stack: number; balance: number }[]>`
      with s as (
        delete from public.poker_seats where table_id = ${tableId} and user_id = ${userId} returning stack
      ), u as (
        update public.profiles set ${col(config.currency)} = ${col(config.currency)} + s.stack
        from s where id = ${userId}
        returning ${col(config.currency)} as balance
      ), l as (
        insert into public.ledger (user_id, delta, balance_after, reason, ref, currency)
        select ${userId}, s.stack, u.balance, 'cashout', ${ref(tableId)}, ${config.currency} from s, u where s.stack > 0
      )
      select s.stack, u.balance from s, u`;
    if (!row) throw new UserError('U stolu nesedíš.');
    return row;
  },
};

// --- rooms ---------------------------------------------------------------------------

interface TableRow {
  id: number;
  name: string;
  currency: PokerCurrency;
  small_blind: number;
  big_blind: number;
  min_buyin: number;
  max_buyin: number;
  seats: number;
  decision_ms: number;
  closed_at: Date | null;
}

const toConfig = (r: TableRow): PokerConfig => ({
  name: r.name,
  currency: r.currency,
  smallBlind: r.small_blind,
  bigBlind: r.big_blind,
  minBuyIn: r.min_buyin,
  maxBuyIn: r.max_buyin,
  seats: r.seats,
  decisionMs: r.decision_ms,
});

/** Open rooms and closed rooms where somebody still sits (they get cashed out). */
export async function loadTables(): Promise<{ id: number; config: PokerConfig; closing: boolean; seated: PokerSeatRow[] }[]> {
  const tables = await sql<TableRow[]>`
    select t.* from public.poker_tables t
    where t.closed_at is null or exists (select 1 from public.poker_seats s where s.table_id = t.id)
    order by t.id`;
  const seats = await sql<SeatRow[]>`
    select s.table_id, s.seat, s.user_id, p.username, p.avatar_url, s.stack
    from public.poker_seats s join public.profiles p on p.id = s.user_id`;
  return tables.map((t) => ({
    id: t.id,
    config: toConfig(t),
    closing: t.closed_at !== null,
    seated: seats.filter((s) => s.table_id === t.id).map(toSeat),
  }));
}

/** Cancels hands interrupted by a restart (stacks were never changed). */
export async function cancelOpenHands() {
  const rows = await sql<{ id: number }[]>`select id from public.poker_hands where status = 'playing' order by id`;
  for (const r of rows) {
    console.log(`[poker] cancelling interrupted hand ${r.id}`);
    await pokerStore.cancelHand(r.id).catch((e) => console.error('[poker] recover', r.id, e));
  }
}

export async function createTable(raw: unknown, userId: string): Promise<{ id: number; config: PokerConfig }> {
  const p = (raw ?? {}) as Record<string, unknown>;
  const config: PokerConfig = {
    name: String(p.name ?? '').trim(),
    currency: p.currency === 'czk' ? 'czk' : 'martin',
    smallBlind: Number(p.smallBlind),
    bigBlind: Number(p.bigBlind),
    minBuyIn: Number(p.minBuyIn),
    maxBuyIn: Number(p.maxBuyIn),
    seats: Number(p.seats),
    decisionMs: Number(p.decisionMs),
  };
  const err = pokerConfigError(config);
  if (err) throw new UserError(err);
  const [row] = await sql<TableRow[]>`
    insert into public.poker_tables (name, currency, small_blind, big_blind, min_buyin, max_buyin, seats, decision_ms, created_by)
    values (${config.name}, ${config.currency}, ${config.smallBlind}, ${config.bigBlind}, ${config.minBuyIn}, ${config.maxBuyIn},
            ${config.seats}, ${config.decisionMs}, ${userId})
    returning *`;
  return { id: row!.id, config: toConfig(row!) };
}

export async function closeTable(id: number) {
  await sql`update public.poker_tables set closed_at = coalesce(closed_at, now()) where id = ${id}`;
}

// --- fairness ------------------------------------------------------------------------------

const json = <T>(v: T | string): T => (typeof v === 'string' ? (JSON.parse(v) as T) : v);

export async function verify(id: unknown): Promise<PokerVerify> {
  const [r] = await sql<{ id: number; table_id: number; name: string; currency: PokerCurrency; server_seed: string; server_seed_hash: string; drand_round: number; drand_randomness: string; chain_id: number; chain_index: number; button: number; small_blind: number; big_blind: number; board: Card[] | string; players: PokerVerify['players'] | string; pot: number; created_at: Date; finished_at: Date }[]>`
    select h.id, h.table_id, t.name, t.currency, h.server_seed, h.server_seed_hash, h.drand_round, h.drand_randomness, h.chain_id, h.chain_index,
           h.button, h.small_blind, h.big_blind, h.board, h.players, h.pot, h.created_at, h.finished_at
    from public.poker_hands h join public.poker_tables t on t.id = h.table_id
    where h.id = ${toId(id)} and h.status = 'finished'`;
  if (!r) throw new UserError('Hra neexistuje nebo ještě neskončila.');
  const players = json(r.players).map((p) => ({
    seat: p.seat,
    user: p.user,
    cards: p.cards,
    startStack: p.startStack,
    endStack: p.endStack,
    folded: p.folded,
    handName: p.handName,
  }));
  return {
    id: r.id,
    tableId: r.table_id,
    tableName: r.name,
    currency: r.currency,
    serverSeed: r.server_seed,
    seedHash: r.server_seed_hash,
    drandRound: r.drand_round,
    drandRandomness: r.drand_randomness,
    chainId: r.chain_id,
    chainIndex: r.chain_index,
    button: r.button,
    smallBlind: r.small_blind,
    bigBlind: r.big_blind,
    board: json(r.board ?? []),
    players,
    pot: r.pot,
    startedAt: r.created_at.toISOString(),
    finishedAt: r.finished_at.toISOString(),
  };
}
