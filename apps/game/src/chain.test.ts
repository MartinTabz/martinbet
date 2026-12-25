import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seedFor, takeNextSeed } from './chain';
import type { Tx } from './db';
import { db } from './fake-db';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const tx = db.sql as unknown as Tx;

interface Chain {
  id: number;
  game: string;
  secret: string;
  length: number;
  next: number;
  tableId: number | null;
}
let chains: Chain[] = [];

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  chains = [];
  db.reset();
  db.on('insert into public.seed_chains', ({ text, values }) => {
    const [game, secret, length, , tableId = null] = values as [string, string, number, string, number?];
    expect(text.includes('table_id')).toBe(tableId !== null);
    chains.push({ id: chains.length + 1, game, secret, length, next: 0, tableId });
    return [{ id: chains.length }];
  });
  db.on('update public.seed_chains', ({ text, values }) => {
    const [game, tableId] = values as [string, number?];
    expect(text.includes('table_id =')).toBe(tableId !== undefined);
    const c = chains.find((x) => x.game === game && x.next < x.length && (tableId === undefined || x.tableId === tableId));
    return c ? [{ id: c.id, secret: c.secret, length: c.length, idx: c.next++ }] : [];
  });
  db.on('select secret, length from public.seed_chains', ({ values }) => chains.filter((c) => c.id === values[0]));
});

describe('seed chain', () => {
  it('commits to every seed with the previous one, so a seed must stay secret only while its round runs', async () => {
    const a = await takeNextSeed(tx, 'roulette');
    const b = await takeNextSeed(tx, 'roulette');
    expect(sha(a.seed)).toBe(a.seedHash);
    expect(b.seedHash).toBe(a.seed);
    expect(await seedFor(tx, b.chainId, b.chainIndex)).toBe(b.seed);
  });

  it('gives every poker room its own chain: the hash of one room never is the seed of another', async () => {
    chains.push({ id: 1, game: 'poker', secret: 'old shared chain', length: 100, next: 7, tableId: null });
    const seeds = new Set<string>();
    const hands = [];
    for (let i = 0; i < 3; i++) for (const table of [1, 2]) hands.push({ table, ...(await takeNextSeed(tx, 'poker', table)) });
    for (const h of hands) {
      seeds.add(h.seed);
      expect(h.chainId).not.toBe(1);
      for (const other of hands) if (other.table !== h.table) expect(other.seedHash).not.toBe(h.seed);
    }
    expect(seeds.size).toBe(6);
    expect(chains.map((c) => c.tableId)).toEqual([null, 1, 2]);
  });
});
