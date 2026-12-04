'use server';

import { randomUUID } from 'node:crypto';
import { createClient as createSupabaseAdminClient, type SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import {
  getActiveAuthHouseContext,
  getHousePlatformControl,
  getPlatformAdminContext,
  getPlatformSettings,
  getUserAccountControl,
  resolveFeaturePermission,
} from '@/lib/platform/guards';
import {
  handleSafeError,
  isValidUuid,
  validateReceiptPath,
} from '@/lib/security/errors';
import { checkRateLimit } from '@/lib/security/rate-limit';
import type { ActionResult } from '@/types/accounting.types';
import type { Database } from '@/types/database.types';

const RECEIPTS_BUCKET = 'receipts';
const MAX_RECEIPT_BYTES = 8 * 1024 * 1024; // 8 MB

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'application/pdf': 'pdf',
};

const ALLOWED_EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  pdf: 'application/pdf',
};

function getServerAdminClient(): SupabaseClient<Database> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !serviceKey) return null;
  return createSupabaseAdminClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function ensureReceiptsBucket(admin: SupabaseClient<Database>): Promise<void> {
  const { data: existing } = await admin.storage.getBucket(RECEIPTS_BUCKET);
  if (existing) return;
  await admin.storage.createBucket(RECEIPTS_BUCKET, {
    public: false,
    fileSizeLimit: MAX_RECEIPT_BYTES,
    allowedMimeTypes: Object.keys(ALLOWED_MIME_TO_EXT),
  });
}

/**
 * Server-verified receipt upload for both Bazar/Expenses and Funding/Collections.
 * Enforces house membership, period ownership, file size (<= 8 MB), and strict
 * image/PDF type allowlisting.
 */
export async function uploadReceiptAction(
  formData: FormData
): Promise<ActionResult<{ path: string }>> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (ctx.currentMember.status !== 'active') {
    return { success: false, error: 'Only active house members can upload receipts.' };
  }

  const [settings, platformAdmin, userControl, houseControl] = await Promise.all([
    getPlatformSettings(),
    getPlatformAdminContext(),
    getUserAccountControl(ctx.userId),
    getHousePlatformControl(ctx.house.id),
  ]);

  const canUpload = resolveFeaturePermission({
    globalAllowed: settings.allowReceiptUploads,
    houseOverride: houseControl?.allow_receipt_uploads_override,
    userAllowed: userControl?.can_upload_receipts,
    isPlatformAdmin: Boolean(platformAdmin),
  });
  if (!canUpload) {
    return {
      success: false,
      error: 'Receipt uploads are currently disabled by the site administrator.',
    };
  }

  const rate = checkRateLimit(`upload-receipt:${ctx.userId}`, 30, 15 * 60 * 1000);
  if (!rate.allowed) {
    return {
      success: false,
      error: `Too many uploads. Please wait ${rate.retryAfterSec} seconds and try again.`,
    };
  }

  const periodId = String(formData.get('periodId') ?? '');
  const rawKind = String(formData.get('kind') ?? 'expenses');
  const kind = rawKind === 'collections' ? 'collections' : 'expenses';
  const fileEntry = formData.get('file');

  if (!isValidUuid(periodId)) {
    return { success: false, error: 'Invalid monthly period.' };
  }
  if (!(fileEntry instanceof File)) {
    return { success: false, error: 'Please select a receipt image or PDF file.' };
  }
  if (fileEntry.size <= 0) {
    return { success: false, error: 'Selected file is empty.' };
  }
  if (fileEntry.size > MAX_RECEIPT_BYTES) {
    return { success: false, error: 'Receipt file must be under 8 MB.' };
  }

  const mime = (fileEntry.type || '').toLowerCase().trim();
  const rawExt = fileEntry.name.split('.').pop()?.toLowerCase().trim() ?? '';

  let safeExt = ALLOWED_MIME_TO_EXT[mime];
  let safeContentType = mime;

  if (!safeExt && rawExt && ALLOWED_EXT_TO_MIME[rawExt]) {
    safeExt = rawExt === 'jpeg' ? 'jpg' : rawExt;
    safeContentType = ALLOWED_EXT_TO_MIME[rawExt];
  }

  if (!safeExt || !safeContentType) {
    return {
      success: false,
      error: 'Only JPG, PNG, WebP, GIF, HEIC, or PDF receipt files are allowed.',
    };
  }

  // Verify the monthly period belongs to this user's house
  const supabase = await createClient();
  const { data: period } = await supabase
    .from('monthly_periods')
    .select('id, status')
    .eq('id', periodId)
    .eq('house_id', ctx.house.id)
    .maybeSingle();

  if (!period) {
    return { success: false, error: 'Monthly period not found for your house.' };
  }
  if (period.status === 'closed') {
    return { success: false, error: 'Cannot upload receipts to a closed monthly period.' };
  }

  const storagePath = `${ctx.house.id}/${periodId}/${kind}/${Date.now()}-${randomUUID()}.${safeExt}`;
  const fileBuffer = Buffer.from(await fileEntry.arrayBuffer());

  const admin = getServerAdminClient();
  if (admin) {
    try {
      await ensureReceiptsBucket(admin);
    } catch {
      // Bucket may already exist; upload error below will report if still unavailable
    }
    const { error } = await admin.storage
      .from(RECEIPTS_BUCKET)
      .upload(storagePath, fileBuffer, {
        contentType: safeContentType,
        upsert: false,
      });

    if (error) {
      return {
        success: false,
        error: handleSafeError(
          'uploadReceiptAction(admin)',
          error,
          'Could not upload receipt file. Please try again.'
        ),
      };
    }

    return { success: true, data: { path: storagePath }, message: 'Receipt uploaded' };
  }

  // Fallback to authenticated user session (uses storage.objects RLS policies)
  const { error } = await supabase.storage
    .from(RECEIPTS_BUCKET)
    .upload(storagePath, fileBuffer, {
      contentType: safeContentType,
      upsert: false,
    });

  if (error) {
    return {
      success: false,
      error: handleSafeError(
        'uploadReceiptAction(rls)',
        error,
        'Could not upload receipt file. Ensure the private "receipts" storage bucket exists in Supabase.'
      ),
    };
  }

  return { success: true, data: { path: storagePath }, message: 'Receipt uploaded' };
}

/**
 * Generates a short-lived (5-minute) signed URL for viewing a house-scoped receipt.
 */
export async function getReceiptSignedUrlAction(
  receiptPath: string
): Promise<ActionResult<{ url: string; isPdf: boolean }>> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };

  let safePath: string | null = null;
  try {
    safePath = validateReceiptPath(receiptPath, ctx.house.id);
  } catch {
    return { success: false, error: 'Invalid receipt path.' };
  }
  if (!safePath) {
    return { success: false, error: 'No receipt attached.' };
  }

  const storageClient = getServerAdminClient() ?? (await createClient());
  const { data, error } = await storageClient.storage
    .from(RECEIPTS_BUCKET)
    .createSignedUrl(safePath, 300);

  if (error || !data?.signedUrl) {
    return {
      success: false,
      error: handleSafeError(
        'getReceiptSignedUrlAction',
        error,
        'Could not load receipt preview.'
      ),
    };
  }

  return {
    success: true,
    data: {
      url: data.signedUrl,
      isPdf: safePath.toLowerCase().endsWith('.pdf'),
    },
  };
}
