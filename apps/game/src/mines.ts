/**
 * Mines. Active games live in memory, so finding a gem is answered without touching the database
 * (one WebSocket round trip, ~20 ms) and persisted in the background, in order. Starting, cashing out
 * and hitting a mine wait for Postgres, each as a single statement.
 *
 * The end of a game is always written before the player learns the positions of the mines. Otherwise a
 * write that got lost would bring the game back after a restart, with a board the player already knows.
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
import { UserError } from './errors';
import { toId } from './ids';
import { findWritten, retry } from './retry';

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
  /** The mine the player hit. From then on nothing but the bust can happen to the game, even if its write fails. */
  hit: number | null;
  /** The bust being written right now; clicks that arrive meanwhile get the same answer. */
  bust: Promise<End> | null;
  /** The last cash-out failed and nobody knows if it was written: ask the database before the next move. */
  unsure: boolean;
  /** Gems were found that are not in the database yet. */
  dirty: boolean;
  /** Background writes, in order. */
  chain: Promise<unknown>;
}

interface End {
  game: MinesGame;
  balance: number;
  nextSeedHash: string;
}

const games = new Map<string, Game>();
/** Players whose new game is being written right now. */
const starting = new Set<string>();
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

/** Stores the gems found so far, in the background. Writes that queued up behind a slow one are done by the first of them. */
function persist(g: Game) {
  g.dirty = true;
  g.chain = g.chain
    .then(async () => {
      if (!g.dirty) return;
      const n = g.revealed.length;
      const revealed = pgArray(g.revealed);
      await retry(() => sql`update public.mines_games set revealed = ${revealed}::smallint[] where id = ${g.id} and status = 'active'`);
      if (g.revealed.length === n) g.dirty = false;
    })
    .catch((e) => console.error(`[mines] write for game ${g.id} failed`, e));
}

/** The final answer of a game; it leaves the memory with it. */
function end(g: Game, status: 'cashed' | 'busted', payout: number, balance: number): End {
  if (games.get(g.userId) === g) games.delete(g.userId);
  return { game: view(g, { status, payout, hit: status === 'busted' ? (g.hit ?? undefined) : undefined }), balance, nextSeedHash: nextSeed(g.userId).hash };
}

/** How the game ended according to the database, null while it is still running there. */
async function storedEnd(g: Game): Promise<End | null> {
  const [r] = await retry(
    () => sql<{ status: 'active' | 'cashed' | 'busted'; payout: number; revealed: number[] | null; balance: number }[]>`
      select g.status, g.payout, g.revealed, p.balance
      from public.mines_games g join public.profiles p on p.id = g.user_id where g.id = ${g.id}`,
  );
  if (!r) throw new Error(`mines game ${g.id} is gone`);
  if (r.status === 'active') return null;
  g.revealed = (r.revealed ?? []).map(Number);
  return end(g, r.status, r.payout, r.balance);
}

/** Ends the game on a mine: first the write, then the answer with the positions. */
function bust(g: Game): Promise<End> {
  g.bust ??= writeBust(g).finally(() => {
    g.bust = null;
  });
  return g.bust;
}

async function writeBust(g: Game): Promise<End> {
  await g.chain;
  const [row] = await retry(
    () => sql<{ balance: number }[]>`
      with g as (
        update public.mines_games set status = 'busted', revealed = ${pgArray(g.revealed)}::smallint[], finished_at = now()
        where id = ${g.id} and status = 'active' returning user_id
      )
      select p.balance from public.profiles p join g on p.id = g.user_id`,
  );
  if (row) return end(g, 'busted', 0, row.balance);
  const stored = await storedEnd(g); // an earlier attempt went through and only its answer got lost
  if (!stored) throw new Error(`mines game ${g.id} could not be ended`);
  return stored;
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
  if (games.has(userId) || starting.has(userId)) throw new UserError('Už máš rozehranou hru.');
  const clientSeed = typeof p.clientSeed === 'string' && /^[\w-]{1,64}$/.test(p.clientSeed) ? p.clientSeed : randomBytes(12).toString('hex');

  starting.add(userId);
  try {
    const { seed, hash } = nextSeed(userId);
    nextSeeds.delete(userId);
    const positions = new Set(await minePositions(seed, clientSeed, mines, tiles));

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
      select g.id, u.balance from u, g`.catch(async (e: { code?: string }) => {
      if (e.code === '23505') {
        // A game we do not know about, because its answer got lost. Bring it back so it can be finished.
        await load(userId);
        throw new UserError('Už máš rozehranou hru.');
      }
      return findWritten(
        e,
        () => sql<{ id: number; balance: number }[]>`
          select g.id, p.balance from public.mines_games g join public.profiles p on p.id = g.user_id
          where g.user_id = ${userId} and g.server_seed = ${seed}`,
      );
    });
    if (!row) {
      nextSeeds.set(userId, { seed, hash }); // unused, keep the commitment
      throw new UserError('Nemáš dost Martinů.');
    }

    const g: Game = {
      id: row.id, userId, bet, tiles, mines, seed, seedHash: hash, clientSeed, positions,
      revealed: [], closing: false, hit: null, bust: null, unsure: false, dirty: false, chain: Promise.resolve(),
    };
    games.set(userId, g);
    return { game: view(g), balance: row.balance };
  } finally {
    starting.delete(userId);
  }
}

export async function reveal(userId: string, tileRaw: unknown): Promise<{ game: MinesGame; balance?: number; nextSeedHash?: string }> {
  const g = games.get(userId);
  if (!g) throw new UserError('Žádná rozehraná hra.');
  if (g.hit !== null) return bust(g);
  if (g.closing) throw new UserError('Výhra se právě vybírá.');
  const tile = Number(tileRaw);
  if (!Number.isInteger(tile) || tile < 0 || tile >= g.tiles) throw new UserError('Neplatné políčko.');
  if (g.unsure) {
    g.closing = true;
    try {
      const stored = await storedEnd(g);
      if (stored) return stored;
      g.unsure = false;
    } finally {
      g.closing = false;
    }
  }
  if (g.revealed.includes(tile)) return { game: view(g) };

  if (g.positions.has(tile)) {
    g.hit = tile;
    return bust(g);
  }

  g.revealed.push(tile);
  if (g.revealed.length === g.tiles - g.mines || minesPayout(g.bet, g.mines, g.revealed.length, g.tiles) >= MINES_MAX_PAYOUT) {
    // Every gem found, or the maximum win reached: cash out automatically.
    return cashout(userId);
  }
  persist(g);
  return { game: view(g) };
}

export async function cashout(userId: string): Promise<End> {
  const g = games.get(userId);
  if (!g) throw new UserError('Žádná rozehraná hra.');
  if (g.hit !== null) return bust(g);
  if (g.closing) throw new UserError('Výhra se právě vybírá.');
  if (g.revealed.length === 0) throw new UserError('Nejdřív odkryj aspoň jedno políčko.');
  g.closing = true;
  const payout = minesPayout(g.bet, g.mines, g.revealed.length, g.tiles);
  try {
    await g.chain;
    const [row] = await retry(
      () => sql<{ balance: number }[]>`
        with g as (
          update public.mines_games set status = 'cashed', revealed = ${pgArray(g.revealed)}::smallint[], payout = ${payout}, finished_at = now()
          where id = ${g.id} and status = 'active' returning user_id
        ), u as (
          update public.profiles p set balance = p.balance + ${payout} from g where p.id = g.user_id returning p.balance
        ), l as (
          insert into public.ledger (user_id, delta, balance_after, reason, ref)
          select ${userId}, ${payout}, u.balance, 'payout', ${'mines:' + g.id} from u
        )
        select balance from u`,
    );
    if (row) return end(g, 'cashed', payout, row.balance);
    const stored = await storedEnd(g); // an earlier attempt went through and only its answer got lost
    if (!stored) throw new Error(`mines game ${g.id} could not be cashed`);
    return stored;
  } catch (e) {
    g.unsure = true;
    throw e;
  } finally {
    g.closing = false;
  }
}

/** Brings running games (all of them, or one player's) from the database into memory. */
async function load(userId?: string): Promise<number> {
  const rows = await sql<{ id: number; user_id: string; bet: number; tiles: number; mines: number; server_seed: string; server_seed_hash: string; client_seed: string; revealed: number[] }[]>`
    select id, user_id, bet, tiles, mines, server_seed, server_seed_hash, client_seed, revealed from public.mines_games
    where status = 'active' ${userId === undefined ? sql`` : sql`and user_id = ${userId}`}`;
  for (const r of rows) {
    const positions = new Set(await minePositions(r.server_seed, r.client_seed, r.mines, r.tiles));
    if (games.has(r.user_id)) continue;
    games.set(r.user_id, {
      id: r.id,
      userId: r.user_id,
      bet: r.bet,
      tiles: r.tiles,
      mines: r.mines,
      seed: r.server_seed,
      seedHash: r.server_seed_hash,
      clientSeed: r.client_seed,
      positions,
      revealed: (r.revealed ?? []).map(Number),
      closing: false,
      hit: null,
      bust: null,
      unsure: false,
      dirty: false,
      chain: Promise.resolve(),
    });
  }
  return rows.length;
}

/** After a restart: bring running games back into memory. */
export async function restore() {
  const n = await load();
  if (n) console.log(`[mines] restored ${n} running game(s)`);
}

/** Before a shutdown: waits for everything that is still being written, and tries again what could not be. */
export const flush = () => {
  for (const g of games.values()) {
    if (g.dirty) persist(g);
    if (g.hit !== null) void bust(g).catch(() => {}); // otherwise the mine would be forgotten and the game could go on
  }
  return Promise.allSettled([...games.values()].flatMap((g) => [g.chain, g.bust]));
};

export async function verify(id: unknown): Promise<MinesVerify> {
  const [r] = await sql<{ id: number; username: string; bet: number; tiles: number; mines: number; revealed: number[]; status: 'cashed' | 'busted'; payout: number; server_seed: string; server_seed_hash: string; client_seed: string; finished_at: Date }[]>`
    select g.id, p.username, g.bet, g.tiles, g.mines, g.revealed, g.status, g.payout, g.server_seed, g.server_seed_hash, g.client_seed, g.finished_at
    from public.mines_games g join public.profiles p on p.id = g.user_id
    where g.id = ${toId(id)} and g.status <> 'active'`;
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
