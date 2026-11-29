/**
 * Mines. Active games live in memory, so a reveal is answered without touching the database
 * (one WebSocket round trip, ~20 ms). Reveals and busts are persisted in the background, in order;
 * only starting and cashing out wait for Postgres, each as a single statement.
 */
import { createHash, randomBytes } from 'node:crypto';
import {
  MAX_BET,
  MIN_BET,
  MINES_MAX_PAYOUT,
  MINES_MIN,
  isMinesGrid,
  minePositions,
  minesMultiplier,
  minesPayout,
  type MinesGame,
  type MinesState,
  type MinesVerify,
} from '@martinbet/shared';
import { sql } from './db';
import { UserError } from './wallet';

interface Game {
  id: number;
  userId: string;
  bet: number;
  tiles: number;
  mines: number;
  seed: string;
  seedHash: string;
  clientSeed: string;
  positions: Set<number>;
  revealed: number[];
  /** Cashing out: no more reveals. */
  closing: boolean;
  /** Background writes, in order. */
  chain: Promise<unknown>;
}

const games = new Map<string, Game>();
const nextSeeds = new Map<string, { seed: string; hash: string }>();

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const pgArray = (a: number[]) => `{${a.join(',')}}`;

function nextSeed(userId: string) {
  let s = nextSeeds.get(userId);
  if (!s) {
    const seed = randomBytes(32).toString('hex');
    s = { seed, hash: sha(seed) };
    nextSeeds.set(userId, s);
  }
  return s;
}

function view(g: Game, end?: { status: 'cashed' | 'busted'; payout: number; hit?: number }): MinesGame {
  const safe = g.revealed.length;
  const left = g.tiles - g.mines - safe;
  return {
    id: g.id,
    bet: g.bet,
    tiles: g.tiles,
    mines: g.mines,
    revealed: [...g.revealed],
    status: end?.status ?? 'active',
    multiplier: minesMultiplier(g.mines, safe, g.tiles),
    nextMultiplier: left > 0 ? minesMultiplier(g.mines, safe + 1, g.tiles) : null,
    payout: end ? end.payout : minesPayout(g.bet, g.mines, safe, g.tiles),
    seedHash: g.seedHash,
    clientSeed: g.clientSeed,
    ...(end ? { minePositions: [...g.positions].sort((a, b) => a - b), serverSeed: g.seed, hit: end.hit } : {}),
  };
}

function persist(g: Game, fn: () => Promise<unknown>) {
  g.chain = g.chain.then(fn).catch((e) => console.error(`[mines] write for game ${g.id} failed`, e));
}

export function state(userId: string): MinesState {
  const g = games.get(userId);
  return { game: g ? view(g) : null, nextSeedHash: nextSeed(userId).hash };
}

export async function start(userId: string, p: { bet?: unknown; tiles?: unknown; mines?: unknown; clientSeed?: unknown }) {
  const bet = Number(p.bet);
  const tiles = p.tiles === undefined ? 25 : Number(p.tiles);
  const mines = Number(p.mines);
  if (!isMinesGrid(tiles)) throw new UserError('Neplatná velikost pole.');
  if (!Number.isSafeInteger(bet) || bet < MIN_BET) throw new UserError('Minimální sázka je 1 Martin.');
  if (bet > MAX_BET) throw new UserError('Maximální sázka je 100 000 Martinů.');
  if (!Number.isInteger(mines) || mines < MINES_MIN || mines > tiles - 1) throw new UserError(`Počet min musí být 1 až ${tiles - 1}.`);
  if (games.has(userId)) throw new UserError('Už máš rozehranou hru.');
  const clientSeed = typeof p.clientSeed === 'string' && /^[\w-]{1,64}$/.test(p.clientSeed) ? p.clientSeed : randomBytes(12).toString('hex');

  const { seed, hash } = nextSeed(userId);
  nextSeeds.delete(userId);

  const [row] = await sql<{ id: number; balance: number }[]>`
    with u as (
      update public.profiles set balance = balance - ${bet}
      where id = ${userId} and status = 'active' and balance >= ${bet}
      returning balance
    ), g as (
      insert into public.mines_games (user_id, bet, tiles, mines, server_seed, server_seed_hash, client_seed)
      select ${userId}, ${bet}, ${tiles}, ${mines}, ${seed}, ${hash}, ${clientSeed} from u
      returning id
    ), l as (
      insert into public.ledger (user_id, delta, balance_after, reason, ref)
      select ${userId}, ${-bet}, u.balance, 'bet', 'mines:' || g.id from u, g
    )
    select g.id, u.balance from u, g`.catch((e: { code?: string }) => {
    if (e.code === '23505') throw new UserError('Už máš rozehranou hru.');
    throw e;
  });
  if (!row) {
    nextSeeds.set(userId, { seed, hash }); // unused, keep the commitment
    throw new UserError('Nemáš dost Martinů.');
  }

  const positions = new Set(await minePositions(seed, clientSeed, mines, tiles));
  const g: Game = { id: row.id, userId, bet, tiles, mines, seed, seedHash: hash, clientSeed, positions, revealed: [], closing: false, chain: Promise.resolve() };
  games.set(userId, g);
  return { game: view(g), balance: row.balance };
}

export async function reveal(userId: string, tileRaw: unknown) {
  const g = games.get(userId);
  if (!g || g.closing) throw new UserError('Žádná rozehraná hra.');
  const tile = Number(tileRaw);
  if (!Number.isInteger(tile) || tile < 0 || tile >= g.tiles) throw new UserError('Neplatné políčko.');
  if (g.revealed.includes(tile)) return { game: view(g) };

  if (g.positions.has(tile)) {
    games.delete(userId);
    const revealed = [...g.revealed];
    persist(g, () => sql`update public.mines_games set status = 'busted', revealed = ${pgArray(revealed)}::smallint[], finished_at = now()
                         where id = ${g.id} and status = 'active'`);
    return { game: view(g, { status: 'busted', payout: 0, hit: tile }), nextSeedHash: nextSeed(userId).hash };
  }

  g.revealed.push(tile);
  if (g.revealed.length === g.tiles - g.mines || minesPayout(g.bet, g.mines, g.revealed.length, g.tiles) >= MINES_MAX_PAYOUT) {
    // Every gem found, or the maximum win reached: cash out automatically.
    return cashout(userId);
  }
  const revealed = [...g.revealed];
  persist(g, () => sql`update public.mines_games set revealed = ${pgArray(revealed)}::smallint[] where id = ${g.id} and status = 'active'`);
  return { game: view(g) };
}

export async function cashout(userId: string) {
  const g = games.get(userId);
  if (!g || g.closing) throw new UserError('Žádná rozehraná hra.');
  if (g.revealed.length === 0) throw new UserError('Nejdřív odkryj aspoň jedno políčko.');
  g.closing = true;
  const payout = minesPayout(g.bet, g.mines, g.revealed.length, g.tiles);
  try {
    await g.chain;
    const [row] = await sql<{ balance: number }[]>`
      with g as (
        update public.mines_games set status = 'cashed', revealed = ${pgArray(g.revealed)}::smallint[], payout = ${payout}, finished_at = now()
        where id = ${g.id} and status = 'active' returning user_id
      ), u as (
        update public.profiles p set balance = p.balance + ${payout} from g where p.id = g.user_id returning p.balance
      ), l as (
        insert into public.ledger (user_id, delta, balance_after, reason, ref)
        select ${userId}, ${payout}, u.balance, 'payout', ${'mines:' + g.id} from u
      )
      select balance from u`;
    if (!row) throw new Error(`mines game ${g.id} was not active`);
    games.delete(userId);
    return { game: view(g, { status: 'cashed', payout }), balance: row.balance, nextSeedHash: nextSeed(userId).hash };
  } catch (e) {
    g.closing = false;
    throw e;
  }
}

/** After a restart: bring running games back into memory. */
export async function restore() {
  const rows = await sql<{ id: number; user_id: string; bet: number; tiles: number; mines: number; server_seed: string; server_seed_hash: string; client_seed: string; revealed: number[] }[]>`
    select id, user_id, bet, tiles, mines, server_seed, server_seed_hash, client_seed, revealed from public.mines_games where status = 'active'`;
  for (const r of rows) {
    games.set(r.user_id, {
      id: r.id,
      userId: r.user_id,
      bet: r.bet,
      tiles: r.tiles,
      mines: r.mines,
      seed: r.server_seed,
      seedHash: r.server_seed_hash,
      clientSeed: r.client_seed,
      positions: new Set(await minePositions(r.server_seed, r.client_seed, r.mines, r.tiles)),
      revealed: (r.revealed ?? []).map(Number),
      closing: false,
      chain: Promise.resolve(),
    });
  }
  if (rows.length) console.log(`[mines] restored ${rows.length} running game(s)`);
}

export async function verify(id: unknown): Promise<MinesVerify> {
  const [r] = await sql<{ id: number; username: string; bet: number; tiles: number; mines: number; revealed: number[]; status: 'cashed' | 'busted'; payout: number; server_seed: string; server_seed_hash: string; client_seed: string; finished_at: Date }[]>`
    select g.id, p.username, g.bet, g.tiles, g.mines, g.revealed, g.status, g.payout, g.server_seed, g.server_seed_hash, g.client_seed, g.finished_at
    from public.mines_games g join public.profiles p on p.id = g.user_id
    where g.id = ${Number(id) || 0} and g.status <> 'active'`;
  if (!r) throw new UserError('Hra neexistuje nebo ještě běží.');
  return {
    id: r.id,
    player: r.username,
    bet: r.bet,
    tiles: r.tiles,
    mines: r.mines,
    revealed: (r.revealed ?? []).map(Number),
    status: r.status,
    payout: r.payout,
    serverSeed: r.server_seed,
    seedHash: r.server_seed_hash,
    clientSeed: r.client_seed,
    minePositions: await minePositions(r.server_seed, r.client_seed, r.mines, r.tiles),
    finishedAt: r.finished_at.toISOString(),
  };
}
