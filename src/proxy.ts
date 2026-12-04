import { type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';
import { evaluateApiOrigin, secureJson } from '@/lib/security/api';

/**
 * Next.js 16 Proxy entry point (replaces legacy middleware.ts).
 * - Blocks cross-origin state-changing API calls (CSRF defence in depth).
 * - Refreshes Supabase auth cookies and performs optimistic route protection;
 *   full house-membership and role authorization is also verified in every
 *   Server Component, Server Action, Route Handler, and PostgreSQL RLS policy.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const blocked = evaluateApiOrigin({
    method: request.method,
    pathname,
    origin: request.headers.get('origin'),
    host: request.headers.get('host'),
  });
  if (blocked) {
    return secureJson({ error: blocked.error }, { status: blocked.status });
  }

  // Webhooks authenticate with a shared secret, not cookies: skip the
  // Supabase session round-trip so spam cannot amplify into auth calls.
  if (pathname.startsWith('/api/webhooks/')) {
    return;
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
