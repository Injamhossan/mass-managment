import { headers } from 'next/headers';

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

/** Reset rate limiter buckets (intended for unit tests). */
export function resetRateLimitStore(): void {
  store.clear();
}

/**
 * Extracts the best-effort client IP from standard proxy headers
 * (`x-forwarded-for`, `x-real-ip`, `cf-connecting-ip`).
 */
export async function getClientIp(): Promise<string> {
  try {
    const hdrs = await headers();
    const xff = hdrs.get('x-forwarded-for');
    if (xff) {
      const first = xff.split(',')[0]?.trim();
      if (first) return first.slice(0, 64);
    }
    const realIp = hdrs.get('x-real-ip') || hdrs.get('cf-connecting-ip');
    if (realIp) return realIp.trim().slice(0, 64);
  } catch {
    // Outside request scope (e.g. unit test)
  }
  return 'unknown';
}
