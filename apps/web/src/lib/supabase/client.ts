import { createBrowserClient } from '@supabase/ssr';

/**
 * When the renewal of the login is refused because of the rate limit (429), the client would throw the login
 * away, although it is still good. Reported as an outage, it is only tried again later.
 */
const keepLogin: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  const url = input instanceof Request ? input.url : String(input);
  if (res.status !== 429 || !url.includes('grant_type=refresh_token')) return res;
  return new Response(res.body, { status: 503, headers: res.headers });
};

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { global: { fetch: keepLogin } },
  );
}
