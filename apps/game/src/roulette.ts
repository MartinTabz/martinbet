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
}

export class BetError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
    if (!(color in MULTIPLIER)) throw new BetError('Neplatná barva.');
    if (!Number.isSafeInteger(amount) || amount < MIN_BET) throw new BetError('Minimální sázka je 1 Martin.');
    if (amount > MAX_BET) throw new BetError('Maximální sázka je 100 000 Martinů.');
    const phase = this.round.phase;
    if (phase !== 'waiting' && phase !== 'betting') throw new BetError('Sázky jsou uzavřené, počkej na další kolo.');
    const now = Date.now();
    if (now - (this.lastBetAt.get(user.id) ?? 0) < 150) throw new BetError('Zpomal trochu.');
    this.lastBetAt.set(user.id, now);

    const round = this.round;
    const p = this.insertBet(round.id, user.id, color, amount);
    this.inflight.add(p);
    try {
      const { betId, balance } = await p;
      const bet: BetView = { id: betId, roundId: round.id, user, color, amount };
      round.bets.push(bet);
      this.events.bet(bet);
      if (round === this.round && round.phase === 'waiting') this.startBetting();
      return balance;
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
      if (!u) throw new BetError('Nemáš dost Martinů.');
      const [b] = await tx<{ id: number }[]>`
        insert into public.roulette_bets (round_id, user_id, color, amount)
        values (${roundId}, ${userId}, ${color}, ${amount}) returning id`;
      await tx`
        insert into public.ledger (user_id, delta, balance_after, reason, ref)
        values (${userId}, ${-amount}, ${u.balance}, 'bet', ${'roulette:' + roundId})`;
      await tx`update public.roulette_rounds set total_bet = total_bet + ${amount} where id = ${roundId}`;
      return { betId: b!.id, balance: u.balance };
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
    this.round = { ...round, phase: 'waiting', bettingEndsAt: null, drandRound: null, bets: [], roll: null };
    this.events.newRound(this.view());
    if (startCountdown) this.startBetting();
  }

  private startBetting() {
    const r = this.round;
    r.phase = 'betting';
    r.bettingEndsAt = Date.now() + TIMING.bettingMs;
    // A beacon round that is published only after betting closes.
    r.drandRound = drandRoundAt(r.bettingEndsAt) + 1;
    this.events.betting({ id: r.id, bettingEndsAt: r.bettingEndsAt, drandRound: r.drandRound });
    sql`update public.roulette_rounds set status = 'betting', betting_ends_at = ${new Date(r.bettingEndsAt)},
        drand_round = ${r.drandRound} where id = ${r.id}`.catch((e) => console.error('[roulette] betting update', e));
    this.timer = setTimeout(() => void this.lock().catch((e) => this.fail(e)), TIMING.bettingMs);
  }

  private async lock() {
    const r = this.round;
    r.phase = 'locked';
    await Promise.allSettled([...this.inflight]);

    if (r.bets.length === 0) {
      // Auto-started round that nobody joined: go idle and keep the same seed.
      r.phase = 'waiting';
      r.bettingEndsAt = null;
      r.drandRound = null;
      await sql`update public.roulette_rounds set status = 'waiting', betting_ends_at = null, drand_round = null where id = ${r.id}`;
      this.events.waiting({ id: r.id });
      return;
    }

    this.events.locked({ id: r.id });
    await sql`update public.roulette_rounds set status = 'locked' where id = ${r.id}`;

    let randomness: string;
    try {
      randomness = await fetchDrand(r.drandRound!);
    } catch (e) {
      console.error('[roulette] drand failed, refunding', e);
      this.events.balances(await this.cancel(r.id));
      this.events.notice('Nepodařilo se získat veřejnou náhodu (drand). Kolo je zrušené a sázky vrácené.');
      await sleep(1500);
      await this.newRound(false);
      return;
    }

    const res = await computeRoll(r.seed, randomness, r.id);
    await sql`update public.roulette_rounds set status = 'rolling', drand_randomness = ${randomness},
      result = ${res.number}, color = ${res.color}, roll_offset = ${res.offset} where id = ${r.id}`;

    r.phase = 'rolling';
    r.roll = { number: res.number, color: res.color, offset: res.offset, startAt: Date.now() + TIMING.rollLeadMs, duration: TIMING.rollMs };
    this.events.rolling({ id: r.id, roll: r.roll });

    await sleep(TIMING.rollLeadMs + TIMING.rollMs);
    await this.finish(r.id);

    r.phase = 'finished';
    await sleep(TIMING.resultMs);
    // Keep spinning while people play; go idle after an empty round.
    await this.newRound(true);
  }

  /** Pays out a rolled round and reveals its seed. Idempotent. */
  private async finish(roundId: number) {
    const { round, winners, balances } = await sql.begin(async (tx) => {
      const [rd] = await tx<{ id: number; color: Color; result: number; chain_id: number; chain_index: number; server_seed_hash: string; drand_round: number; drand_randomness: string; status: string }[]>`
        select * from public.roulette_rounds where id = ${roundId} for update`;
      if (!rd || rd.status !== 'rolling') throw new Error(`round ${roundId} not rolling`);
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
      const seed = await seedFor(rd.chain_id, rd.chain_index);
      const total = paid.reduce((s, p) => s + p.payout, 0);
      const [fin] = await tx<{ finished_at: Date }[]>`
        update public.roulette_rounds set status = 'finished', server_seed = ${seed}, total_payout = ${total}, finished_at = now()
        where id = ${roundId} returning finished_at`;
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
        finishedAt: fin!.finished_at.toISOString(),
      };
      return {
        round,
        winners: paid.map((p) => ({ userId: p.user_id, payout: p.payout })),
        balances: new Map(paid.map((p) => [p.user_id, p.balance])),
      };
    });
    this.history.push({ id: round.id, number: round.number, color: round.color });
    if (this.history.length > 100) this.history.shift();
    this.events.finished({ round, winners }, balances);
  }

  /** Refunds every bet of a round and marks it cancelled. */
  private async cancel(roundId: number) {
    const balances = await sql.begin(async (tx) => {
      const [rd] = await tx<{ chain_id: number; chain_index: number }[]>`
        select chain_id, chain_index from public.roulette_rounds where id = ${roundId} for update`;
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
      const seed = rd ? await seedFor(rd.chain_id, rd.chain_index) : null;
      await tx`update public.roulette_rounds set status = 'cancelled', server_seed = ${seed}, finished_at = now() where id = ${roundId}`;
      return new Map(refunds.map((r) => [r.id, r.balance]));
    });
    return balances;
  }

  /** After a restart: pay out rounds that were already rolled, refund the rest. */
  private async recover() {
    const open = await sql<{ id: number; status: string }[]>`
      select id, status from public.roulette_rounds where status in ('waiting', 'betting', 'locked', 'rolling') order by id`;
    for (const r of open) {
      if (r.status === 'rolling') {
        console.log(`[recover] finishing rolled round ${r.id}`);
        await this.finish(r.id).catch((e) => console.error('[recover] finish', e));
      } else {
        console.log(`[recover] cancelling round ${r.id} (${r.status})`);
        await this.cancel(r.id);
      }
    }
  }

  private fail(e: unknown) {
    console.error('[roulette] round crashed', e);
    const id = this.round.id;
    void (async () => {
      try {
        this.events.balances(await this.cancel(id));
        this.events.notice('Kolo se nepovedlo dokončit, sázky byly vráceny.');
      } catch (err) {
        console.error('[roulette] cancel after crash failed', err);
      }
      await sleep(2000);
      await this.newRound(false).catch((err) => {
        console.error('[roulette] cannot start a new round, exiting', err);
        process.exit(1);
      });
    })();
  }
}
