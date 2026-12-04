const ALLOWED_REDIRECT_PREFIXES = [
  '/dashboard',
  '/meals',
  '/expenses',
  '/collections',
  '/members',
  '/accounting',
  '/reports',
  '/history',
  '/settings',
  '/onboarding',
  '/super-admin',
] as const;

/**
 * Validates post-login `next` redirect paths against an explicit allowlist,
 * blocking protocol-relative (`//evil.com`), backslash (`/\evil.com`),
 * external URLs, and CRLF header-injection payloads.
 */
export function getSafeRedirectPath(nextPath?: string | null): string {
  if (!nextPath) return '/dashboard';
  if (
    !nextPath.startsWith('/') ||
    nextPath.startsWith('//') ||
    nextPath.includes('\\') ||
    /[\r\n]/.test(nextPath)
  ) {
    return '/dashboard';
  }
  const pathnameOnly = nextPath.split('?')[0]?.split('#')[0] ?? '';
  const isAllowed = ALLOWED_REDIRECT_PREFIXES.some(
    (prefix) => pathnameOnly === prefix || pathnameOnly.startsWith(`${prefix}/`)
  );
  return isAllowed ? nextPath : '/dashboard';
}
