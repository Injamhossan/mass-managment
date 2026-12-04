import {
  evaluateApiOrigin,
  extractClientIp,
  isBlockedCrossSiteFetch,
  isStrongSecret,
  readBodyWithLimit,
  safeEqualSecret,
  secureJson,
} from '@/lib/security/api';
import { isRateLimited, checkRateLimit, resetRateLimitStore } from '@/lib/security/rate-limit';

function getter(map: Record<string, string>) {
  return (name: string) => map[name.toLowerCase()] ?? null;
}

describe('API Security: client IP extraction', () => {
  test('prefers platform-set headers over spoofable x-forwarded-for', () => {
    expect(
      extractClientIp(
        getter({ 'x-vercel-forwarded-for': '203.0.113.7', 'x-forwarded-for': '6.6.6.6' })
      )
    ).toBe('203.0.113.7');
    expect(
      extractClientIp(getter({ 'x-real-ip': '198.51.100.4', 'x-forwarded-for': '6.6.6.6' }))
    ).toBe('198.51.100.4');
  });

  test('falls back to first x-forwarded-for and supports IPv6', () => {
    expect(extractClientIp(getter({ 'x-forwarded-for': '192.0.2.9, 10.0.0.1' }))).toBe(
      '192.0.2.9'
    );
    expect(extractClientIp(getter({ 'x-real-ip': '2001:db8::1' }))).toBe('2001:db8::1');
  });

  test('rejects junk values so attackers cannot pollute rate-limit keys', () => {
    expect(extractClientIp(getter({ 'x-forwarded-for': "1.1.1.1'; DROP TABLE x" }))).toBe(
      'unknown'
    );
    expect(extractClientIp(getter({ 'x-real-ip': 'a'.repeat(500) }))).toBe('unknown');
    expect(extractClientIp(getter({}))).toBe('unknown');
  });
});

describe('API Security: secrets', () => {
  test('safeEqualSecret matches only identical secrets, regardless of length', () => {
    const secret = 's'.repeat(64);
    expect(safeEqualSecret(secret, secret)).toBe(true);
    expect(safeEqualSecret(secret + 'x', secret)).toBe(false);
    expect(safeEqualSecret('short', secret)).toBe(false);
    expect(safeEqualSecret(null, secret)).toBe(false);
    expect(safeEqualSecret(secret, undefined)).toBe(false);
    expect(safeEqualSecret('', '')).toBe(false);
  });

  test('isStrongSecret enforces a 32 character minimum', () => {
    expect(isStrongSecret('a'.repeat(31))).toBe(false);
    expect(isStrongSecret('a'.repeat(32))).toBe(true);
    expect(isStrongSecret(undefined)).toBe(false);
  });
});

describe('API Security: bounded body reader', () => {
  test('accepts bodies under the limit', async () => {
    const req = new Request('http://localhost/api/x', {
      method: 'POST',
      body: JSON.stringify({ ok: true }),
    });
    const res = await readBodyWithLimit(req, 1024);
    expect(res).toEqual({ ok: true, text: '{"ok":true}' });
  });

  test('rejects oversized bodies even when Content-Length is understated', async () => {
    const big = 'x'.repeat(5000);
    const req = new Request('http://localhost/api/x', {
      method: 'POST',
      body: big,
      headers: { 'content-length': '10' },
    });
    const res = await readBodyWithLimit(req, 1024);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(413);
  });

  test('rejects early when declared Content-Length exceeds the limit', async () => {
    const req = new Request('http://localhost/api/x', {
      method: 'POST',
      body: 'x',
      headers: { 'content-length': '999999' },
    });
    const res = await readBodyWithLimit(req, 1024);
    expect(res.ok).toBe(false);
  });
});

describe('API Security: cross-origin guards', () => {
  const base = { pathname: '/api/anything', host: 'hishably.example' };

  test('blocks state-changing API requests from a foreign Origin', () => {
    expect(
      evaluateApiOrigin({ ...base, method: 'POST', origin: 'https://evil.example' })
    ).toEqual({ status: 403, error: 'Cross-origin request blocked' });
    expect(
      evaluateApiOrigin({ ...base, method: 'delete', origin: 'not a url' })
    ).not.toBeNull();
  });

  test('allows same-origin, server-to-server (no Origin), safe methods, and non-API paths', () => {
    expect(
      evaluateApiOrigin({ ...base, method: 'POST', origin: 'https://hishably.example' })
    ).toBeNull();
    expect(evaluateApiOrigin({ ...base, method: 'POST', origin: null })).toBeNull();
    expect(
      evaluateApiOrigin({ ...base, method: 'GET', origin: 'https://evil.example' })
    ).toBeNull();
    expect(
      evaluateApiOrigin({
        pathname: '/dashboard',
        host: 'hishably.example',
        method: 'POST',
        origin: 'https://evil.example',
      })
    ).toBeNull();
  });

  test('isBlockedCrossSiteFetch blocks cross-site fetch() but allows navigation and same-origin', () => {
    expect(
      isBlockedCrossSiteFetch(getter({ 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'cors' }))
    ).toBe(true);
    expect(
      isBlockedCrossSiteFetch(
        getter({ 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate' })
      )
    ).toBe(false);
    expect(isBlockedCrossSiteFetch(getter({ 'sec-fetch-site': 'same-origin' }))).toBe(false);
    expect(isBlockedCrossSiteFetch(getter({}))).toBe(false);
  });
});

describe('API Security: secureJson and failed-attempt lockout', () => {
  beforeEach(() => resetRateLimitStore());

  test('secureJson never allows caching or sniffing', async () => {
    const res = secureJson({ error: 'nope' }, { status: 401 });
    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toContain('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-robots-tag')).toContain('noindex');
    expect(await res.json()).toEqual({ error: 'nope' });
  });

  test('isRateLimited locks out only after the failure threshold and does not self-increment', () => {
    const t0 = 5_000_000;
    for (let i = 0; i < 3; i++) {
      expect(isRateLimited('fail:1.2.3.4', 3, 60_000, t0 + i)).toBe(false);
      checkRateLimit('fail:1.2.3.4', 3, 60_000, t0 + i);
    }
    expect(isRateLimited('fail:1.2.3.4', 3, 60_000, t0 + 10)).toBe(true);
    // Peeking repeatedly must not extend the lock
    expect(isRateLimited('fail:1.2.3.4', 3, 60_000, t0 + 20)).toBe(true);
    // Window expiry releases the lock
    expect(isRateLimited('fail:1.2.3.4', 3, 60_000, t0 + 61_000)).toBe(false);
    // Other IPs unaffected
    expect(isRateLimited('fail:9.9.9.9', 3, 60_000, t0 + 10)).toBe(false);
  });
});
