import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { getConfiguredOwnerEmails } from '@/lib/supabase/admin';
import { getPlatformSettings } from '@/lib/platform/guards';
import { getSafeRedirectPath } from '@/lib/security/redirect';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import type { Database } from '@/types/database.types';

type CookieToSet = { name: string; value: string; options?: CookieOptions };

function redirectWithNoStore(url: URL, cookiesToCopy: CookieToSet[] = []) {
  const res = NextResponse.redirect(url);
  res.headers.set('Cache-Control', 'private, no-store, max-age=0');
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  for (const { name, value, options } of cookiesToCopy) {
    res.cookies.set(name, value, options);
  }
  return res;
}

/**
 * Supabase OAuth PKCE callback route handler (`/auth/callback`).
 * Exchanges the temporary OAuth `code` for a verified server-side session cookie,
 * enforces platform controls, and routes users cleanly to `/super-admin`,
 * `/onboarding`, or `/dashboard` (or a safe allowlisted `next` path).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const mode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const fallbackAuthPath = mode === 'register' ? '/register' : '/login';

  const ip = await getClientIp();
  const limit = checkRateLimit(`oauth-cb:${ip}`, 30, 15 * 60 * 1000);
  if (!limit.allowed) {
    const errUrl = new URL(fallbackAuthPath, request.url);
    errUrl.searchParams.set('error', 'oauth_failed');
    return redirectWithNoStore(errUrl);
  }

  const oauthError = searchParams.get('error');
  if (oauthError) {
    const errUrl = new URL(fallbackAuthPath, request.url);
    errUrl.searchParams.set(
      'error',
      oauthError === 'access_denied' ? 'oauth_cancelled' : 'oauth_failed'
    );
    return redirectWithNoStore(errUrl);
  }

  const code = searchParams.get('code');
  const config = getSupabaseConfig();
  if (!code || !config) {
    const errUrl = new URL(fallbackAuthPath, request.url);
    errUrl.searchParams.set('error', 'oauth_failed');
    return redirectWithNoStore(errUrl);
  }

  const pendingCookies: CookieToSet[] = [];
  const supabase = createServerClient<Database>(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        cookiesToSet.forEach((c) => pendingCookies.push(c));
      },
    },
  }) as unknown as SupabaseClient<Database>;

  const { data: sessionData, error: exchangeError } =
    await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError || !sessionData.user) {
    console.error('[Hishably Security/OAuth] code exchange failed:', {
      code: exchangeError?.code,
      status: exchangeError?.status,
    });
    const errUrl = new URL(fallbackAuthPath, request.url);
    errUrl.searchParams.set('error', 'oauth_failed');
    return redirectWithNoStore(errUrl);
  }

  const user = sessionData.user;
  const normalizedEmail = (user.email ?? '').toLowerCase();

  // Check platform controls, platform admin status, and existing house membership in parallel
  const [platformSettings, platformAdminRes, membershipRes] = await Promise.all([
    getPlatformSettings(),
    supabase
      .from('platform_admins')
      .select('is_active')
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('house_members')
      .select('id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle(),
  ]);

  const isOwnerOrSuperAdmin =
    Boolean(platformAdminRes.data?.is_active) ||
    getConfiguredOwnerEmails().includes(normalizedEmail);

  // If new registrations are paused globally, block brand-new OAuth signups (except Owners)
  const createdMs = user.created_at ? Date.parse(user.created_at) : 0;
  const isBrandNewAccount =
    Number.isFinite(createdMs) && Date.now() - createdMs < 60_000;

  if (
    !isOwnerOrSuperAdmin &&
    !membershipRes.data &&
    isBrandNewAccount &&
    !platformSettings.allowNewRegistrations
  ) {
    await supabase.auth.signOut();
    const errUrl = new URL(fallbackAuthPath, request.url);
    errUrl.searchParams.set('error', 'registrations_paused');
    return redirectWithNoStore(errUrl, pendingCookies);
  }

  // Sync Google avatar URL / display name into profile if not already set
  const avatarUrl =
    (user.user_metadata?.avatar_url as string | undefined) ||
    (user.user_metadata?.picture as string | undefined) ||
    null;
  if (avatarUrl && avatarUrl.startsWith('https://')) {
    await supabase
      .from('profiles')
      .update({ avatar_url: avatarUrl })
      .eq('id', user.id)
      .is('avatar_url', null);
  }

  // Decide destination safely
  const requestedNext = searchParams.get('next');
  let destination = '/dashboard';
  if (!membershipRes.data) {
    destination = isOwnerOrSuperAdmin ? '/super-admin' : '/onboarding';
  } else if (requestedNext) {
    destination = getSafeRedirectPath(requestedNext);
  }

  return redirectWithNoStore(new URL(destination, request.url), pendingCookies);
}
