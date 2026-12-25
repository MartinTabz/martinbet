import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { saysNothing } from './errors';

const PUBLIC_PATHS = ['/login', '/auth'];

export async function updateSession(request: NextRequest) {
  if (process.env.NODE_ENV === 'development' && request.nextUrl.pathname.startsWith('/dev-preview')) {
    return NextResponse.next({ request });
  }
  let response = NextResponse.next({ request });
  const untouched = new Headers(request.headers);
  let removed = false;

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          removed = cookiesToSet.every(({ value }) => !value);
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const { data, error } = await supabase.auth.getClaims();
  if (error && saysNothing(error)) {
    // The page asks again (getProfile) and shows what is wrong. After a 429 the client has thrown the login away,
    // although it is still good: then neither the page nor the browser may see that.
    return removed ? NextResponse.next({ request: { headers: untouched } }) : response;
  }
  const path = request.nextUrl.pathname;
  if (!data?.claims && !PUBLIC_PATHS.some((p) => path.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return response;
}
