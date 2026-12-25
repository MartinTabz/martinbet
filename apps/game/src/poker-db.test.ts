import { expect, it, vi } from 'vitest';
import { db } from './fake-db';

vi.mock('./db', async () => ({ sql: (await import('./fake-db')).db.sql }));
const { pokerStore } = await import('./poker-db');

it('reads the seats only after the writes that may still be committing', async () => {
  db.on('select 1 from public.profiles', ({ values }) => (expect(values).toEqual(['{a,b}']), []));
  db.on('from public.poker_seats s join', () => [{ seat: 2, user_id: 'a', username: 'Alice', avatar_url: null, stack: 5000 }]);
  expect(await pokerStore.seats(1, ['a', 'b'])).toEqual([{ seat: 2, stack: 5000, user: { id: 'a', name: 'Alice', avatar: null } }]);
  expect(db.log).toEqual([expect.stringMatching(/order by id for update$/), expect.stringMatching(/for update of s$/)]);
  db.log = [];
  await pokerStore.seats(1, []);
  expect(db.log).toHaveLength(1);
});
