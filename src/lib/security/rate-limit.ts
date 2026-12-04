import { headers } from 'next/headers';
import { extractClientIp } from '@/lib/security/api';

interface Bucket {
  timestamps: number[];
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

const MAX_BUCKETS = 10_000;
const store = new Map<string, Bucket>();

function pruneStaleBuckets(now: number, maxWindowMs: number): void {
  if (store.size < MAX_BUCKETS) return;
  for (const [key, bucket] of store.entries()) {
    const fresh = bucket.timestamps.filter((t) => now - t < maxWindowMs);
    if (fresh.length === 0) {
      store.delete(key);
    } else {
      bucket.timestamps = fresh;
    }
  }
}

/**
 * Sliding-window in-memory rate limiter for auth actions and API endpoints.
 * Returns `{ allowed, remaining, retryAfterSec }` without leaking internal state.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): RateLimitResult {
  pruneStaleBuckets(now, windowMs);

  const bucket = store.get(key) ?? { timestamps: [] };
  const cutoff = now - windowMs;
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    store.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  bucket.timestamps.push(now);
  store.set(key, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterSec: 0,
  };
}

/**
 * Non-incrementing check: is this key already over its limit inside the window?
 * Used for failed-attempt lockouts (count failures separately, check before work).
 */
export function isRateLimited(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): boolean {
  const bucket = store.get(key);
  if (!bucket) return false;
  const cutoff = now - windowMs;
  return bucket.timestamps.filter((t) => t > cutoff).length >= limit;
}

/** Reset rate limiter buckets (intended for unit tests). */
export function resetRateLimitStore(): void {
  store.clear();
}

/**
 * Extracts the client IP, preferring platform-set headers over the
 * spoofable `x-forwarded-for` (see `extractClientIp`).
 */
export async function getClientIp(): Promise<string> {
  try {
    const hdrs = await headers();
    return extractClientIp((name) => hdrs.get(name));
  } catch {
    // Outside request scope (e.g. unit test)
  }
  return 'unknown';
}
