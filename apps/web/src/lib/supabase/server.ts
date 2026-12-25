import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { saysNothing } from './errors';

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Called from a Server Component; the proxy refreshes the session.
          }
        },
      },
    },
  );
}

export interface Profile {
  id: string;
  username: string;
  avatar_url: string | null;
  role: 'player' | 'admin';
  status: 'pending' | 'active' | 'banned';
}

/** Current user's profile (RLS: own row only), or null when signed out. Throws when that cannot be found out right now. */
export async function getProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error && saysNothing(error)) throw error;
  const userId = data?.claims?.sub;
  if (!userId) return null;
  const { data: profile, error: failed } = await supabase
    .from('profiles')
    .select('id, username, avatar_url, role, status')
    .eq('id', userId)
    .maybeSingle();
  if (failed) throw new Error(`profile: ${failed.message}`);
  return profile as Profile | null;
}
