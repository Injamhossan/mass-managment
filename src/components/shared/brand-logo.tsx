import Image from 'next/image';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  size?: number;
  className?: string;
  priority?: boolean;
}

/**
 * MessMate official app logo (`public/masslogo.png`), rendered with
 * Apple-style squircle rounding and crisp Retina scaling.
 */
export function BrandLogo({
  size = 36,
  className,
  priority = true,
}: BrandLogoProps) {
  return (
    <Image
      src="/masslogo.png"
      alt="MessMate Logo"
      width={size}
      height={size}
      priority={priority}
      className={cn(
        'shrink-0 rounded-[22%] object-cover shadow-xs select-none',
        className
      )}
    />
  );
}
