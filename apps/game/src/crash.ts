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
 *
 * A round that breaks is kept in `open` until its money is settled; no new round starts before that.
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
import { sql, type Tx } from './db';
import { seedFor, takeNextSeed } from './chain';
import { fetchDrand } from './drand';
import { UserError } from './errors';
import { toId } from './ids';
import { retry, sleep } from './retry';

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
  /** The cash-out (decided in memory) is also in the database. */
  saved: boolean;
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
  /** The money is done: every bet is paid, lost or refunded in the database. */
  settled: boolean;
}

/** A status change that did not find the round in the expected state must stop the round, not go unnoticed. */
async function changed(q: PromiseLike<readonly unknown[]>, what: string) {
  if ((await q).length === 0) throw new Error(what);
}

const HISTORY = 50;

export class Crash {
  private round: Round | null = null;
  /** Rounds that broke and still owe somebody money. */
  private open: Round[] = [];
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
    let failures = 0;
    try {
      // Open rounds are settled even when everybody has left.
      while (this.hasWatchers() || this.open.length > 0) {
        try {
          if (this.open.length > 0) {
            await this.settleOpen();
            await sleep(2000);
          } else {
            await this.playRound();
          }
          failures = 0;
        } catch (e) {
          console.error('[crash] round failed', e);
          this.clearAutoTimers();
          const r = this.round;
          if (r && !r.settled && !this.open.includes(r)) {
            r.phase = 'crashed';
            this.open.push(r);
          } else {
            await sleep(Math.min(30_000, 2000 * ++failures));
          }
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

  /** Brings broken rounds to their end: cash-outs that were already accepted are paid, the rest is settled from the database. */
  private async settleOpen() {
    await Promise.allSettled([...this.inflight]);
    for (let r = this.open[0]; r; r = this.open[0]) {
      await this.saveDecided(r);
      const { balances, refunded } = await settleAbandoned(r.id);
      r.settled = true;
      this.open.shift();
      for (const [userId, balance] of balances) this.events.balance(userId, balance);
      if (refunded) this.events.notice('Kolo Crash se nepovedlo dokončit, otevřené sázky byly vráceny.');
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
      settled: false,
    };
    this.round = r;
    this.events.round(this.view());
    await sleep(bettingEndsAt - Date.now());

    // --- lock ---
    r.phase = 'locked';
    this.events.locked({ id: r.id });
    await Promise.allSettled([...this.inflight]);
    await changed(
      sql`update public.crash_rounds set status = 'locked', drand_round = ${r.drandRound} where id = ${r.id} and status = 'betting' returning id`,
      `crash round ${r.id} cannot be locked`,
    );
    const randomness = await fetchDrand(r.drandRound, 20_000);
    const { x100 } = await computeCrash(r.seed, randomness, r.id);
    const startAt = Date.now() + CRASH_TIMING.startLeadMs;
    await changed(
      sql`update public.crash_rounds set status = 'running', drand_randomness = ${randomness}, crash_x100 = ${x100},
          started_at = ${new Date(startAt)} where id = ${r.id} and status = 'locked' returning id`,
      `crash round ${r.id} cannot start`,
    );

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
    await this.saveDecided(r);
    const serverSeed = await retry(() => this.finish(r));
    r.settled = true;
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

  /**
   * Marks the remaining bets as lost and reveals the seed. Safe to repeat. A bet we know nothing about
   * (it was written, but the answer got lost and the player saw an error) is refunded: nobody could cash it out.
   */
  private async finish(r: Round): Promise<string> {
    const { seed, balances } = await sql.begin(async (tx) => {
      const [rd] = await tx<{ status: string; chain_id: number; chain_index: number; server_seed: string | null }[]>`
        select status, chain_id, chain_index, server_seed from public.crash_rounds where id = ${r.id} for update`;
      if (rd?.status === 'finished') {
        // An earlier attempt went through and only its answer got lost: the refunded players still have to hear about it.
        const rows = await tx<{ id: string; balance: number }[]>`
          select id, balance from public.profiles
          where id in (select user_id from public.crash_bets where round_id = ${r.id} and cashout_x100 is null and payout > 0)`;
        return { seed: rd.server_seed!, balances: new Map(rows.map((u) => [u.id, u.balance])) };
      }
      if (rd?.status !== 'running') throw new Error(`crash round ${r.id} not running`);
      const unknown = await tx<Settled[]>`
        update public.crash_bets set payout = amount
        where round_id = ${r.id} and payout is null and not (id = any(${`{${r.bets.map((b) => b.id).join(',')}}`}::bigint[]))
        returning user_id, payout as delta, 'refund' as reason`;
      const balances = await credit(tx, r.id, unknown);
      await tx`update public.crash_bets set payout = 0 where round_id = ${r.id} and payout is null`;
      const seed = await seedFor(tx, rd.chain_id, rd.chain_index);
      await close(tx, r.id, 'finished', seed);
      return { seed, balances };
    });
    for (const [userId, balance] of balances) this.events.balance(userId, balance);
    return seed;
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
      const bet: Bet = { id: betId, roundId: r.id, user, amount, cashout: null, payout: null, auto, saved: false };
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
    this.settleCashout(r, bet, x).catch(() => {}); // logged; written before the round ends
  }

  /** Decides the cash-out right away (in memory), then writes it. The decision stands even when the write has to wait. */
  private async settleCashout(r: Round, bet: Bet, x: number) {
    bet.cashout = x;
    bet.payout = crashPayout(bet.amount, x);
    const p = retry(() => this.saveCashout(r, bet));
    this.inflight.add(p);
    try {
      const balance = await p;
      return { balance, cashout: bet.cashout, payout: bet.payout };
    } catch (e) {
      console.error('[crash] cash-out not written yet', bet.id, e);
      throw new UserError('Výběr platí, jen se ho zatím nepodařilo zapsat. Výhra se připíše, jakmile to půjde.');
    } finally {
      this.inflight.delete(p);
    }
  }

  /** Writes a decided cash-out and announces it. Safe to repeat: a bet that is already settled only reports what is stored. */
  private async saveCashout(r: Round, bet: Bet): Promise<number> {
    const [paid] = await sql<{ balance: number }[]>`
      with b as (
        update public.crash_bets set cashout_x100 = ${bet.cashout}, payout = ${bet.payout}
        where id = ${bet.id} and payout is null returning user_id
      ), u as (
        update public.profiles p set balance = p.balance + ${bet.payout} from b where p.id = b.user_id returning p.balance
      ), l as (
        insert into public.ledger (user_id, delta, balance_after, reason, ref)
        select ${bet.user.id}, ${bet.payout}, u.balance, 'payout', ${'crash:' + r.id} from u
      )
      select balance from u`;
    let balance = paid?.balance;
    if (balance === undefined) {
      const [old] = await sql<{ cashout: number | null; payout: number | null; balance: number }[]>`
        select b.cashout_x100 as cashout, b.payout, p.balance
        from public.crash_bets b join public.profiles p on p.id = b.user_id where b.id = ${bet.id}`;
      if (!old) {
        // The account was deleted during the round: nobody to pay, and the others' round must end.
        bet.saved = true;
        return 0;
      }
      if (old.payout === null) throw new Error(`crash bet ${bet.id} cannot be cashed out`);
      if (old.cashout !== bet.cashout || old.payout !== bet.payout) console.error(`[crash] bet ${bet.id} was settled differently`, old);
      balance = old.balance;
    }
    bet.saved = true;
    this.events.cashout({ roundId: r.id, betId: bet.id, userId: bet.user.id, cashout: bet.cashout!, payout: bet.payout! });
    this.events.balance(bet.user.id, balance);
    return balance;
  }

  /** Writes every accepted cash-out that is not in the database yet. The round must not end before that. */
  private async saveDecided(r: Round) {
    for (const bet of r.bets) if (bet.cashout !== null && !bet.saved) await retry(() => this.saveCashout(r, bet));
  }

  // --- recovery ----------------------------------------------------------------

  /** After a restart: settle rounds that were interrupted. */
  private async recover() {
    const open = await sql<{ id: number }[]>`
      select id from public.crash_rounds where status in ('betting', 'locked', 'running') order by id`;
    for (const r of open) {
      console.log(`[crash] recovering round ${r.id}`);
      await retry(() => settleAbandoned(r.id)).catch((e) => console.error('[crash] recover', r.id, e));
    }
  }

  async verify(id: unknown): Promise<CrashVerify> {
    const [r] = await sql<{ id: number; crash_x100: number; server_seed: string; server_seed_hash: string; drand_round: number; drand_randomness: string; chain_id: number; chain_index: number; finished_at: Date }[]>`
      select id, crash_x100, server_seed, server_seed_hash, drand_round, drand_randomness, chain_id, chain_index, finished_at
      from public.crash_rounds where id = ${toId(id)} and status = 'finished'`;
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

interface Settled {
  user_id: string;
  delta: number;
  reason: 'payout' | 'refund';
}

/** Pays settled bets out to their players and returns the new balances. */
async function credit(tx: Tx, roundId: number, settled: readonly Settled[]): Promise<Map<string, number>> {
  const balances = new Map<string, number>();
  for (const s of settled) {
    const [u] = await tx<{ balance: number }[]>`
      update public.profiles set balance = balance + ${s.delta} where id = ${s.user_id} returning balance`;
    if (!u) continue;
    await tx`insert into public.ledger (user_id, delta, balance_after, reason, ref)
             values (${s.user_id}, ${s.delta}, ${u.balance}, ${s.reason}, ${'crash:' + roundId})`;
    balances.set(s.user_id, u.balance);
  }
  return balances;
}

const close = (tx: Tx, roundId: number, status: 'finished' | 'cancelled', seed: string) => tx`
  update public.crash_rounds set status = ${status}, server_seed = ${seed}, finished_at = now(),
  total_payout = (select coalesce(sum(payout), 0) from public.crash_bets where round_id = ${roundId})
  where id = ${roundId}`;

/**
 * Settles a round that did not finish normally. Before the takeoff every bet is refunded. In flight,
 * automatic targets at or below the (already fixed) crash point are paid, everything else still open
 * is refunded. Returns the current balances of the players it paid. Safe to repeat: for a round that is
 * already closed it only reports what happened.
 */
async function settleAbandoned(roundId: number): Promise<{ balances: Map<string, number>; refunded: boolean }> {
  return sql.begin(async (tx) => {
    const [rd] = await tx<{ status: string; chain_id: number; chain_index: number; crash_x100: number | null }[]>`
      select status, chain_id, chain_index, crash_x100 from public.crash_rounds where id = ${roundId} for update`;
    if (!rd || rd.status === 'finished' || rd.status === 'cancelled') {
      const rows = await tx<{ user_id: string; balance: number; refund: boolean }[]>`
        select b.user_id, p.balance, b.cashout_x100 is null as refund
        from public.crash_bets b join public.profiles p on p.id = b.user_id where b.round_id = ${roundId} and b.payout > 0`;
      return { balances: new Map(rows.map((r) => [r.user_id, r.balance])), refunded: rows.some((r) => r.refund) };
    }
    const crash = rd.status === 'running' ? rd.crash_x100 : null;

    const settled = await tx<Settled[]>`
      update public.crash_bets set
        cashout_x100 = case when ${crash}::int is not null and auto_x100 <= ${crash}::int then auto_x100 end,
        payout = case when ${crash}::int is not null and auto_x100 <= ${crash}::int then floor(amount * auto_x100 / 100.0)::bigint else amount end
      where round_id = ${roundId} and payout is null
      returning user_id, payout as delta, case when cashout_x100 is not null then 'payout' else 'refund' end as reason`;
    const balances = await credit(tx, roundId, settled);
    const seed = await seedFor(tx, rd.chain_id, rd.chain_index);
    await close(tx, roundId, crash !== null ? 'finished' : 'cancelled', seed);
    return { balances, refunded: settled.some((s) => s.reason === 'refund') };
  });
}
