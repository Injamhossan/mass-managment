import { type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  isStrongSecret,
  readBodyWithLimit,
  safeEqualSecret,
  secureJson,
} from '@/lib/security/api';
import {
  checkRateLimit,
  getClientIp,
  isRateLimited,
} from '@/lib/security/rate-limit';

const MAX_WEBHOOK_BODY_BYTES = 64 * 1024; // 64 KB
const FAILED_AUTH_LIMIT = 10;
const FAILED_AUTH_WINDOW_MS = 10 * 60 * 1000;

const webhookEventSchema = z.object({
  type: z.enum(['INSERT', 'UPDATE', 'DELETE', 'MONTHLY_ROLLOVER']),
  table: z.string().min(1).max(64),
  schema: z.string().max(64).default('public'),
  record: z.record(z.string(), z.unknown()).nullable().optional(),
  old_record: z.record(z.string(), z.unknown()).nullable().optional(),
});

export async function POST(request: NextRequest) {
  const ip = await getClientIp();

  // 1. Global per-IP throttle (cheap, runs before any other work)
  const rate = checkRateLimit(`webhook:${ip}`, 60, 60_000);
  if (!rate.allowed) {
    return secureJson(
      { error: 'Too many requests' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } }
    );
  }

  // 2. Lockout after repeated failed secret attempts (blocks brute forcing)
  const failKey = `webhook-fail:${ip}`;
  if (isRateLimited(failKey, FAILED_AUTH_LIMIT, FAILED_AUTH_WINDOW_MS)) {
    return secureJson(
      { error: 'Too many failed attempts' },
      {
        status: 429,
        headers: { 'Retry-After': String(Math.ceil(FAILED_AUTH_WINDOW_MS / 1000)) },
      }
    );
  }

  // 3. Refuse to operate with a missing or weak shared secret
  const expectedSecret = process.env.MESSMATE_WEBHOOK_SECRET;
  if (!isStrongSecret(expectedSecret)) {
    console.error(
      '[MessMate Security/Webhook] MESSMATE_WEBHOOK_SECRET is missing or shorter than 32 characters.'
    );
    return secureJson({ error: 'Webhook is not available' }, { status: 503 });
  }

  // 4. Authenticate (constant-time, length-independent)
  const providedSecret = request.headers.get('x-messmate-webhook-secret');
  if (!safeEqualSecret(providedSecret, expectedSecret)) {
    checkRateLimit(failKey, FAILED_AUTH_LIMIT, FAILED_AUTH_WINDOW_MS);
    return secureJson({ error: 'Unauthorized webhook request' }, { status: 401 });
  }

  // 5. Strict content negotiation + bounded body
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('application/json')) {
    return secureJson(
      { error: 'Content-Type must be application/json' },
      { status: 415 }
    );
  }

  const bodyResult = await readBodyWithLimit(request, MAX_WEBHOOK_BODY_BYTES);
  if (!bodyResult.ok) {
    return secureJson({ error: bodyResult.error }, { status: bodyResult.status });
  }

  let body: unknown;
  try {
    body = JSON.parse(bodyResult.text);
  } catch {
    return secureJson({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = webhookEventSchema.safeParse(body);
  if (!parsed.success) {
    return secureJson({ error: 'Invalid webhook payload' }, { status: 422 });
  }

  return secureJson({
    received: true,
    eventType: parsed.data.type,
    table: parsed.data.table,
    timestamp: new Date().toISOString(),
  });
}

export async function GET() {
  return secureJson({ status: 'ok' });
}
