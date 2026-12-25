/**
 * Plinko. A drop has no running state: the result is known the moment the bet is placed, so the
 * bet, the payout and the ledger entry are written in one statement (~25 ms) and the browser
 * animates the ball meanwhile. Drops of one player are processed one after another, so every drop
 * uses the seed whose hash the player already received with the previous answer.
 */
import { createHash, randomBytes } from 'node:crypto';
import {
  MAX_BET,
  MIN_BET,
  isPlinkoRisk,
  isPlinkoRows,
  plinkoMultiplier100,
  plinkoPath,
  plinkoPayout,
  type PlinkoDrop,
  type PlinkoResponse,
  type PlinkoRisk,
  type PlinkoVerify,
} from '@martinbet/shared';
import { sql } from './db';
import { UserError } from './errors';
import { toId } from './ids';
import { findWritten } from './retry';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const nextSeeds = new Map<string, { seed: string; hash: string }>();
const queues = new Map<string, { chain: Promise<unknown>; size: number }>();
const MAX_QUEUE = 8;

function nextSeed(userId: string) {
  let s = nextSeeds.get(userId);
  if (!s) {
    const seed = randomBytes(32).toString('hex');
    s = { seed, hash: sha(seed) };
    nextSeeds.set(userId, s);
  }
  return s;
}

export function state(userId: string) {
  return { nextSeedHash: nextSeed(userId).hash };
}

export function drop(userId: string, p: { bet?: unknown; risk?: unknown; rows?: unknown; clientSeed?: unknown }): Promise<PlinkoResponse> {
  const bet = Number(p.bet);
  const rows = Number(p.rows);
  const risk = p.risk;
  if (!Number.isSafeInteger(bet) || bet < MIN_BET) throw new UserError('Minimální sázka je 1 Martin.');
  if (bet > MAX_BET) throw new UserError('Maximální sázka je 100 000 Martinů.');
  if (!isPlinkoRisk(risk)) throw new UserError('Neplatné riziko.');
  if (!isPlinkoRows(rows)) throw new UserError('Počet řad musí být 8 až 16.');
  const clientSeed = typeof p.clientSeed === 'string' && /^[\w-]{1,64}$/.test(p.clientSeed) ? p.clientSeed : randomBytes(12).toString('hex');

  let q = queues.get(userId);
  if (!q) queues.set(userId, (q = { chain: Promise.resolve(), size: 0 }));
  if (q.size >= MAX_QUEUE) throw new UserError('Zpomal, kuličky ještě padají.');
  const queue = q;
  queue.size++;
  const run = queue.chain.then(() => settle(userId, bet, risk, rows, clientSeed));
  queue.chain = run.catch(() => {}).finally(() => {
    queue.size--;
    if (queue.size === 0 && queues.get(userId) === queue) queues.delete(userId);
  });
  return run;
}

async function settle(userId: string, bet: number, risk: PlinkoRisk, rows: number, clientSeed: string): Promise<PlinkoResponse> {
  const { seed, hash } = nextSeed(userId);
  // Never used twice: when the answer gets lost the drop may be saved, and with it the seed is public.
  nextSeeds.delete(userId);
  const path = await plinkoPath(seed, clientSeed, rows);
  const slot = path.reduce((a, b) => a + b, 0);
  const m100 = plinkoMultiplier100(risk, rows, slot);
  const payout = plinkoPayout(bet, m100);
  const net = payout - bet;

  const [row] = await sql<{ id: number; balance: number }[]>`
    with u as (
      update public.profiles set balance = balance + ${net}
      where id = ${userId} and status = 'active' and balance >= ${bet}
      returning balance
    ), d as (
      insert into public.plinko_drops (user_id, bet, risk, rows, slot, multiplier_x100, payout, server_seed, server_seed_hash, client_seed)
      select ${userId}, ${bet}, ${risk}, ${rows}, ${slot}, ${m100}, ${payout}, ${seed}, ${hash}, ${clientSeed} from u
      returning id
    ), l as (
      insert into public.ledger (user_id, delta, balance_after, reason, ref)
      select ${userId}, ${net}, u.balance, ${net > 0 ? 'payout' : 'bet'}, 'plinko:' || d.id from u, d
    )
    select d.id, u.balance from u, d`.catch((e) =>
    findWritten(
      e,
      () => sql<{ id: number; balance: number }[]>`
        select d.id, p.balance from public.plinko_drops d join public.profiles p on p.id = d.user_id
        where d.user_id = ${userId} and d.server_seed = ${seed}`,
    ),
  );
  if (!row) {
    nextSeeds.set(userId, { seed, hash }); // unused, stays committed for the next drop
    throw new UserError('Nemáš dost Martinů.');
  }

  const drop: PlinkoDrop = { id: row.id, bet, risk, rows, path, slot, multiplier: m100 / 100, payout, serverSeed: seed, seedHash: hash, clientSeed };
  return { drop, balance: row.balance, nextSeedHash: nextSeed(userId).hash };
}

export async function verify(id: unknown): Promise<PlinkoVerify> {
  const [r] = await sql<{ id: number; username: string; bet: number; risk: PlinkoRisk; rows: number; slot: number; multiplier_x100: number; payout: number; server_seed: string; server_seed_hash: string; client_seed: string; created_at: Date }[]>`
    select d.id, p.username, d.bet, d.risk, d.rows, d.slot, d.multiplier_x100, d.payout, d.server_seed, d.server_seed_hash, d.client_seed, d.created_at
    from public.plinko_drops d join public.profiles p on p.id = d.user_id
    where d.id = ${toId(id)}`;
  if (!r) throw new UserError('Hra neexistuje.');
  return {
    id: r.id,
    player: r.username,
    bet: r.bet,
    risk: r.risk,
    rows: r.rows,
    path: await plinkoPath(r.server_seed, r.client_seed, r.rows),
    slot: r.slot,
    multiplier: r.multiplier_x100 / 100,
    payout: r.payout,
    serverSeed: r.server_seed,
    seedHash: r.server_seed_hash,
    clientSeed: r.client_seed,
    createdAt: r.created_at.toISOString(),
  };
}
