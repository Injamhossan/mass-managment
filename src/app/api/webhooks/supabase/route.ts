import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

const webhookEventSchema = z.object({
  type: z.enum(['INSERT', 'UPDATE', 'DELETE', 'MONTHLY_ROLLOVER']),
  table: z.string().min(1),
  schema: z.string().default('public'),
  record: z.record(z.string(), z.unknown()).nullable().optional(),
  old_record: z.record(z.string(), z.unknown()).nullable().optional(),
});

function verifySecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const expectedSecret = process.env.MESSMATE_WEBHOOK_SECRET;
  const providedSecret = request.headers.get('x-messmate-webhook-secret');

  if (!verifySecret(providedSecret, expectedSecret)) {
    return NextResponse.json({ error: 'Unauthorized webhook request' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = webhookEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid webhook schema', issues: parsed.error.issues },
      { status: 422 }
    );
  }

  return NextResponse.json({
    received: true,
    eventType: parsed.data.type,
    table: parsed.data.table,
    timestamp: new Date().toISOString(),
  });
}

export async function GET() {
  return NextResponse.json({
    service: 'messmate-webhooks',
    status: 'ok',
  });
}
