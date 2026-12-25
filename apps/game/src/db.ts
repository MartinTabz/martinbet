import postgres from 'postgres';
import { env } from './env';

export const sql = postgres(env.DATABASE_URL, {
  max: 5,
  idle_timeout: 60,
  connect_timeout: 15,
  // Seconds between attempts to connect. By default they grow to 20, and meanwhile every statement is refused at once,
  // also when the database is back already.
  backoff: (attempt) => (0.5 + Math.random() / 2) * Math.min(3 ** attempt / 100, 1),
  // Money columns are bigint; they always fit into a JS number (< 2^53).
  types: {
    int8: {
      to: 20,
      from: [20],
      serialize: (x: number) => String(x),
      parse: (x: string) => Number(x),
    },
  },
  onnotice: () => {},
});

export type Sql = typeof sql;
export type Tx = postgres.TransactionSql<{ int8: number }>;
