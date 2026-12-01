/**
 * Crash: one shared round for everyone watching the crash page.
 *
 *   betting (15 s) → locked (drand beacon) → running (multiplier climbs) → crashed (3,5 s) → betting …
 *
 * Rounds are played only while somebody is in the crash room; otherwise the game idles. The crash
 * point is computed when betting closes (server seed from the hash chain + drand), the takeoff time
 * is broadcast and every client draws the curve from its synced clock, so no ticks are sent.
 *
 * Money: a bet is one statement (balance, bet row, ledger). A cash-out is decided in memory at the
 * moment the request arrives (server time is the referee) and then written in one statement.
 * Automatic targets are paid exactly at their multiplier when the curve gets there.
 */
import {
  CRASH_MAX_X100,
  CRASH_MIN_AUTO_X100,
  CRASH_TIMING,
  MAX_BET,
  MIN_BET,
  computeCrash,
  crashMsFor,
  crashPayout,
  crashX100At,
  drandRoundAt,
  type CrashBetView,
  type CrashEnd,
  type CrashHistoryItem,
  type CrashPhase,
  type CrashRoundView,
  type CrashState,
  type CrashVerify,
  type PublicUser,
} from '@martinbet/shared';
import { sql } from './db';
import { seedFor, takeNextSeed } from './chain';
import { fetchDrand } from './drand';
import { UserError } from './wallet';

export interface CrashEvents {
  round(r: CrashRoundView): void;
  bet(b: CrashBetView): void;
  locked(r: { id: number }): void;
  run(r: { id: number; startAt: number }): void;
  cashout(r: { roundId: number; betId: number; userId: string; cashout: number; payout: number }): void;
  end(r: CrashEnd): void;
  idle(): void;
  balance(userId: string, balance: number): void;
  notice(msg: string): void;
}

interface Bet extends CrashBetView {
  auto: number | null;
}

interface Round {
  id: number;
  chainId: number;
  chainIndex: number;
  seed: string;
  seedHash: string;
  phase: CrashPhase;
  bettingEndsAt: number;
  drandRound: number;
  startAt: number | null;
  /** Crash point, known to the server from the lock on, public after the crash. */
  crashX100: number | null;
  crashAt: number | null;
  bets: Bet[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const HISTORY = 50;

export class Crash {
  private round: Round | null = null;
  private history: CrashHistoryItem[] = [];
  private inflight = new Set<Promise<unknown>>();
  /** Users whose bet is being written right now (one bet per round). */
  private placing = new Set<string>();
  private looping = false;
  private autoTimers: NodeJS.Timeout[] = [];

  constructor(
    private events: CrashEvents,
    private hasWatchers: () => boolean,
  ) {}

  async start() {
    await this.recover();
    const rows = await sql<{ id: number; crash_x100: number }[]>`
      select id, crash_x100 from public.crash_rounds where status = 'finished' order by id desc limit ${HISTORY}`;
    this.history = rows.reverse().map((r) => ({ id: r.id, crash: r.crash_x100 }));
    this.wake();
  }

  /** Someone joined the room: start playing if idle. */
  wake() {
    if (!this.looping && this.hasWatchers()) void this.loop();
  }

  view(): CrashRoundView {
    const r = this.round;
    if (!r) {
      return { id: 0, phase: 'idle', seedHash: '', drandRound: null, bettingEndsAt: null, startAt: null, crash: null, bets: [] };
    }
    return {
      id: r.id,
      phase: r.phase,
      seedHash: r.seedHash,
      drandRound: r.drandRound,
      bettingEndsAt: r.bettingEndsAt,
      startAt: r.phase === 'running' || r.phase === 'crashed' ? r.startAt : null,
      crash: r.phase === 'crashed' ? r.crashX100 : null,
      bets: r.bets.map(publicBet),
    };
  }

  state(userId: string): CrashState {
    const mine = this.round?.bets.find((b) => b.user.id === userId);
    return { round: this.view(), history: this.history, myAuto: mine?.auto ?? null, serverTime: Date.now() };
  }

  // --- the loop ----------------------------------------------------------------

  private async loop() {
    this.looping = true;
    try {
      while (this.hasWatchers()) {
        try {
          await this.playRound();
        } catch (e) {
          console.error('[crash] round failed', e);
          // Whatever is left open (drand down, DB hiccup…) is settled from the database.
          this.clearAutoTimers();
          const r = this.round;
          if (r) {
            r.phase = 'crashed';
            try {
              await Promise.allSettled([...this.inflight]);
              const balances = await settleAbandoned(r.id);
              for (const [userId, balance] of balances) this.events.balance(userId, balance);
              if (balances.size > 0) this.events.notice('Kolo Crash se nepovedlo dokončit, otevřené sázky byly vráceny.');
            } catch (err) {
              console.error('[crash] cannot settle round', r.id, err);
            }
          }
          await sleep(2000);
        }
      }
    } finally {
      this.clearAutoTimers();
      this.round = null;
      this.looping = false;
      this.events.idle();
      // Someone may have joined in the meantime.
      this.wake();
    }
  }

  private async playRound() {
    const bettingEndsAt = Date.now() + CRASH_TIMING.bettingMs;
    const created = await sql.begin(async (tx) => {
      const s = await takeNextSeed(tx, 'crash');
      const [row] = await tx<{ id: number }[]>`
        insert into public.crash_rounds (chain_id, chain_index, server_seed_hash, status, betting_ends_at)
        values (${s.chainId}, ${s.chainIndex}, ${s.seedHash}, 'betting', ${new Date(bettingEndsAt)}) returning id`;
      return { id: row!.id, chainId: s.chainId, chainIndex: s.chainIndex, seed: s.seed, seedHash: s.seedHash };
    });
    const r: Round = {
      ...created,
      phase: 'betting',
      bettingEndsAt,
      // A beacon round that is published only after betting closes.
      drandRound: drandRoundAt(bettingEndsAt) + 1,
      startAt: null,
      crashX100: null,
      crashAt: null,
      bets: [],
    };
    this.round = r;
    this.events.round(this.view());
    await sleep(bettingEndsAt - Date.now());

    // --- lock ---
    r.phase = 'locked';
    this.events.locked({ id: r.id });
    await Promise.allSettled([...this.inflight]);
    await sql`update public.crash_rounds set status = 'locked', drand_round = ${r.drandRound} where id = ${r.id}`;
    const randomness = await fetchDrand(r.drandRound, 20_000);
    const { x100 } = await computeCrash(r.seed, randomness, r.id);
    const startAt = Date.now() + CRASH_TIMING.startLeadMs;
    await sql`update public.crash_rounds set status = 'running', drand_randomness = ${randomness}, crash_x100 = ${x100},
              started_at = ${new Date(startAt)} where id = ${r.id}`;

    // --- run ---
    r.crashX100 = x100;
    r.startAt = startAt;
    r.crashAt = r.startAt + crashMsFor(x100);
    r.phase = 'running';
    this.events.run({ id: r.id, startAt: r.startAt });
    for (const bet of r.bets) {
      if (bet.auto !== null && bet.auto <= x100) {
        const auto = bet.auto;
        this.autoTimers.push(setTimeout(() => this.autoCashout(r, bet, auto), r.startAt + crashMsFor(auto) - Date.now()));
      }
    }
    await sleep(r.crashAt - Date.now());

    // --- crash ---
    r.phase = 'crashed'; // from now on manual cash-outs are refused
    this.clearAutoTimers();
    // Targets equal to the crash point (or timers running late) still win.
    for (const bet of r.bets) if (bet.cashout === null && bet.auto !== null && bet.auto <= x100) this.autoCashout(r, bet, bet.auto);
    await Promise.allSettled([...this.inflight]);
    const serverSeed = await this.finish(r.id);
    for (const bet of r.bets) if (bet.cashout === null) bet.payout = 0;
    this.history.push({ id: r.id, crash: x100 });
    if (this.history.length > HISTORY) this.history.shift();
    this.events.end({ id: r.id, crash: x100, serverSeed, at: r.crashAt });
    await sleep(CRASH_TIMING.resultMs);
  }

  private clearAutoTimers() {
    for (const t of this.autoTimers) clearTimeout(t);
    this.autoTimers = [];
  }

  /** Marks the remaining bets as lost and reveals the seed. */
  private async finish(roundId: number): Promise<string> {
    return sql.begin(async (tx) => {
      const [rd] = await tx<{ chain_id: number; chain_index: number }[]>`
        select chain_id, chain_index from public.crash_rounds where id = ${roundId} and status = 'running' for update`;
      if (!rd) throw new Error(`crash round ${roundId} not running`);
      await tx`update public.crash_bets set payout = 0 where round_id = ${roundId} and payout is null`;
      const seed = await seedFor(rd.chain_id, rd.chain_index);
      await tx`update public.crash_rounds set status = 'finished', server_seed = ${seed}, finished_at = now(),
               total_payout = (select coalesce(sum(payout), 0) from public.crash_bets where round_id = ${roundId})
               where id = ${roundId}`;
      return seed;
    });
  }

  // --- bets --------------------------------------------------------------------

  async placeBet(user: PublicUser, amount: number, auto: number | null): Promise<{ balance: number; bet: CrashBetView }> {
    if (!Number.isSafeInteger(amount) || amount < MIN_BET) throw new UserError('Minimální sázka je 1 Martin.');
    if (amount > MAX_BET) throw new UserError('Maximální sázka je 100 000 Martinů.');
    if (auto !== null && (!Number.isSafeInteger(auto) || auto < CRASH_MIN_AUTO_X100 || auto > CRASH_MAX_X100)) {
      throw new UserError('Automatický výběr musí být od 1,01× do 10 000×.');
    }
    const r = this.round;
    if (!r || r.phase !== 'betting' || Date.now() >= r.bettingEndsAt) throw new UserError('Sázky jsou uzavřené, počkej na další kolo.');
    if (this.placing.has(user.id) || r.bets.some((b) => b.user.id === user.id)) throw new UserError('V tomhle kole už sázku máš.');

    this.placing.add(user.id);
    const p = insertBet(r.id, user.id, amount, auto);
    this.inflight.add(p);
    try {
      const { betId, balance } = await p;
      const bet: Bet = { id: betId, roundId: r.id, user, amount, cashout: null, payout: null, auto };
      r.bets.push(bet);
      this.events.bet(publicBet(bet));
      return { balance, bet: publicBet(bet) };
    } finally {
      this.inflight.delete(p);
      this.placing.delete(user.id);
    }
  }

  async cashout(userId: string): Promise<{ balance: number; cashout: number; payout: number }> {
    const now = Date.now();
    const r = this.round;
    const bet = r?.bets.find((b) => b.user.id === userId);
    if (!r || !bet) throw new UserError('V tomhle kole nemáš sázku.');
    if (bet.cashout !== null) throw new UserError('Už jsi vybral.');
    if (r.phase !== 'running' || r.startAt === null || r.crashAt === null || r.crashX100 === null) {
      throw new UserError(r.phase === 'crashed' ? 'Pozdě – už to spadlo.' : 'Ještě to neodstartovalo.');
    }
    if (now < r.startAt) throw new UserError('Ještě to neodstartovalo.');
    if (now >= r.crashAt) throw new UserError('Pozdě – už to spadlo.');
    const x = Math.min(crashX100At(now - r.startAt), r.crashX100);
    return this.settleCashout(r, bet, x);
  }

  private autoCashout(r: Round, bet: Bet, x: number) {
    if (bet.cashout !== null) return;
    this.settleCashout(r, bet, x).catch((e) => console.error('[crash] auto cash-out failed', bet.id, e));
  }

  /** Decides the cash-out right away (in memory), then writes it. */
  private async settleCashout(r: Round, bet: Bet, x: number) {
    const payout = crashPayout(bet.amount, x);
    bet.cashout = x;
    bet.payout = payout;
    const p = sql<{ balance: number }[]>`
      with b as (
        update public.crash_bets set cashout_x100 = ${x}, payout = ${payout}
        where id = ${bet.id} and payout is null returning user_id
      ), u as (
        update public.profiles p set balance = p.balance + ${payout} from b where p.id = b.user_id returning p.balance
      ), l as (
        insert into public.ledger (user_id, delta, balance_after, reason, ref)
        select ${bet.user.id}, ${payout}, u.balance, 'payout', ${'crash:' + r.id} from u
      )
      select balance from u`;
    this.inflight.add(p);
    try {
      const [row] = await p;
      if (!row) throw new Error(`crash bet ${bet.id} already settled`);
      this.events.cashout({ roundId: r.id, betId: bet.id, userId: bet.user.id, cashout: x, payout });
      this.events.balance(bet.user.id, row.balance);
      return { balance: row.balance, cashout: x, payout };
    } catch (e) {
      if (r.phase === 'running') {
        bet.cashout = null;
        bet.payout = null;
      }
      throw e;
    } finally {
      this.inflight.delete(p);
    }
  }

  // --- recovery ----------------------------------------------------------------

  /** After a restart: settle rounds that were interrupted. */
  private async recover() {
    const open = await sql<{ id: number }[]>`
      select id from public.crash_rounds where status in ('betting', 'locked', 'running') order by id`;
    for (const r of open) {
      console.log(`[crash] recovering round ${r.id}`);
      await settleAbandoned(r.id).catch((e) => console.error('[crash] recover', r.id, e));
    }
  }

  async verify(id: unknown): Promise<CrashVerify> {
    const [r] = await sql<{ id: number; crash_x100: number; server_seed: string; server_seed_hash: string; drand_round: number; drand_randomness: string; chain_id: number; chain_index: number; finished_at: Date }[]>`
      select id, crash_x100, server_seed, server_seed_hash, drand_round, drand_randomness, chain_id, chain_index, finished_at
      from public.crash_rounds where id = ${Number(id) || 0} and status = 'finished'`;
    if (!r) throw new UserError('Kolo neexistuje nebo ještě neskončilo.');
    const bets = await sql<{ user: string; amount: number; cashout: number | null; payout: number }[]>`
      select p.username as user, b.amount, b.cashout_x100 as cashout, coalesce(b.payout, 0) as payout
      from public.crash_bets b join public.profiles p on p.id = b.user_id
      where b.round_id = ${r.id} order by b.payout desc nulls last, b.id`;
    return {
      id: r.id,
      crash: r.crash_x100,
      serverSeed: r.server_seed,
      seedHash: r.server_seed_hash,
      drandRound: r.drand_round,
      drandRandomness: r.drand_randomness,
      chainId: r.chain_id,
      chainIndex: r.chain_index,
      finishedAt: r.finished_at.toISOString(),
      bets: [...bets],
    };
  }
}

function publicBet(b: Bet): CrashBetView {
  return { id: b.id, roundId: b.roundId, user: b.user, amount: b.amount, cashout: b.cashout, payout: b.payout };
}

async function insertBet(roundId: number, userId: string, amount: number, auto: number | null) {
  try {
    const [row] = await sql<{ id: number; balance: number }[]>`
      with u as (
        update public.profiles set balance = balance - ${amount}
        where id = ${userId} and status = 'active' and balance >= ${amount}
        returning balance
      ), b as (
        insert into public.crash_bets (round_id, user_id, amount, auto_x100)
        select ${roundId}, ${userId}, ${amount}, ${auto}::int from u
        returning id
      ), l as (
        insert into public.ledger (user_id, delta, balance_after, reason, ref)
        select ${userId}, ${-amount}, u.balance, 'bet', ${'crash:' + roundId} from u
      ), t as (
        update public.crash_rounds set total_bet = total_bet + ${amount} where id = ${roundId} and exists (select 1 from b)
      )
      select b.id, u.balance from u, b`;
    if (!row) throw new UserError('Nemáš dost Martinů.');
    return { betId: row.id, balance: row.balance };
  } catch (e) {
    if ((e as { code?: string }).code === '23505') throw new UserError('V tomhle kole už sázku máš.');
    throw e;
  }
}

/**
 * Settles a round that did not finish normally. Before the takeoff every bet is refunded. In flight,
 * automatic targets at or below the (already fixed) crash point are paid, everything else still open
 * is refunded. Returns the new balances. Idempotent.
 */
async function settleAbandoned(roundId: number): Promise<Map<string, number>> {
  return sql.begin(async (tx) => {
    const [rd] = await tx<{ status: string; chain_id: number; chain_index: number; crash_x100: number | null }[]>`
      select status, chain_id, chain_index, crash_x100 from public.crash_rounds where id = ${roundId} for update`;
    if (!rd || rd.status === 'finished' || rd.status === 'cancelled') return new Map();
    const crash = rd.status === 'running' ? rd.crash_x100 : null;

    const settled = await tx<{ user_id: string; delta: number; reason: 'payout' | 'refund' }[]>`
      update public.crash_bets set
        cashout_x100 = case when ${crash}::int is not null and auto_x100 <= ${crash}::int then auto_x100 end,
        payout = case when ${crash}::int is not null and auto_x100 <= ${crash}::int then floor(amount * auto_x100 / 100.0)::bigint else amount end
      where round_id = ${roundId} and payout is null
      returning user_id, payout as delta, case when cashout_x100 is not null then 'payout' else 'refund' end as reason`;

    const balances = new Map<string, number>();
    for (const s of settled) {
      const [u] = await tx<{ balance: number }[]>`
        update public.profiles set balance = balance + ${s.delta} where id = ${s.user_id} returning balance`;
      if (!u) continue;
      await tx`insert into public.ledger (user_id, delta, balance_after, reason, ref)
               values (${s.user_id}, ${s.delta}, ${u.balance}, ${s.reason}, ${'crash:' + roundId})`;
      balances.set(s.user_id, u.balance);
    }
    const seed = await seedFor(rd.chain_id, rd.chain_index);
    await tx`update public.crash_rounds set status = ${crash !== null ? 'finished' : 'cancelled'}, server_seed = ${seed}, finished_at = now(),
             total_payout = (select coalesce(sum(payout), 0) from public.crash_bets where round_id = ${roundId})
             where id = ${roundId}`;
    return balances;
  });
}
