import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import type { Me } from '@martinbet/shared';
import { env } from './env';
import { sql } from './db';

const jwks = createRemoteJWKSet(new URL(`${env.SUPABASE_URL}/auth/v1/.well-known/jwks.json`));

/** These say that the public keys could not be loaded, not that something is wrong with the token. */
const KEYS_UNAVAILABLE = new Set(['ERR_JOSE_GENERIC', 'ERR_JWKS_TIMEOUT', 'ERR_JWKS_INVALID', 'ERR_JWKS_MULTIPLE_MATCHING_KEYS']);

/** Verifies a Supabase access token. Returns the user id, null for a bad token; throws when it could not be verified right now. */
export async function verifyToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `${env.SUPABASE_URL}/auth/v1`,
      audience: 'authenticated',
    });
    return payload.sub || null;
  } catch (e) {
    if (e instanceof errors.JOSEError && !KEYS_UNAVAILABLE.has(e.code)) return null;
    throw e;
  }
}

export async function loadMe(userId: string): Promise<Me | null> {
  const [row] = await sql<{ id: string; username: string; avatar_url: string | null; role: Me['role']; status: Me['status']; balance: number; balance_czk: number }[]>`
    update public.profiles set last_seen_at = now() where id = ${userId}
    returning id, username, avatar_url, role, status, balance, balance_czk`;
  if (!row) return null;
  return { id: row.id, name: row.username, avatar: row.avatar_url, role: row.role, status: row.status, balance: row.balance, balanceCzk: row.balance_czk };
}
