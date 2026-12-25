import { isAuthRefreshDiscardedError, isAuthRetryableFetchError, type AuthError } from '@supabase/supabase-js';

/**
 * The auth server could not be asked (network, outage, rate limit), or another tab has just renewed the login.
 * Such an error does not say that the player is signed out, so it must not send him to /login.
 */
export const saysNothing = (error: AuthError) =>
  isAuthRetryableFetchError(error) || isAuthRefreshDiscardedError(error) || error.status === 429 || (error.status ?? 0) >= 500;
