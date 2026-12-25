/** Database side of the blackjack table (see bjtable.ts). */
import { bjtCardSequence, cardFromIndex, type BjtHand, type BjtVerify, type Card } from '@martinbet/shared';
import { sql, type Tx } from './db';
import { seedFor, takeNextSeed } from './chain';
import { UserError } from './errors';
import { toId } from './ids';
import type { BjtStore } from './bjtable';

const ref = (roundId: number) => `bjstul:${roundId}`;

/** Puts money of the round on the player's wallet and notes the new balance. */
async function credit(tx: Tx, roundId: number, userId: string, amount: number, reason: 'payout' | 'refund', balances: Map<string, number>) {
  if (amount <= 0) return;
  const [u] = await tx<{ balance: number }[]>`
    update public.profiles set balance = balance + ${amount} where id = ${userId} returning balance`;
  if (!u) return;
  await tx`insert into public.ledger (user_id, delta, balance_after, reason, ref)
           values (${userId}, ${amount}, ${u.balance}, ${reason}, ${ref(roundId)})`;
  balances.set(userId, u.balance);
}

/** Balances of everyone who bet in the round, for a round that an earlier attempt already closed. */
async function balancesOf(tx: Tx, roundId: number) {
  const rows = await tx<{ id: string; balance: number }[]>`
    select id, balance from public.profiles
    where id in (select user_id from public.blackjack_bets where round_id = ${roundId})`;
  return new Map(rows.map((r) => [r.id, r.balance]));
}

export const bjtStore: BjtStore = {
  async createRound() {
    return sql.begin(async (tx) => {
      const s = await takeNextSeed(tx, 'blackjack');
      const [row] = await tx<{ id: number }[]>`
        insert into public.blackjack_rounds (chain_id, chain_index, server_seed_hash)
        values (${s.chainId}, ${s.chainIndex}, ${s.seedHash}) returning id`;
      return { id: row!.id, seed: s.seed, seedHash: s.seedHash };
    });
  },

  async bet(roundId, userId, seat, amount) {
    try {
      const [row] = await sql<{ id: number; balance: number }[]>`
        with u as (
          update public.profiles set balance = balance - ${amount}
          where id = ${userId} and status = 'active' and balance >= ${amount}
          returning balance
        ), b as (
          insert into public.blackjack_bets (round_id, user_id, seat, bet, total_bet)
          select ${roundId}, ${userId}, ${seat}, ${amount}, ${amount} from u
          returning id
        ), l as (
          insert into public.ledger (user_id, delta, balance_after, reason, ref)
          select ${userId}, ${-amount}, u.balance, 'bet', ${ref(roundId)} from u
        ), t as (
          update public.blackjack_rounds set total_bet = total_bet + ${amount} where id = ${roundId} and exists (select 1 from b)
        )
        select b.id, u.balance from u, b`;
      if (!row) throw new UserError('Nemáš dost Martinů.');
      return { betId: row.id, balance: row.balance };
    } catch (e) {
      if ((e as { code?: string }).code === '23505') throw new UserError('Na tomhle místě už sázka je.');
      throw e;
    }
  },

  async extra(roundId, betId, userId, amount, insurance) {
    const [row] = await sql<{ balance: number }[]>`
      with u as (
        update public.profiles set balance = balance - ${amount}
        where id = ${userId} and balance >= ${amount} returning balance
      ), l as (
        insert into public.ledger (user_id, delta, balance_after, reason, ref)
        select ${userId}, ${-amount}, u.balance, 'bet', ${ref(roundId)} from u
      ), b as (
        update public.blackjack_bets set total_bet = total_bet + ${amount},
          insurance = insurance + ${insurance ? amount : 0}
        where id = ${betId} and exists (select 1 from u)
      ), t as (
        update public.blackjack_rounds set total_bet = total_bet + ${amount} where id = ${roundId} and exists (select 1 from u)
      )
      select balance from u`;
    if (!row) throw new UserError('Na tohle nemáš dost Martinů.');
    return row.balance;
  },

  async lock(roundId, drandRound) {
    await sql`update public.blackjack_rounds set drand_round = ${drandRound} where id = ${roundId}`;
  },

  async start(roundId, drandRandomness) {
    await sql`update public.blackjack_rounds set status = 'playing', drand_randomness = ${drandRandomness} where id = ${roundId}`;
  },

  async settle(roundId, serverSeed, drawn, dealer, bets) {
    return sql.begin(async (tx) => {
      const [rd] = await tx<{ status: string }[]>`select status from public.blackjack_rounds where id = ${roundId} for update`;
      if (rd?.status === 'finished') return balancesOf(tx, roundId);
      if (rd?.status !== 'playing') throw new Error(`blackjack round ${roundId} is ${rd?.status ?? 'missing'}`);
      const balances = new Map<string, number>();
      const rows = await tx<{ id: number; user_id: string; total_bet: number }[]>`
        select id, user_id, total_bet from public.blackjack_bets where round_id = ${roundId} and payout is null order by id for update`;
      for (const row of rows) {
        const b = bets.find((x) => x.betId === row.id);
        if (!b) {
          // Debited, but the answer got lost: the table never knew about this bet, so it goes back.
          await tx`update public.blackjack_bets set payout = total_bet where id = ${row.id}`;
          await credit(tx, roundId, row.user_id, row.total_bet, 'refund', balances);
          continue;
        }
        await tx`
          update public.blackjack_bets set payout = ${b.payout}, hands = ${JSON.stringify(b.hands)}::text::jsonb,
            total_bet = least(total_bet, ${b.stake}), insurance = least(insurance, ${b.insurance})
          where id = ${row.id}`;
        // The same for a double, a split or insurance that was debited but never played.
        await credit(tx, roundId, row.user_id, row.total_bet - b.stake, 'refund', balances);
        await credit(tx, roundId, row.user_id, b.payout, 'payout', balances);
      }
      await tx`update public.blackjack_rounds r set status = 'finished', server_seed = ${serverSeed}, cards_drawn = ${drawn},
               dealer = ${JSON.stringify(dealer)}::text::jsonb, finished_at = now(), total_bet = b.bet, total_payout = b.payout
               from (select coalesce(sum(total_bet), 0) as bet, coalesce(sum(payout), 0) as payout
                     from public.blackjack_bets where round_id = ${roundId}) b
               where r.id = ${roundId}`;
      return balances;
    });
  },

  async abandon(roundId) {
    return sql.begin(async (tx) => {
      const [rd] = await tx<{ status: string; chain_id: number; chain_index: number }[]>`
        select status, chain_id, chain_index from public.blackjack_rounds where id = ${roundId} for update`;
      if (!rd || rd.status === 'finished' || rd.status === 'cancelled') return { refunded: rd?.status === 'cancelled', balances: await balancesOf(tx, roundId) };
      const refunds = await tx<{ user_id: string; payout: number }[]>`
        update public.blackjack_bets set payout = total_bet where round_id = ${roundId} and payout is null
        returning user_id, payout`;
      const balances = new Map<string, number>();
      for (const r of refunds) await credit(tx, roundId, r.user_id, r.payout, 'refund', balances);
      const seed = await seedFor(tx, rd.chain_id, rd.chain_index);
      await tx`update public.blackjack_rounds set status = 'cancelled', server_seed = ${seed}, finished_at = now(),
               total_payout = (select coalesce(sum(payout), 0) from public.blackjack_bets where round_id = ${roundId})
               where id = ${roundId}`;
      return { refunded: true, balances };
    });
  },

  async openRounds() {
    const rows = await sql<{ id: number }[]>`
      select id from public.blackjack_rounds where status in ('betting', 'playing') order by id`;
    return rows.map((r) => r.id);
  },
};

const json = <T>(v: T | string): T => (typeof v === 'string' ? (JSON.parse(v) as T) : v);

export async function verify(id: unknown): Promise<BjtVerify> {
  const [r] = await sql<{ id: number; server_seed: string; server_seed_hash: string; drand_round: number; drand_randomness: string; chain_id: number; chain_index: number; cards_drawn: number; dealer: Card[] | string; last_bet_at: Date; finished_at: Date }[]>`
    select r.id, r.server_seed, r.server_seed_hash, r.drand_round, r.drand_randomness, r.chain_id, r.chain_index, r.cards_drawn, r.dealer, r.finished_at,
      (select max(b.created_at) from public.blackjack_bets b where b.round_id = r.id) as last_bet_at
    from public.blackjack_rounds r where r.id = ${toId(id)} and r.status = 'finished'`;
  if (!r) throw new UserError('Kolo neexistuje nebo ještě neskončilo.');
  const bets = await sql<{ seat: number; user: string; bet: number; total_bet: number; insurance: number; payout: number; hands: BjtHand[] | string }[]>`
    select b.seat, p.username as user, b.bet, b.total_bet, b.insurance, coalesce(b.payout, 0) as payout, b.hands
    from public.blackjack_bets b join public.profiles p on p.id = b.user_id
    where b.round_id = ${r.id} and b.hands is not null order by b.seat`;
  return {
    id: r.id,
    serverSeed: r.server_seed,
    seedHash: r.server_seed_hash,
    drandRound: r.drand_round,
    drandRandomness: r.drand_randomness,
    chainId: r.chain_id,
    chainIndex: r.chain_index,
    drawn: r.cards_drawn,
    cards: (await bjtCardSequence(r.server_seed, r.drand_randomness, r.id, r.cards_drawn)).map(cardFromIndex),
    dealer: json(r.dealer),
    seats: bets.map((b) => ({ seat: b.seat, user: b.user, bet: b.bet, totalBet: b.total_bet, insurance: b.insurance, payout: b.payout, hands: json(b.hands ?? []) })),
    lastBetAt: r.last_bet_at.toISOString(),
    finishedAt: r.finished_at.toISOString(),
  };
}
