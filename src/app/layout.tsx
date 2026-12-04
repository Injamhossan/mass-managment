import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { AppToaster } from '@/components/ui/sonner';
import { ThemeProvider } from '@/providers/theme-provider';
import { QueryProvider } from '@/providers/query-provider';
import './globals.css';

const dmSans = localFont({
  src: './fonts/dm-sans-latin-wght-normal.woff2',
  variable: '--font-dm-sans',
  weight: '100 1000',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'Hishably – Less Hassle. More Balance.',
    template: '%s | Hishably',
  },
  description:
    'Hishably – Less Hassle. More Balance. Full-stack bachelor mess management platform for daily meals, bazar receipts, bKash/Nagad/Rocket deposits, and automated monthly settlements.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`h-full ${dmSans.variable}`}>
      <body className="min-h-full bg-background text-foreground font-sans antialiased">
        <ThemeProvider>
          <QueryProvider>
            {children}
            <AppToaster />
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
