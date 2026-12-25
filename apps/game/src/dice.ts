/**
 * Dice (Kostky). A roll has no running state: the result is known the moment the bet is placed, so
 * the bet, the payout and the ledger entry are written in one statement. Rolls of one player are
 * processed one after another, so every roll uses the seed whose hash the player already received
 * with the previous answer.
 */
import { createHash, randomBytes } from 'node:crypto';
import {
  MAX_BET,
  MIN_BET,
  diceMultiplierX,
  dicePayout,
  diceRoll,
  diceWinCount,
  diceWins,
  isDiceSide,
  isDiceTarget,
  type DiceBet,
  type DiceResponse,
  type DiceSide,
  type DiceVerify,
} from '@martinbet/shared';
import { sql } from './db';
import { UserError } from './errors';
import { toId } from './ids';
import { findWritten } from './retry';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const nextSeeds = new Map<string, { seed: string; hash: string }>();
const queues = new Map<string, { chain: Promise<unknown>; size: number }>();
const MAX_QUEUE = 4;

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

export function bet(userId: string, p: { bet?: unknown; side?: unknown; target?: unknown; clientSeed?: unknown }): Promise<DiceResponse> {
  const amount = Number(p.bet);
  const target = Number(p.target);
  const side = p.side;
  if (!Number.isSafeInteger(amount) || amount < MIN_BET) throw new UserError('Minimální sázka je 1 Martin.');
  if (amount > MAX_BET) throw new UserError('Maximální sázka je 100 000 Martinů.');
  if (!isDiceSide(side)) throw new UserError('Vyber, jestli sázíš nad, nebo pod.');
  if (!isDiceTarget(target, side)) throw new UserError('Šance na výhru musí být 0,01 až 98 %.');
  const clientSeed = typeof p.clientSeed === 'string' && /^[\w-]{1,64}$/.test(p.clientSeed) ? p.clientSeed : randomBytes(12).toString('hex');

  let q = queues.get(userId);
  if (!q) queues.set(userId, (q = { chain: Promise.resolve(), size: 0 }));
  if (q.size >= MAX_QUEUE) throw new UserError('Zpomal, kostky se ještě kutálí.');
  const queue = q;
  queue.size++;
  const run = queue.chain.then(() => settle(userId, amount, side, target, clientSeed));
  queue.chain = run.catch(() => {}).finally(() => {
    queue.size--;
    if (queue.size === 0 && queues.get(userId) === queue) queues.delete(userId);
  });
  return run;
}

async function settle(userId: string, amount: number, side: DiceSide, target: number, clientSeed: string): Promise<DiceResponse> {
  const { seed, hash } = nextSeed(userId);
  // Never used twice: when the answer gets lost the roll may be saved, and with it the seed is public.
  nextSeeds.delete(userId);
  const roll = await diceRoll(seed, clientSeed);
  const multiplierX = diceMultiplierX(diceWinCount(target, side));
  const win = diceWins(roll, target, side);
  const payout = win ? dicePayout(amount, multiplierX) : 0;
  const net = payout - amount;

  const [row] = await sql<{ id: number; balance: number }[]>`
    with u as (
      update public.profiles set balance = balance + ${net}
      where id = ${userId} and status = 'active' and balance >= ${amount}
      returning balance
    ), d as (
      insert into public.dice_rolls (user_id, bet, side, target, roll, multiplier_x10000, payout, server_seed, server_seed_hash, client_seed)
      select ${userId}, ${amount}, ${side}, ${target}, ${roll}, ${multiplierX}, ${payout}, ${seed}, ${hash}, ${clientSeed} from u
      returning id
    ), l as (
      insert into public.ledger (user_id, delta, balance_after, reason, ref)
      select ${userId}, ${net}, u.balance, ${net > 0 ? 'payout' : 'bet'}, 'dice:' || d.id from u, d
    )
    select d.id, u.balance from u, d`.catch((e) =>
    findWritten(
      e,
      () => sql<{ id: number; balance: number }[]>`
        select d.id, p.balance from public.dice_rolls d join public.profiles p on p.id = d.user_id
        where d.user_id = ${userId} and d.server_seed = ${seed}`,
    ),
  );
  if (!row) {
    nextSeeds.set(userId, { seed, hash }); // unused, stays committed for the next roll
    throw new UserError('Nemáš dost Martinů.');
  }

  const result: DiceBet = { id: row.id, bet: amount, side, target, roll, win, multiplierX, payout, serverSeed: seed, seedHash: hash, clientSeed };
  return { bet: result, balance: row.balance, nextSeedHash: nextSeed(userId).hash };
}

export async function verify(id: unknown): Promise<DiceVerify> {
  const [r] = await sql<{ id: number; username: string; bet: number; side: DiceSide; target: number; roll: number; multiplier_x10000: number; payout: number; server_seed: string; server_seed_hash: string; client_seed: string; created_at: Date }[]>`
    select d.id, p.username, d.bet, d.side, d.target, d.roll, d.multiplier_x10000, d.payout, d.server_seed, d.server_seed_hash, d.client_seed, d.created_at
    from public.dice_rolls d join public.profiles p on p.id = d.user_id
    where d.id = ${toId(id)}`;
  if (!r) throw new UserError('Hra neexistuje.');
  return {
    id: r.id,
    player: r.username,
    bet: r.bet,
    side: r.side,
    target: r.target,
    roll: r.roll,
    win: diceWins(r.roll, r.target, r.side),
    multiplierX: r.multiplier_x10000,
    payout: r.payout,
    serverSeed: r.server_seed,
    seedHash: r.server_seed_hash,
    clientSeed: r.client_seed,
    createdAt: r.created_at.toISOString(),
  };
}
