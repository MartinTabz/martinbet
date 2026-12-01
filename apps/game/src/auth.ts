import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Me } from '@martinbet/shared';
import { env } from './env';
import { sql } from './db';

const jwks = createRemoteJWKSet(new URL(`${env.SUPABASE_URL}/auth/v1/.well-known/jwks.json`));

/** Verifies a Supabase access token and returns the user id. */
export async function verifyToken(token: string): Promise<string> {
  const { payload } = await jwtVerify(token, jwks, {
    issuer: `${env.SUPABASE_URL}/auth/v1`,
    audience: 'authenticated',
  });
  if (!payload.sub) throw new Error('no sub');
  return payload.sub;
}

export async function loadMe(userId: string): Promise<Me | null> {
  const [row] = await sql<{ id: string; username: string; avatar_url: string | null; role: Me['role']; status: Me['status']; balance: number; balance_czk: number }[]>`
    update public.profiles set last_seen_at = now() where id = ${userId}
    returning id, username, avatar_url, role, status, balance, balance_czk`;
  if (!row) return null;
  return { id: row.id, name: row.username, avatar: row.avatar_url, role: row.role, status: row.status, balance: row.balance, balanceCzk: row.balance_czk };
}
