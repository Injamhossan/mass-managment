import { z } from 'zod';

const uuidSchema = z.string().uuid();

export function isValidUuid(value: unknown): value is string {
  return uuidSchema.safeParse(value).success;
}

const ALLOWED_RECEIPT_EXT = /\.(jpe?g|png|webp|gif|heic|heif|pdf)$/i;

/**
 * Validates that a Supabase Storage receipt path belongs strictly to the caller's house,
 * contains no path traversal (`..`), uses safe ASCII characters, and has an allowlisted
 * image/PDF extension (blocking `.svg`, `.html`, etc.).
 */
export function validateReceiptPath(
  receiptUrl: string | null | undefined,
  houseId: string
): string | null {
  if (!receiptUrl) return null;
  const trimmed = receiptUrl.trim();
  if (
    !trimmed.startsWith(`${houseId}/`) ||
    trimmed.includes('..') ||
    !/^[a-zA-Z0-9/_.-]+$/.test(trimmed) ||
    !ALLOWED_RECEIPT_EXT.test(trimmed)
  ) {
    throw new Error('Invalid receipt file path or unsupported file type');
  }
  return trimmed;
}

interface SupabaseLikeError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

/**
 * Patterns that indicate internal PostgreSQL/system details which must NEVER be
 * shown verbatim to end users.
 */
const INTERNAL_ERROR_PATTERN =
  /\b(relation|column|constraint|violates|syntax error|permission denied for|schema|pg_|supabase|jwt|pgrst|function\s+public\.)\b/i;

/**
 * Logs full error details server-side and returns a safe, user-friendly message
 * to the client without exposing database schema, SQL, or stack traces.
 */
export function handleSafeError(
  context: string,
  error: unknown,
  fallbackMessage = 'Something went wrong. Please try again.'
): string {
  const err = (error ?? {}) as SupabaseLikeError;

  // Log diagnostic details on server only
  if (process.env.NODE_ENV !== 'test') {
    console.error(`[Hishably Security/Error] ${context}:`, {
      code: err.code,
      message: err.message,
      details: err.details,
    });
  }

  // Known PostgreSQL error codes mapped to clean user-friendly messages
  if (err.code === '23505') {
    return 'A matching record already exists.';
  }
  if (err.code === '23503') {
    return 'This record is linked to existing data and cannot be modified or deleted.';
  }
  if (err.code === '22P02') {
    return 'Invalid input format provided.';
  }
  if (err.code === '42501') {
    return 'You do not have permission to perform this action.';
  }

  // Explicit business-rule RAISE EXCEPTION messages from our own RPCs (SQLSTATE P0001)
  // are safe to surface if they do not contain internal SQL/schema keywords.
  if (
    err.code === 'P0001' &&
    typeof err.message === 'string' &&
    err.message.trim().length > 0 &&
    err.message.length <= 220 &&
    !INTERNAL_ERROR_PATTERN.test(err.message)
  ) {
    return err.message.trim();
  }

  return fallbackMessage;
}
