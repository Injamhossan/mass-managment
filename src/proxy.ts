import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

/**
 * Next.js 16 Proxy entry point (replaces legacy middleware.ts).
 * Refreshes Supabase auth cookies and performs optimistic route protection;
 * full house-membership and role authorization is also verified in every
 * Server Component, Server Action, Route Handler, and PostgreSQL RLS policy.
 */
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
