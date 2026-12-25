import { createHash, randomBytes } from 'node:crypto';
import type { Sql, Tx } from './db';

/**
 * Hash chain: s0 = random secret, s(i+1) = sha256(s(i)), terminal = s(L) is public.
 * Round with chain index k uses seed s(L-1-k); its hash is s(L-k), i.e. the previous round's seed.
 */
const CHAIN_LENGTH = 100_000;

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

function seedAt(secret: string, length: number, index: number): string {
  let s = secret;
  for (let i = 0; i < length - 1 - index; i++) s = sha(s);
  return s;
}

export interface ChainSeed {
  chainId: number;
  chainIndex: number;
  seed: string;
  seedHash: string;
}

export type ChainGame = 'roulette' | 'crash' | 'blackjack' | 'poker';

async function createChain(tx: Tx, game: ChainGame, tableId?: number) {
  const secret = randomBytes(32).toString('hex');
  let s = secret;
  for (let i = 0; i < CHAIN_LENGTH; i++) s = sha(s);
  const [row] = await (tableId === undefined
    ? tx<{ id: number }[]>`
        insert into public.seed_chains (game, secret, length, terminal_hash) values (${game}, ${secret}, ${CHAIN_LENGTH}, ${s}) returning id`
    : tx<{ id: number }[]>`
        insert into public.seed_chains (game, secret, length, terminal_hash, table_id) values (${game}, ${secret}, ${CHAIN_LENGTH}, ${s}, ${tableId}) returning id`);
  console.log(`[chain] created ${game} chain #${row!.id}${tableId === undefined ? '' : ` for table ${tableId}`}, terminal hash ${s}`);
}

/**
 * Takes the next unused seed of the game's chain (creating a new chain when the current one runs out).
 *
 * A revealed seed gives away every earlier seed of its chain, so one chain must never serve two rounds
 * that run at the same time. Games with more tables (poker) pass `tableId` and get a chain per table.
 */
export async function takeNextSeed(tx: Tx, game: ChainGame, tableId?: number): Promise<ChainSeed> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const [row] = await tx<{ id: number; secret: string; length: number; idx: number }[]>`
      update public.seed_chains set next_index = next_index + 1
      where id = (
        select id from public.seed_chains
        where game = ${game} and next_index < length ${tableId === undefined ? tx`` : tx`and table_id = ${tableId}`}
        order by id limit 1 for update
      )
      returning id, secret, length, next_index - 1 as idx`;
    if (row) {
      const seed = seedAt(row.secret, row.length, row.idx);
      return { chainId: row.id, chainIndex: row.idx, seed, seedHash: sha(seed) };
    }
    await createChain(tx, game, tableId);
  }
  throw new Error('could not take a seed');
}

/**
 * Re-derives the seed of an existing round. Inside a transaction pass its `tx`: a second connection from
 * the pool could wait for people who themselves wait for the rows this transaction has locked.
 */
export async function seedFor(db: Sql | Tx, chainId: number, chainIndex: number): Promise<string> {
  const [row] = await db<{ secret: string; length: number }[]>`
    select secret, length from public.seed_chains where id = ${chainId}`;
  if (!row) throw new Error(`chain ${chainId} missing`);
  return seedAt(row.secret, row.length, chainIndex);
}
