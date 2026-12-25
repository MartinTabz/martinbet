/**
 * A row id sent by a browser: a positive safe integer, anything else becomes 0, which matches no row.
 * (Postgres refuses fractions and numbers over bigint with an error the player should never see.)
 */
export function toId(v: unknown): number {
  const n = typeof v === 'number' || (typeof v === 'string' && /^\d+$/.test(v)) ? Number(v) : 0;
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}
