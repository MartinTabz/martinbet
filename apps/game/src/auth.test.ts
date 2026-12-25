import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errors } from 'jose';

const verify = vi.hoisted(() => vi.fn());
vi.mock('jose', async (original) => ({ ...(await original<typeof import('jose')>()), createRemoteJWKSet: () => 'keys', jwtVerify: verify }));
vi.mock('./env', () => ({ env: { SUPABASE_URL: 'https://example.test' } }));
vi.mock('./db', async () => ({ sql: (await import('./fake-db')).db.sql }));
const { verifyToken } = await import('./auth');

describe('verifyToken', () => {
  beforeEach(() => {
    verify.mockReset(); // (returned, vitest would call it as a cleanup)
  });

  it('returns the user of a good token', async () => {
    verify.mockResolvedValue({ payload: { sub: 'user-1' } });
    expect(await verifyToken('t')).toBe('user-1');
  });

  it('returns null for a bad token', async () => {
    for (const e of [new errors.JWTExpired('expired', {}), new errors.JWSInvalid('bad'), new errors.JWSSignatureVerificationFailed(), new errors.JWKSNoMatchingKey(), new errors.JWTClaimValidationFailed('aud', {})]) {
      verify.mockRejectedValue(e);
      expect(await verifyToken('t'), e.code).toBeNull();
    }
    verify.mockResolvedValue({ payload: {} });
    expect(await verifyToken('t')).toBeNull();
  });

  it('throws when the keys cannot be loaded: that says nothing about the token', async () => {
    for (const e of [new errors.JWKSTimeout(), new errors.JOSEError('Expected 200 OK from the JSON Web Key Set HTTP response'), new TypeError('fetch failed')]) {
      verify.mockRejectedValue(e);
      expect(await verifyToken('t').catch((x: unknown) => x)).toBe(e);
    }
  });
});
