import { randomUUID } from 'node:crypto';
import {
  DEPOSIT_LIMIT_PER_HOUR,
  MIN_BET,
  type AdminUser,
  type AllowlistEntry,
  type ChainInfo,
  type DepositLimit,
  type FairRound,
  type LedgerItem,
  type MyStats,
  type UserRole,
  type UserStatus,
} from '@martinbet/shared';
import { sql, type Sql, type Tx } from './db';
import { UserError } from './errors';
import { toId } from './ids';
import { retry } from './retry';

/** What the player has right now. */
export async function standing(userId: string): Promise<{ status: UserStatus; balance: number; balanceCzk: number } | null> {
  const [u] = await sql<{ status: UserStatus; balance: number; balance_czk: number }[]>`
    select status, balance, balance_czk from public.profiles where id = ${userId}`;
  return u ? { status: u.status, balance: u.balance, balanceCzk: u.balance_czk } : null;
}

/** True when an earlier attempt of the same call already moved the money and only its answer got lost. */
const booked = async (tx: Tx, userId: string, ref: string) =>
  (await tx`select 1 from public.ledger where user_id = ${userId} and ref = ${ref} limit 1`).length > 0;

async function limitFor(db: Sql | Tx, userId: string): Promise<DepositLimit> {
  const rows = await db<{ delta: number; created_at: Date }[]>`
    select delta, created_at from public.ledger
    where user_id = ${userId} and reason = 'deposit' and created_at > now() - interval '1 hour'
    order by created_at`;
  const used = rows.reduce((s, r) => s + r.delta, 0);
  const first = rows[0];
  return {
    remaining: Math.max(0, DEPOSIT_LIMIT_PER_HOUR - used),
    nextAt: first ? new Date(first.created_at.getTime() + 3600_000).toISOString() : null,
  };
}

export const depositLimit = (userId: string) => limitFor(sql, userId);

/** Fake payment gateway: credits Martins, at most DEPOSIT_LIMIT_PER_HOUR per rolling hour. */
export async function deposit(userId: string, amount: number) {
  if (!Number.isSafeInteger(amount) || amount < MIN_BET) throw new UserError('Minimální vklad je 1 Martin.');
  const ref = `fake-card:${randomUUID()}`;
  return retry(() => sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${'deposit:' + userId}))`;
    const limit = await limitFor(tx, userId);
    if (await booked(tx, userId, ref)) {
      const [now] = await tx<{ balance: number }[]>`select balance from public.profiles where id = ${userId}`;
      return { balance: now!.balance, limit };
    }
    if (amount > limit.remaining) {
      throw new UserError(
        limit.remaining === 0
          ? 'Hodinový limit 10 000 Martinů je vyčerpaný.'
          : `Můžeš vložit ještě nejvýš ${(limit.remaining / 100).toLocaleString('cs-CZ')} Martinů za tuto hodinu.`,
      );
    }
    const [u] = await tx<{ balance: number }[]>`
      update public.profiles set balance = balance + ${amount} where id = ${userId} and status = 'active' returning balance`;
    if (!u) throw new UserError('Účet není aktivní.');
    await tx`insert into public.ledger (user_id, delta, balance_after, reason, ref)
             values (${userId}, ${amount}, ${u.balance}, 'deposit', ${ref})`;
    return { balance: u.balance, limit: await limitFor(tx, userId) };
  }));
}

export async function ledger(userId: string, before?: number): Promise<LedgerItem[]> {
  const rows = await sql<{ id: number; delta: number; balance_after: number; reason: LedgerItem['reason']; currency: LedgerItem['currency']; ref: string | null; created_at: Date }[]>`
    select id, delta, balance_after, reason, currency, ref, created_at from public.ledger
    where user_id = ${userId} ${before ? sql`and id < ${before}` : sql``}
    order by id desc limit 50`;
  return rows.map((r) => ({ id: r.id, delta: r.delta, balanceAfter: r.balance_after, reason: r.reason, currency: r.currency, ref: r.ref, createdAt: r.created_at.toISOString() }));
}

export async function stats(userId: string): Promise<MyStats> {
  const [b] = await sql<{ bets: number; wagered: number; won: number; biggest: number }[]>`
    with all_bets as (
      select amount, payout from public.roulette_bets where user_id = ${userId} and payout is not null
      union all
      select bet, payout from public.mines_games where user_id = ${userId} and status <> 'active'
      union all
      select total_bet, payout from public.blackjack_games where user_id = ${userId} and status = 'finished'
      union all
      select bet, payout from public.plinko_drops where user_id = ${userId}
      union all
      select bet, payout from public.dice_rolls where user_id = ${userId}
      union all
      select amount, payout from public.crash_bets where user_id = ${userId} and payout is not null
      union all
      select total_bet, payout from public.blackjack_bets where user_id = ${userId} and payout is not null
    )
    select count(*)::bigint as bets, coalesce(sum(amount), 0)::bigint as wagered,
           coalesce(sum(payout), 0)::bigint as won, coalesce(max(payout), 0)::bigint as biggest
    from all_bets`;
  const [d] = await sql<{ total: number }[]>`
    select coalesce(sum(delta), 0)::bigint as total from public.ledger where user_id = ${userId} and reason = 'deposit'`;
  return { bets: b!.bets, wagered: b!.wagered, won: b!.won, biggestWin: b!.biggest, deposited: d!.total };
}

export async function fairRound(rawId: unknown): Promise<FairRound> {
  const id = toId(rawId);
  const [r] = await sql<{ id: number; result: number; color: FairRound['color']; server_seed: string; server_seed_hash: string; drand_round: number; drand_randomness: string; chain_id: number; chain_index: number; finished_at: Date }[]>`
    select id, result, color, server_seed, server_seed_hash, drand_round, drand_randomness, chain_id, chain_index, finished_at
    from public.roulette_rounds where id = ${id} and status = 'finished'`;
  if (!r) throw new UserError('Kolo neexistuje nebo ještě neskončilo.');
  const bets = await sql<{ user: string; color: FairRound['color']; amount: number; payout: number }[]>`
    select p.username as user, b.color, b.amount, coalesce(b.payout, 0) as payout
    from public.roulette_bets b join public.profiles p on p.id = b.user_id
    where b.round_id = ${id} order by b.id`;
  return {
    id: r.id, number: r.result, color: r.color, serverSeed: r.server_seed, seedHash: r.server_seed_hash,
    drandRound: r.drand_round, drandRandomness: r.drand_randomness, chainId: r.chain_id, chainIndex: r.chain_index,
    finishedAt: r.finished_at.toISOString(), bets: [...bets],
  };
}

export async function chains(): Promise<ChainInfo[]> {
  const rows = await sql<{ id: number; game: ChainInfo['game']; room: string | null; length: number; next_index: number; terminal_hash: string; created_at: Date }[]>`
    select c.id, c.game, t.name as room, c.length, c.next_index, c.terminal_hash, c.created_at
    from public.seed_chains c left join public.poker_tables t on t.id = c.table_id order by c.id desc`;
  return rows.map((r) => ({ id: r.id, game: r.game, room: r.room, length: r.length, used: r.next_index, terminalHash: r.terminal_hash, createdAt: r.created_at.toISOString() }));
}

// --- admin -------------------------------------------------------------------

/**
 * Asks the database, not the socket: a socket keeps the profile it connected with, so somebody who is
 * no longer an admin would keep the rights until they reload the page.
 */
export async function requireAdmin(userId: string): Promise<void> {
  const [u] = await sql`select 1 from public.profiles where id = ${userId} and role = 'admin' and status = 'active'`;
  if (!u) throw new UserError('Jen pro admina.');
}

type ProfileRow = { id: string; username: string; avatar_url: string | null; discord_id: string | null; role: UserRole; status: UserStatus; balance: number; balance_czk: number; created_at: Date };

const toAdminUser = (r: ProfileRow, online: (id: string) => boolean): AdminUser => ({
  id: r.id, name: r.username, avatar: r.avatar_url, discordId: r.discord_id, role: r.role, status: r.status,
  balance: r.balance, balanceCzk: r.balance_czk, createdAt: r.created_at.toISOString(), online: online(r.id),
});

export async function adminUsers(online: (id: string) => boolean): Promise<AdminUser[]> {
  const rows = await sql<ProfileRow[]>`
    select id, username, avatar_url, discord_id, role, status, balance, balance_czk, created_at from public.profiles
    order by (status = 'pending') desc, created_at desc`;
  return rows.map((r) => toAdminUser(r, online));
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function adminUpdate(
  actorId: string,
  p: { userId: string; status?: UserStatus; role?: UserRole; grant?: number; grantCzk?: number },
  online: (id: string) => boolean,
): Promise<AdminUser> {
  if (typeof p.userId !== 'string' || !UUID.test(p.userId)) throw new UserError('Uživatel neexistuje.');
  if (p.userId.toLowerCase() === actorId && (p.status && p.status !== 'active' || p.role && p.role !== 'admin')) {
    throw new UserError('Sám sebe zablokovat ani odebrat admina nemůžeš.');
  }
  if (p.status && !['pending', 'active', 'banned'].includes(p.status)) throw new UserError('Neplatný stav.');
  if (p.role && !['player', 'admin'].includes(p.role)) throw new UserError('Neplatná role.');
  if (p.grant !== undefined && (!Number.isSafeInteger(p.grant) || p.grant === 0)) throw new UserError('Neplatná částka.');
  if (p.grantCzk !== undefined && (!Number.isSafeInteger(p.grantCzk) || p.grantCzk === 0)) throw new UserError('Neplatná částka.');

  const ref = `admin:${actorId}:${randomUUID()}`;
  const read = async (tx: Tx) => {
    const [row] = await tx<ProfileRow[]>`
      select id, username, avatar_url, discord_id, role, status, balance, balance_czk, created_at from public.profiles where id = ${p.userId} for update`;
    if (!row) throw new UserError('Uživatel neexistuje.');
    return toAdminUser(row, online);
  };
  return retry(() => sql.begin(async (tx) => {
    const now = await read(tx);
    if (await booked(tx, p.userId, ref)) return now;
    if (p.status) {
      await tx`update public.profiles set status = ${p.status},
               approved_at = case when ${p.status} = 'active' then coalesce(approved_at, now()) else approved_at end
               where id = ${p.userId}`;
    }
    if (p.role) await tx`update public.profiles set role = ${p.role} where id = ${p.userId}`;
    if (p.grant) {
      const [u] = await tx<{ balance: number }[]>`
        update public.profiles set balance = balance + ${p.grant}
        where id = ${p.userId} and balance + ${p.grant} >= 0 returning balance`;
      if (!u) throw new UserError('Zůstatek by šel do mínusu.');
      await tx`insert into public.ledger (user_id, delta, balance_after, reason, ref)
               values (${p.userId}, ${p.grant}, ${u.balance}, 'admin', ${ref})`;
    }
    if (p.grantCzk) {
      const [u] = await tx<{ balance: number }[]>`
        update public.profiles set balance_czk = balance_czk + ${p.grantCzk}
        where id = ${p.userId} and balance_czk + ${p.grantCzk} >= 0 returning balance_czk as balance`;
      if (!u) throw new UserError('Zůstatek Kč by šel do mínusu.');
      await tx`insert into public.ledger (user_id, delta, balance_after, reason, ref, currency)
               values (${p.userId}, ${p.grantCzk}, ${u.balance}, 'admin', ${ref}, 'czk')`;
    }
    return read(tx);
  }));
}

// --- allowlist -----------------------------------------------------------------

export async function allowlist(): Promise<AllowlistEntry[]> {
  const rows = await sql<{ discord_id: string; role: UserRole; note: string | null; created_at: Date }[]>`
    select discord_id, role, note, created_at from public.discord_allowlist order by created_at`;
  return rows.map((r) => ({ discordId: r.discord_id, role: r.role, note: r.note, createdAt: r.created_at.toISOString() }));
}

export async function allowlistAdd(p: { discordId?: unknown; role?: unknown; note?: unknown }): Promise<AllowlistEntry[]> {
  const discordId = String(p.discordId ?? '').trim();
  if (!/^[0-9]{5,25}$/.test(discordId)) throw new UserError('Discord ID je číslo (např. 345521602542436352).');
  const role: UserRole = p.role === 'admin' ? 'admin' : 'player';
  const note = p.note ? String(p.note).slice(0, 64) : null;
  await sql.begin(async (tx) => {
    await tx`insert into public.discord_allowlist (discord_id, role, note) values (${discordId}, ${role}, ${note})
             on conflict (discord_id) do update set role = excluded.role, note = coalesce(excluded.note, public.discord_allowlist.note)`;
    // Someone with this ID may already be waiting.
    await tx`update public.profiles set status = 'active', role = ${role}, approved_at = coalesce(approved_at, now())
             where discord_id = ${discordId} and status = 'pending'`;
  });
  return allowlist();
}

export async function allowlistRemove(discordId: unknown): Promise<AllowlistEntry[]> {
  await sql`delete from public.discord_allowlist where discord_id = ${String(discordId ?? '')}`;
  return allowlist();
}
