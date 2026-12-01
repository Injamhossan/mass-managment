'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ExternalLink,
  Eye,
  FileText,
  ImageIcon,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getReceiptSignedUrlAction,
  uploadReceiptAction,
} from '@/actions/receipt.actions';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const MAX_CLIENT_BYTES = 8 * 1024 * 1024;
const COMPRESS_THRESHOLD_BYTES = 1.2 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 1600;

/**
 * Compresses large browser-decodable photos (e.g. 6-12 MB phone camera shots)
 * into crisp ~250 KB JPEGs so uploads succeed quickly on mobile connections.
 */
async function optimizeReceiptImageIfNeeded(file: File): Promise<File> {
  const compressibleTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  if (!compressibleTypes.includes(file.type.toLowerCase())) return file;
  if (file.size <= COMPRESS_THRESHOLD_BYTES) return file;

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });

      const scale = Math.min(
        1,
        MAX_IMAGE_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
      );
      const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
      const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;

      ctx.drawImage(img, 0, 0, targetW, targetH);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.84)
      );
      if (!blob || blob.size >= file.size) return file;

      const baseName = file.name.replace(/\.[^.]+$/, '') || 'receipt';
      return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return file;
  }
}

export interface ReceiptPreviewState {
  url: string;
  isPdf: boolean;
  title?: string;
}

export function useReceiptPreview() {
  const [preview, setPreview] = useState<ReceiptPreviewState | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const openReceipt = async (path: string, title?: string) => {
    setLoadingPreview(true);
    try {
      const res = await getReceiptSignedUrlAction(path);
      if (!res.success || !res.data) {
        toast.error(res.error ?? 'Could not load receipt');
        return;
      }
      setPreview({
        url: res.data.url,
        isPdf: res.data.isPdf,
        title,
      });
    } catch {
      toast.error('Could not load receipt');
    } finally {
      setLoadingPreview(false);
    }
  };

  return {
    preview,
    loadingPreview,
    openReceipt,
    closeReceipt: () => setPreview(null),
  };
}

interface ReceiptUploadFieldProps {
  id: string;
  label?: string;
  periodId: string;
  kind: 'expenses' | 'collections';
  value: string | null;
  onChange: (path: string | null) => void;
  onUploadingChange?: (uploading: boolean) => void;
  onPreviewPath?: (path: string) => void;
}

export function ReceiptUploadField({
  id,
  label = 'Receipt / Payment Screenshot (Optional, max 8 MB)',
  periodId,
  kind,
  value,
  onChange,
  onUploadingChange,
  onPreviewPath,
}: ReceiptUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [localPreview, setLocalPreview] = useState<{
    path: string;
    thumbUrl: string | null;
    fileName: string;
  } | null>(null);

  const activePreview =
    value && localPreview?.path === value ? localPreview : null;
  const localThumb = activePreview?.thumbUrl ?? null;
  const fileName = activePreview?.fileName ?? null;

  useEffect(() => {
    const thumb = localPreview?.thumbUrl;
    return () => {
      if (thumb) URL.revokeObjectURL(thumb);
    };
  }, [localPreview]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    setUploading(true);
    onUploadingChange?.(true);
    try {
      const processed = await optimizeReceiptImageIfNeeded(rawFile);
      if (processed.size > MAX_CLIENT_BYTES) {
        toast.error('Receipt file must be under 8 MB');
        e.target.value = '';
        return;
      }

      const formData = new FormData();
      formData.append('periodId', periodId);
      formData.append('kind', kind);
      formData.append('file', processed);

      const res = await uploadReceiptAction(formData);
      if (!res.success || !res.data) {
        toast.error(res.error ?? 'Failed to upload receipt');
        e.target.value = '';
        return;
      }

      const nextThumb =
        processed.type.startsWith('image/') &&
        !processed.type.includes('heic') &&
        !processed.type.includes('heif')
          ? URL.createObjectURL(processed)
          : null;
      setLocalPreview({
        path: res.data.path,
        thumbUrl: nextThumb,
        fileName: rawFile.name,
      });
      onChange(res.data.path);
      toast.success('Receipt attached');
    } catch {
      toast.error('Failed to upload receipt. Please try again.');
      e.target.value = '';
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
    }
  };

  const handleRemove = () => {
    setLocalPreview(null);
    if (inputRef.current) inputRef.current.value = '';
    onChange(null);
  };

  const isPdf = value?.toLowerCase().endsWith('.pdf') ?? false;

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/*,.heic,.heif,application/pdf"
        disabled={uploading}
        onChange={handleFileChange}
        className="sr-only"
      />

      {!value ? (
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-dashed border-border bg-secondary/40 px-4 py-3.5 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:bg-secondary/70 hover:text-foreground disabled:opacity-60 cursor-pointer"
        >
          {uploading ? (
            <>
              <Spinner className="h-4 w-4" />
              <span>Uploading receipt...</span>
            </>
          ) : (
            <>
              <Camera className="h-4 w-4 text-primary shrink-0" />
              <span className="font-medium text-foreground">
                Upload Picture or Screenshot
              </span>
              <span className="hidden sm:inline text-xs text-muted-foreground">
                (JPG, PNG, WebP, PDF)
              </span>
            </>
          )}
        </button>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <div className="flex items-center gap-2.5 min-w-0">
            {localThumb ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={localThumb}
                alt="Receipt thumbnail"
                className="h-11 w-11 shrink-0 rounded-xl object-cover border border-border/60 bg-card"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                {isPdf ? (
                  <FileText className="h-5 w-5" />
                ) : (
                  <ImageIcon className="h-5 w-5" />
                )}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                {fileName || (isPdf ? 'PDF Receipt Attached' : 'Receipt Image Attached')}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Stored securely in house receipts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onPreviewPath && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => onPreviewPath(value)}
                title="Preview receipt"
              >
                <Eye className="h-4 w-4" />
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              title="Replace receipt"
            >
              {uploading ? <Spinner className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-destructive"
              disabled={uploading}
              onClick={handleRemove}
              title="Remove receipt"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReceiptPreviewDialog({
  preview,
  onClose,
}: {
  preview: ReceiptPreviewState | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(preview)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{preview?.title || 'Attached Receipt'}</DialogTitle>
        </DialogHeader>
        {preview && (
          <div className="space-y-3">
            {preview.isPdf ? (
              <iframe
                src={preview.url}
                title="Receipt PDF preview"
                className="w-full h-[65vh] rounded-xl border border-border bg-secondary/20"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={preview.url}
                alt="Attached receipt"
                className="w-full max-h-[65vh] object-contain rounded-xl border border-border bg-secondary/20"
              />
            )}
            <div className="flex justify-end">
              <Button asChild variant="outline" size="sm">
                <a href={preview.url} target="_blank" rel="noreferrer">
                  <ExternalLink className="h-4 w-4" />
                  Open Full Size
                </a>
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
