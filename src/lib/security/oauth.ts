/**
 * Safe allowlisted error messages for OAuth redirect query params (`?error=<code>`).
 * Never renders arbitrary query strings directly (prevents reflected text/phishing injection).
 */
export const OAUTH_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  oauth_cancelled: 'Google sign-in was cancelled. You can try again anytime.',
  oauth_failed: 'Could not complete Google sign-in. Please try again.',
  registrations_paused:
    'New user registrations are currently paused by the site administrator.',
  provider_disabled:
    'Google sign-in is not enabled yet in Supabase Auth settings.',
};

export function getSafeOAuthErrorMessage(code?: string | null): string | null {
  if (!code) return null;
  return OAUTH_ERROR_MESSAGES[code] ?? null;
}

/**
 * Builds a safe same-origin `/auth/callback` redirect URL for Supabase OAuth PKCE.
 */
export function buildOAuthCallbackUrl(
  origin: string,
  options: { nextPath?: string | null; mode?: 'login' | 'register' } = {}
): string {
  const url = new URL('/auth/callback', origin);
  if (options.mode) {
    url.searchParams.set('mode', options.mode);
  }
  if (options.nextPath && options.nextPath.startsWith('/') && !options.nextPath.startsWith('//')) {
    url.searchParams.set('next', options.nextPath);
  }
  return url.toString();
}
