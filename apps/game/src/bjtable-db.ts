/** Database side of the blackjack table (see bjtable.ts). */
import { bjtCardSequence, cardFromIndex, type BjtHand, type BjtVerify, type Card } from '@martinbet/shared';
import { sql } from './db';
import { seedFor, takeNextSeed } from './chain';
import { UserError } from './errors';
import type { BjtStore } from './bjtable';

const ref = (roundId: number) => `bjstul:${roundId}`;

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
      if (rd?.status !== 'playing') throw new Error(`blackjack round ${roundId} is ${rd?.status ?? 'missing'}`);
      const balances = new Map<string, number>();
      for (const b of bets) {
        const [row] = await tx<{ user_id: string }[]>`
          update public.blackjack_bets set payout = ${b.payout}, hands = ${JSON.stringify(b.hands)}::text::jsonb
          where id = ${b.betId} and payout is null returning user_id`;
        if (!row || b.payout <= 0) continue;
        const [u] = await tx<{ balance: number }[]>`
          update public.profiles set balance = balance + ${b.payout} where id = ${row.user_id} returning balance`;
        if (!u) continue;
        await tx`insert into public.ledger (user_id, delta, balance_after, reason, ref)
                 values (${row.user_id}, ${b.payout}, ${u.balance}, 'payout', ${ref(roundId)})`;
        balances.set(row.user_id, u.balance);
      }
      await tx`update public.blackjack_rounds set status = 'finished', server_seed = ${serverSeed}, cards_drawn = ${drawn},
               dealer = ${JSON.stringify(dealer)}::text::jsonb, finished_at = now(),
               total_payout = (select coalesce(sum(payout), 0) from public.blackjack_bets where round_id = ${roundId})
               where id = ${roundId}`;
      return balances;
    });
  },

  async abandon(roundId) {
    return sql.begin(async (tx) => {
      const [rd] = await tx<{ status: string; chain_id: number; chain_index: number }[]>`
        select status, chain_id, chain_index from public.blackjack_rounds where id = ${roundId} for update`;
      if (!rd || rd.status === 'finished' || rd.status === 'cancelled') return new Map();
      const refunds = await tx<{ user_id: string; payout: number }[]>`
        update public.blackjack_bets set payout = total_bet where round_id = ${roundId} and payout is null
        returning user_id, payout`;
      const balances = new Map<string, number>();
      for (const r of refunds) {
        const [u] = await tx<{ balance: number }[]>`
          update public.profiles set balance = balance + ${r.payout} where id = ${r.user_id} returning balance`;
        if (!u) continue;
        await tx`insert into public.ledger (user_id, delta, balance_after, reason, ref)
                 values (${r.user_id}, ${r.payout}, ${u.balance}, 'refund', ${ref(roundId)})`;
        balances.set(r.user_id, u.balance);
      }
      const seed = await seedFor(rd.chain_id, rd.chain_index);
      await tx`update public.blackjack_rounds set status = 'cancelled', server_seed = ${seed}, finished_at = now(),
               total_payout = (select coalesce(sum(payout), 0) from public.blackjack_bets where round_id = ${roundId})
               where id = ${roundId}`;
      return balances;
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
    from public.blackjack_rounds r where r.id = ${Number(id) || 0} and r.status = 'finished'`;
  if (!r) throw new UserError('Kolo neexistuje nebo ještě neskončilo.');
  const bets = await sql<{ seat: number; user: string; bet: number; total_bet: number; insurance: number; payout: number; hands: BjtHand[] | string }[]>`
    select b.seat, p.username as user, b.bet, b.total_bet, b.insurance, coalesce(b.payout, 0) as payout, b.hands
    from public.blackjack_bets b join public.profiles p on p.id = b.user_id
    where b.round_id = ${r.id} order by b.seat`;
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
