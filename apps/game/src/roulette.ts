import {
  computeRoll,
  drandRoundAt,
  MAX_BET,
  MIN_BET,
  MULTIPLIER,
  TIMING,
  type BetView,
  type Color,
  type FinishedRound,
  type HistoryItem,
  type PublicUser,
  type RollInfo,
  type RoundPhase,
  type RoundView,
} from '@martinbet/shared';
import { sql } from './db';
import { seedFor, takeNextSeed } from './chain';
import { fetchDrand } from './drand';
import { UserError } from './errors';
import { retry, sleep } from './retry';

export interface RouletteEvents {
  newRound(r: RoundView): void;
  betting(r: { id: number; bettingEndsAt: number; drandRound: number }): void;
  waiting(r: { id: number }): void;
  locked(r: { id: number }): void;
  bet(b: BetView): void;
  rolling(r: { id: number; roll: RollInfo }): void;
  finished(r: { round: FinishedRound; winners: { userId: string; payout: number }[] }, balances: Map<string, number>): void;
  notice(msg: string): void;
  balances(balances: Map<string, number>): void;
}

interface Round {
  id: number;
  chainId: number;
  chainIndex: number;
  seed: string;
  seedHash: string;
  phase: RoundPhase;
  bettingEndsAt: number | null;
  drandRound: number | null;
  bets: BetView[];
  roll: RollInfo | null;
  /** The money is done: paid out or refunded in the database. */
  settled: boolean;
}

/** A status change that did not find the round in the expected state must stop the round, not go unnoticed. */
async function changed(q: PromiseLike<readonly unknown[]>, what: string) {
  if ((await q).length === 0) throw new Error(what);
}

export class Roulette {
  private round!: Round;
  private history: HistoryItem[] = [];
  private inflight = new Set<Promise<unknown>>();
  private lastBetAt = new Map<string, number>();
  private timer: NodeJS.Timeout | null = null;

  constructor(private events: RouletteEvents) {}

  async start() {
    await this.recover();
    const rows = await sql<{ id: number; result: number; color: Color }[]>`
      select id, result, color from public.roulette_rounds where status = 'finished' order by id desc limit 100`;
    this.history = rows.reverse().map((r) => ({ id: r.id, number: r.result, color: r.color }));
    await this.newRound(false);
  }

  view(): RoundView {
    const r = this.round;
    return {
      id: r.id,
      phase: r.phase,
      seedHash: r.seedHash,
      drandRound: r.drandRound,
      bettingEndsAt: r.bettingEndsAt,
      bets: r.bets,
      roll: r.roll,
    };
  }

  getHistory() {
    return this.history;
  }

  // --- betting -------------------------------------------------------------

  async placeBet(user: PublicUser, color: Color, amount: number): Promise<number> {
    if (typeof color !== 'string' || !Object.hasOwn(MULTIPLIER, color)) throw new UserError('Neplatná barva.');
    if (!Number.isSafeInteger(amount) || amount < MIN_BET) throw new UserError('Minimální sázka je 1 Martin.');
    if (amount > MAX_BET) throw new UserError('Maximální sázka je 100 000 Martinů.');
    const phase = this.round.phase;
    if (phase !== 'waiting' && phase !== 'betting') throw new UserError('Sázky jsou uzavřené, počkej na další kolo.');
    const now = Date.now();
    if (now - (this.lastBetAt.get(user.id) ?? 0) < 150) throw new UserError('Zpomal trochu.');
    this.lastBetAt.set(user.id, now);

    const round = this.round;
    const p = this.insertBet(round.id, user.id, color, amount);
    this.inflight.add(p);
    try {
      const { betId, balance } = await p;
      const bet: BetView = { id: betId, roundId: round.id, user, color, amount };
      round.bets.push(bet);
      this.events.bet(bet);
      if (round === this.round && round.phase === 'waiting') this.startBetting(round);
      return balance;
    } catch (e) {
      // The bet may be written although nobody got to know. The lock finds and refunds it, so let the round get there.
      if (!(e instanceof UserError) && round === this.round && round.phase === 'waiting') this.startBetting(round);
      throw e;
    } finally {
      this.inflight.delete(p);
    }
  }

  private async insertBet(roundId: number, userId: string, color: Color, amount: number) {
    return sql.begin(async (tx) => {
      const [u] = await tx<{ balance: number }[]>`
        update public.profiles set balance = balance - ${amount}
        where id = ${userId} and status = 'active' and balance >= ${amount}
        returning balance`;
      if (!u) throw new UserError('Nemáš dost Martinů.');
      const [b] = await tx<{ id: number }[]>`
        insert into public.roulette_bets (round_id, user_id, color, amount)
        values (${roundId}, ${userId}, ${color}, ${amount}) returning id`;
      await tx`
        insert into public.ledger (user_id, delta, balance_after, reason, ref)
        values (${userId}, ${-amount}, ${u.balance}, 'bet', ${'roulette:' + roundId})`;
      const [open] = await tx`
        update public.roulette_rounds set total_bet = total_bet + ${amount}
        where id = ${roundId} and status in ('waiting', 'betting') returning id`;
      if (!open) throw new UserError('Sázky jsou uzavřené, počkej na další kolo.');
      return { betId: b!.id, balance: u.balance };
    });
  }

  /**
   * Takes bets we know nothing about out of the round and refunds them (inside the lock, before the roll):
   * they were written, but the answer got lost and the player was told that the bet had failed. Safe to repeat,
   * because the bets are deleted. `refunded` collects the players over all attempts: when only the answer to
   * the refund got lost, the next attempt finds nothing, but they still have to hear about their balance.
   */
  private async refundUnknown(r: Round, refunded: Set<string>): Promise<Map<string, number>> {
    return sql.begin(async (tx) => {
      // Waits for a bet that is still being committed.
      await tx`select 1 from public.roulette_rounds where id = ${r.id} for update`;
      const unknown = await tx<{ user_id: string; amount: number }[]>`
        delete from public.roulette_bets
        where round_id = ${r.id} and not (id = any(${`{${r.bets.map((b) => b.id).join(',')}}`}::bigint[]))
        returning user_id, amount`;
      for (const b of unknown) {
        refunded.add(b.user_id);
        const [u] = await tx<{ balance: number }[]>`
          update public.profiles set balance = balance + ${b.amount} where id = ${b.user_id} returning balance`;
        await tx`insert into public.ledger (user_id, delta, balance_after, reason, ref)
                 values (${b.user_id}, ${b.amount}, ${u!.balance}, 'refund', ${'roulette:' + r.id})`;
        await tx`update public.roulette_rounds set total_bet = total_bet - ${b.amount} where id = ${r.id}`;
      }
      if (refunded.size === 0) return new Map();
      const rows = await tx<{ id: string; balance: number }[]>`
        select id, balance from public.profiles where id = any(${`{${[...refunded].join(',')}}`}::uuid[])`;
      return new Map(rows.map((u) => [u.id, u.balance]));
    });
  }

  // --- state machine ---------------------------------------------------------

  private async newRound(startCountdown: boolean) {
    const round = await sql.begin(async (tx) => {
      const s = await takeNextSeed(tx, 'roulette');
      const [row] = await tx<{ id: number }[]>`
        insert into public.roulette_rounds (chain_id, chain_index, server_seed_hash, status)
        values (${s.chainId}, ${s.chainIndex}, ${s.seedHash}, 'waiting') returning id`;
      return { id: row!.id, chainId: s.chainId, chainIndex: s.chainIndex, seed: s.seed, seedHash: s.seedHash };
    });
    this.round = { ...round, phase: 'waiting', bettingEndsAt: null, drandRound: null, bets: [], roll: null, settled: false };
    this.events.newRound(this.view());
    if (startCountdown) this.startBetting(this.round);
  }

  private startBetting(r: Round) {
    r.phase = 'betting';
    r.bettingEndsAt = Date.now() + TIMING.bettingMs;
    // A beacon round that is published only after betting closes.
    r.drandRound = drandRoundAt(r.bettingEndsAt) + 1;
    this.events.betting({ id: r.id, bettingEndsAt: r.bettingEndsAt, drandRound: r.drandRound });
    // Not awaited; if it fails, the lock writes the same values again.
    sql`update public.roulette_rounds set status = 'betting', betting_ends_at = ${new Date(r.bettingEndsAt)},
        drand_round = ${r.drandRound} where id = ${r.id} and status in ('waiting', 'betting')`.catch((e) => console.error('[roulette] betting update', e));
    this.timer = setTimeout(() => void this.lock(r).catch((e) => this.fail(r, e)), TIMING.bettingMs);
  }

  private async lock(r: Round) {
    if (r !== this.round || r.phase !== 'betting') return;
    r.phase = 'locked';
    await Promise.allSettled([...this.inflight]);
    const refunded = new Set<string>();
    this.events.balances(await retry(() => this.refundUnknown(r, refunded)));

    if (r.bets.length === 0) {
      // Auto-started round that nobody joined: go idle and keep the same seed. Bets are taken again once it is written.
      await changed(
        sql`update public.roulette_rounds set status = 'waiting', betting_ends_at = null, drand_round = null
            where id = ${r.id} and status in ('waiting', 'betting') returning id`,
        `round ${r.id} cannot go idle`,
      );
      r.phase = 'waiting';
      r.bettingEndsAt = null;
      r.drandRound = null;
      this.events.waiting({ id: r.id });
      return;
    }

    this.events.locked({ id: r.id });
    await changed(
      sql`update public.roulette_rounds set status = 'locked', betting_ends_at = ${new Date(r.bettingEndsAt!)}, drand_round = ${r.drandRound}
          where id = ${r.id} and status in ('waiting', 'betting') returning id`,
      `round ${r.id} cannot be locked`,
    );

    let randomness: string;
    try {
      randomness = await fetchDrand(r.drandRound!);
    } catch (e) {
      console.error('[roulette] drand failed, refunding', e);
      this.events.balances(await this.cancel(r.id));
      r.settled = true;
      this.events.notice('Nepodařilo se získat veřejnou náhodu (drand). Kolo je zrušené a sázky vrácené.');
      await sleep(1500);
      await this.newRound(false);
      return;
    }

    const res = await computeRoll(r.seed, randomness, r.id);
    await changed(
      sql`update public.roulette_rounds set status = 'rolling', drand_randomness = ${randomness},
          result = ${res.number}, color = ${res.color}, roll_offset = ${res.offset} where id = ${r.id} and status = 'locked' returning id`,
      `round ${r.id} cannot be rolled`,
    );

    r.phase = 'rolling';
    r.roll = { number: res.number, color: res.color, offset: res.offset, startAt: Date.now() + TIMING.rollLeadMs, duration: TIMING.rollMs };
    this.events.rolling({ id: r.id, roll: r.roll });

    await sleep(TIMING.rollLeadMs + TIMING.rollMs);
    await this.finish(r.id);
    r.settled = true;

    r.phase = 'finished';
    await sleep(TIMING.resultMs);
    // Keep spinning while people play; go idle after an empty round.
    await this.newRound(true);
  }

  /** Pays out a rolled round and reveals its seed. A round that is already paid is only announced (its first answer may have got lost). */
  private async finish(roundId: number) {
    const { round, winners, balances } = await sql.begin(async (tx) => {
      const [rd] = await tx<RolledRow[]>`
        select * from public.roulette_rounds where id = ${roundId} for update`;
      if (!rd || (rd.status !== 'rolling' && rd.status !== 'finished')) throw new Error(`round ${roundId} not rolling`);
      if (rd.status === 'finished') {
        const paid = await tx<{ user_id: string; payout: number; balance: number }[]>`
          select b.user_id, sum(b.payout)::bigint as payout, p.balance
          from public.roulette_bets b join public.profiles p on p.id = b.user_id
          where b.round_id = ${roundId} and b.payout > 0 group by b.user_id, p.balance`;
        return outcome(rd, rd.server_seed!, rd.finished_at!, paid);
      }
      const mult = MULTIPLIER[rd.color];
      await tx`update public.roulette_bets set payout = case when color = ${rd.color} then amount * ${mult} else 0 end
               where round_id = ${roundId}`;
      const paid = await tx<{ user_id: string; payout: number; balance: number }[]>`
        with agg as (
          select user_id, sum(payout)::bigint as payout from public.roulette_bets
          where round_id = ${roundId} and payout > 0 group by user_id
        ), upd as (
          update public.profiles p set balance = p.balance + agg.payout from agg
          where p.id = agg.user_id returning p.id, p.balance, agg.payout
        ), led as (
          insert into public.ledger (user_id, delta, balance_after, reason, ref)
          select id, payout, balance, 'payout', ${'roulette:' + roundId} from upd
        )
        select id as user_id, payout, balance from upd`;
      const seed = await seedFor(tx, rd.chain_id, rd.chain_index);
      const total = paid.reduce((s, p) => s + p.payout, 0);
      const [fin] = await tx<{ finished_at: Date }[]>`
        update public.roulette_rounds set status = 'finished', server_seed = ${seed}, total_payout = ${total}, finished_at = now()
        where id = ${roundId} returning finished_at`;
      return outcome(rd, seed, fin!.finished_at, paid);
    });
    this.history.push({ id: round.id, number: round.number, color: round.color });
    if (this.history.length > 100) this.history.shift();
    this.events.finished({ round, winners }, balances);
  }

  /**
   * Refunds every bet of a round that was not rolled yet and marks it cancelled. Returns the new balances.
   * Safe to repeat; a rolled or paid round is never refunded.
   */
  private async cancel(roundId: number): Promise<Map<string, number>> {
    return sql.begin(async (tx) => {
      const [rd] = await tx<{ status: string; chain_id: number; chain_index: number }[]>`
        select status, chain_id, chain_index from public.roulette_rounds where id = ${roundId} for update`;
      if (!rd) return new Map<string, number>(); // deleted by hand together with its bets: nothing to refund, and the wheel must go on
      if (rd.status === 'rolling' || rd.status === 'finished') throw new Error(`round ${roundId} (${rd.status}) cannot be refunded`);
      if (rd.status === 'cancelled') {
        const rows = await tx<{ id: string; balance: number }[]>`
          select id, balance from public.profiles where id in (select user_id from public.roulette_bets where round_id = ${roundId})`;
        return new Map(rows.map((r) => [r.id, r.balance]));
      }
      const refunds = await tx<{ id: string; balance: number }[]>`
        with agg as (
          select user_id, sum(amount)::bigint as amount from public.roulette_bets where round_id = ${roundId} group by user_id
        ), upd as (
          update public.profiles p set balance = p.balance + agg.amount from agg
          where p.id = agg.user_id returning p.id, p.balance, agg.amount
        ), led as (
          insert into public.ledger (user_id, delta, balance_after, reason, ref)
          select id, amount, balance, 'refund', ${'roulette:' + roundId} from upd
        )
        select id, balance from upd`;
      await tx`update public.roulette_bets set payout = amount where round_id = ${roundId}`;
      const seed = await seedFor(tx, rd.chain_id, rd.chain_index);
      await tx`update public.roulette_rounds set status = 'cancelled', server_seed = ${seed}, finished_at = now() where id = ${roundId}`;
      return new Map(refunds.map((r) => [r.id, r.balance]));
    });
  }

  /**
   * The one rule for a round that did not end normally, whether it broke now or before a restart:
   * once the roll is stored it is paid out, anything earlier is refunded. Returns the refunded balances.
   */
  private async settle(roundId: number): Promise<Map<string, number>> {
    const [row] = await sql<{ status: string }[]>`select status from public.roulette_rounds where id = ${roundId}`;
    if (row?.status === 'rolling' || row?.status === 'finished') {
      await this.finish(roundId);
      return new Map();
    }
    return this.cancel(roundId);
  }

  /** After a restart: pay out rounds that were already rolled, refund the rest. */
  private async recover() {
    const open = await sql<{ id: number; status: string }[]>`
      select id, status from public.roulette_rounds where status in ('waiting', 'betting', 'locked', 'rolling') order by id`;
    for (const r of open) {
      console.log(`[recover] settling round ${r.id} (${r.status})`);
      // A rolled round that cannot be paid stays open for the next start; it must not keep the server down.
      await retry(() => this.settle(r.id)).catch((e) => {
        if (r.status !== 'rolling') throw e;
        console.error('[recover] finish', r.id, e);
      });
    }
  }

  /**
   * The round broke: close it, settle its money, then start over. No new round while the old one still owes
   * somebody. Never gives up and never exits: a restart could do no more than this loop, and the other games
   * keep decisions in memory (an accepted cash-out, a mine that was hit) that must survive an outage.
   */
  private fail(r: Round, e: unknown) {
    console.error('[roulette] round crashed', r.id, e);
    if (this.timer) clearTimeout(this.timer);
    if (r.phase === 'waiting' || r.phase === 'betting' || r.phase === 'locked') {
      r.phase = 'locked';
      this.events.locked({ id: r.id });
    }
    void (async () => {
      for (let i = 1; ; i++) {
        try {
          if (!r.settled) {
            // A bet still being written would otherwise land after the refund.
            await Promise.allSettled([...this.inflight]);
            const refunded = await this.settle(r.id);
            r.settled = true;
            this.events.balances(refunded);
            if (refunded.size > 0) this.events.notice('Kolo se nepovedlo dokončit, sázky byly vráceny.');
          }
          await sleep(2000);
          return await this.newRound(false);
        } catch (err) {
          console.error(`[roulette] cannot get over round ${r.id} (attempt ${i})`, err);
          await sleep(Math.min(30_000, 1500 * i));
        }
      }
    })();
  }
}

interface RolledRow {
  id: number;
  status: string;
  color: Color;
  result: number;
  chain_id: number;
  chain_index: number;
  server_seed_hash: string;
  server_seed: string | null;
  drand_round: number;
  drand_randomness: string;
  finished_at: Date | null;
}

/** What everybody learns about a paid round. */
function outcome(rd: RolledRow, seed: string, finishedAt: Date, paid: readonly { user_id: string; payout: number; balance: number }[]) {
  const round: FinishedRound = {
    id: rd.id,
    number: rd.result,
    color: rd.color,
    serverSeed: seed,
    seedHash: rd.server_seed_hash,
    drandRound: rd.drand_round,
    drandRandomness: rd.drand_randomness,
    chainId: rd.chain_id,
    chainIndex: rd.chain_index,
    finishedAt: finishedAt.toISOString(),
  };
  return {
    round,
    winners: paid.map((p) => ({ userId: p.user_id, payout: p.payout })),
    balances: new Map(paid.map((p) => [p.user_id, p.balance])),
  };
}
