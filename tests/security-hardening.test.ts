import {
  handleSafeError,
  isValidUuid,
  validateReceiptPath,
} from '@/lib/security/errors';
import {
  checkRateLimit,
  resetRateLimitStore,
} from '@/lib/security/rate-limit';
import {
  buildOAuthCallbackUrl,
  getSafeOAuthErrorMessage,
} from '@/lib/security/oauth';

describe('Security Hardening: Rate Limiter', () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  test('allows requests up to limit, then blocks with retryAfterSec until window slides', () => {
    const t0 = 1_000_000;
    expect(checkRateLimit('login:1.2.3.4:a@b.com', 3, 60_000, t0)).toEqual({
      allowed: true,
      remaining: 2,
      retryAfterSec: 0,
    });
    expect(checkRateLimit('login:1.2.3.4:a@b.com', 3, 60_000, t0 + 1_000).allowed).toBe(true);
    expect(checkRateLimit('login:1.2.3.4:a@b.com', 3, 60_000, t0 + 2_000).remaining).toBe(0);

    const blocked = checkRateLimit('login:1.2.3.4:a@b.com', 3, 60_000, t0 + 3_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBe(57);

    // Different key is unaffected
    expect(checkRateLimit('login:5.6.7.8:a@b.com', 3, 60_000, t0 + 3_000).allowed).toBe(true);

    // After sliding window expires, requests are allowed again
    expect(checkRateLimit('login:1.2.3.4:a@b.com', 3, 60_000, t0 + 61_000).allowed).toBe(true);
  });
});

describe('Security Hardening: Safe Error Handling', () => {
  test('never leaks raw PostgreSQL table, column, or constraint errors to clients', () => {
    const msg = handleSafeError(
      'test',
      {
        code: '42P01',
        message: 'relation "public.house_members" does not exist',
      },
      'Could not load data.'
    );
    expect(msg).toBe('Could not load data.');
    expect(msg).not.toContain('house_members');
  });

  test('maps known SQLSTATE codes and allows clean custom P0001 business messages', () => {
    expect(handleSafeError('test', { code: '23505', message: 'duplicate key violates constraint' })).toBe(
      'A matching record already exists.'
    );
    expect(handleSafeError('test', { code: '42501', message: 'permission denied for table houses' })).toBe(
      'You do not have permission to perform this action.'
    );
    expect(
      handleSafeError('test', {
        code: 'P0001',
        message: 'Cannot remove the last active admin of the house',
      })
    ).toBe('Cannot remove the last active admin of the house');

    // Even P0001 is scrubbed if it mentions SQL/schema internals
    expect(
      handleSafeError(
        'test',
        { code: 'P0001', message: 'column invite_code violates constraint' },
        'Action could not be completed.'
      )
    ).toBe('Action could not be completed.');
  });
});

describe('Security Hardening: UUID & Receipt Path Validation', () => {
  const houseId = '11111111-1111-4111-8111-111111111111';
  const periodId = '22222222-2222-4222-8222-222222222222';

  test('isValidUuid accepts strict UUIDs and rejects SQLi/malformed strings', () => {
    expect(isValidUuid(houseId)).toBe(true);
    expect(isValidUuid("1' OR '1'='1")).toBe(false);
    expect(isValidUuid('')).toBe(false);
  });

  test('validateReceiptPath allows house-scoped images/PDFs and blocks traversal, SVG/HTML, and cross-house paths', () => {
    const valid = `${houseId}/${periodId}/expenses/1700000000-receipt.jpg`;
    expect(validateReceiptPath(valid, houseId)).toBe(valid);
    expect(validateReceiptPath(`${houseId}/${periodId}/collections/bkash.heic`, houseId)).toBe(
      `${houseId}/${periodId}/collections/bkash.heic`
    );
    expect(validateReceiptPath(`${houseId}/${periodId}/bill.pdf`, houseId)).toBe(
      `${houseId}/${periodId}/bill.pdf`
    );
    expect(validateReceiptPath(null, houseId)).toBeNull();

    // Cross-house IDOR path
    expect(() =>
      validateReceiptPath(`99999999-9999-4999-8999-999999999999/${periodId}/a.jpg`, houseId)
    ).toThrow();
    // Path traversal
    expect(() =>
      validateReceiptPath(`${houseId}/../other/secret.jpg`, houseId)
    ).toThrow();
    // XSS vector (.svg / .html)
    expect(() =>
      validateReceiptPath(`${houseId}/${periodId}/payload.svg`, houseId)
    ).toThrow();
    expect(() =>
      validateReceiptPath(`${houseId}/${periodId}/payload.html`, houseId)
    ).toThrow();
  });
});

describe('Security Hardening: OAuth Callback & Error Mapping', () => {
  test('maps only allowlisted OAuth error codes and ignores arbitrary strings', () => {
    expect(getSafeOAuthErrorMessage('oauth_cancelled')).toContain('cancelled');
    expect(getSafeOAuthErrorMessage('oauth_failed')).toContain('Google sign-in');
    expect(getSafeOAuthErrorMessage('registrations_paused')).toContain('paused');
    expect(getSafeOAuthErrorMessage('<script>alert(1)</script>')).toBeNull();
    expect(getSafeOAuthErrorMessage(null)).toBeNull();
  });

  test('buildOAuthCallbackUrl preserves safe same-origin paths and drops external next URLs', () => {
    expect(
      buildOAuthCallbackUrl('https://hishably.vercel.app', {
        mode: 'login',
        nextPath: '/expenses',
      })
    ).toBe('https://hishably.vercel.app/auth/callback?mode=login&next=%2Fexpenses');

    expect(
      buildOAuthCallbackUrl('https://hishably.vercel.app', {
        mode: 'register',
        nextPath: '//evil.example',
      })
    ).toBe('https://hishably.vercel.app/auth/callback?mode=register');
  });
});
