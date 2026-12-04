import { Info, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { AnnouncementTone } from '@/types/database.types';
import { cn } from '@/lib/utils';

export interface PlatformAnnouncementProps {
  enabled: boolean;
  text: string;
  tone: AnnouncementTone;
}

const TONE_CLASSES: Record<AnnouncementTone, string> = {
  info: 'bg-primary/[0.08] text-foreground border-b border-primary/15',
  warning:
    'bg-amber-500/[0.12] text-amber-950 dark:text-amber-200 border-b border-amber-500/20',
  positive:
    'bg-emerald-500/[0.1] text-emerald-950 dark:text-emerald-200 border-b border-emerald-500/20',
};

export function PlatformAnnouncementBar({
  enabled,
  text,
  tone,
}: PlatformAnnouncementProps) {
  const trimmed = text.trim();
  if (!enabled || !trimmed) return null;

  const Icon =
    tone === 'warning'
      ? AlertTriangle
      : tone === 'positive'
        ? CheckCircle2
        : Info;

  return (
    <div
      role="status"
      className={cn(
        'w-full px-4 py-2 text-center text-xs font-medium tracking-[-0.005em]',
        TONE_CLASSES[tone]
      )}
    >
      <div className="mx-auto flex max-w-5xl items-center justify-center gap-2">
        <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
        <span className="leading-snug">{trimmed}</span>
      </div>
    </div>
  );
}
