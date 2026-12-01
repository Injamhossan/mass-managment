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
    default: 'MessMate – Smart Bachelor Meal Manager',
    template: '%s | MessMate',
  },
  description:
    'Full-stack bachelor mess management system for monthly meals, bazar expenses, money collections, and automated financial settlements.',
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
