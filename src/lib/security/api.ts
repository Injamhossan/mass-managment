import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

/**
 * Shared API hardening helpers (pure functions, unit-tested in Jest).
 * Used by Route Handlers and the Next.js proxy.
 */

export const SECURE_API_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

/** JSON response that is never cached, sniffed, or indexed. */
export function secureJson(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {}
): Response {
  return Response.json(body, {
    status: init.status ?? 200,
    headers: { ...SECURE_API_HEADERS, ...(init.headers ?? {}) },
  });
}

type HeaderGetter = (name: string) => string | null | undefined;

function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const candidate = raw.trim().replace(/^\[|\]$/g, '');
  return isIP(candidate) ? candidate : null;
}

/**
 * Best-effort client IP. Prefers headers that the hosting platform sets itself
 * (Vercel / Cloudflare / nginx `x-real-ip`) over the client-appendable
 * `x-forwarded-for`, and only accepts syntactically valid IP addresses so
 * attackers cannot pollute rate-limit keys with arbitrary strings.
 */
export function extractClientIp(get: HeaderGetter): string {
  const platformHeaders = ['x-vercel-forwarded-for', 'cf-connecting-ip', 'x-real-ip'];
  for (const name of platformHeaders) {
    const ip = normalizeIp(get(name)?.split(',')[0]);
    if (ip) return ip;
  }
  const forwarded = normalizeIp(get('x-forwarded-for')?.split(',')[0]);
  return forwarded ?? 'unknown';
}

/** Constant-time secret comparison that does not leak the secret's length. */
export function safeEqualSecret(
  provided: string | null | undefined,
  expected: string | null | undefined
): boolean {
  if (!provided || !expected) return false;
  const a = createHash('sha256').update(provided).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

export const MIN_WEBHOOK_SECRET_LENGTH = 32;

export function isStrongSecret(secret: string | null | undefined): secret is string {
  return typeof secret === 'string' && secret.length >= MIN_WEBHOOK_SECRET_LENGTH;
}

export type BodyReadResult =
  | { ok: true; text: string }
  | { ok: false; status: 413 | 400; error: string };

/**
 * Reads a request body as text while enforcing a hard byte limit, using both
 * the declared Content-Length and the real streamed size (a client can lie).
 */
export async function readBodyWithLimit(
  request: Request,
  maxBytes: number
): Promise<BodyReadResult> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, status: 413, error: 'Payload too large' };
  }

  if (!request.body) return { ok: true, text: '' };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413, error: 'Payload too large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: 'Unable to read request body' };
  }

  return { ok: true, text: Buffer.concat(chunks).toString('utf8') };
}

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface ApiGuardDecision {
  status: number;
  error: string;
}

/**
 * CSRF / cross-origin guard for state-changing API calls.
 * Browsers always attach `Origin` to cross-site POST/PUT/PATCH/DELETE, so a
 * mismatching Origin is rejected. Server-to-server callers (webhooks) send no
 * Origin header and are authenticated by their own secret instead.
 */
export function evaluateApiOrigin(params: {
  method: string;
  pathname: string;
  origin: string | null;
  host: string | null;
}): ApiGuardDecision | null {
  const { method, pathname, origin, host } = params;
  if (!pathname.startsWith('/api/')) return null;
  if (!UNSAFE_METHODS.has(method.toUpperCase())) return null;
  if (!origin) return null;

  try {
    const originHost = new URL(origin).host;
    if (host && originHost === host) return null;
  } catch {
    // fall through to rejection
  }
  return { status: 403, error: 'Cross-origin request blocked' };
}

/**
 * Blocks cross-site programmatic fetches (e.g. attacker page using fetch/XHR)
 * to cookie-authenticated GET endpoints. Normal top-level navigations and
 * same-origin requests are allowed, as are clients without Fetch Metadata.
 */
export function isBlockedCrossSiteFetch(get: HeaderGetter): boolean {
  const site = get('sec-fetch-site');
  if (!site || site === 'same-origin' || site === 'none' || site === 'same-site') {
    return false;
  }
  return get('sec-fetch-mode') !== 'navigate';
}
