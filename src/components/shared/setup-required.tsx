import { Database, KeyRound, Terminal, UtensilsCrossed } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function SetupRequiredScreen() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
            <UtensilsCrossed className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            MessMate – Connect Your Supabase Project
          </h1>
          <p className="text-sm text-muted-foreground max-w-lg mx-auto">
            MessMate uses real Supabase Authentication, PostgreSQL, Row Level Security,
            and live calculations—zero mock data. Complete these 3 steps to launch.
          </p>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Quick Database & Auth Setup</CardTitle>
              <Badge variant="warning">Env Not Configured</Badge>
            </div>
            <CardDescription>
              Takes less than 2 minutes using the free Supabase tier.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5 text-sm">
            <div className="flex gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                <Database className="h-4 w-4" />
              </div>
              <div className="space-y-1">
                <p className="font-semibold">1. Run the SQL Schema in Supabase</p>
                <p className="text-muted-foreground">
                  Open your Supabase Dashboard → <strong>SQL Editor</strong> → paste and
                  run{' '}
                  <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">
                    supabase/schema_all_in_one.sql
                  </code>{' '}
                  (or run the 3 files in{' '}
                  <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">
                    supabase/migrations/
                  </code>{' '}
                  in order).
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <KeyRound className="h-4 w-4" />
              </div>
              <div className="space-y-1 flex-1">
                <p className="font-semibold">
                  2. Create <code className="font-mono text-xs">.env.local</code>
                </p>
                <p className="text-muted-foreground">
                  Copy <code className="font-mono text-xs">.env.example</code> to{' '}
                  <code className="font-mono text-xs">.env.local</code> and add your
                  Supabase Project URL and Public Anon Key (never use the service role
                  key in browser variables):
                </p>
                <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-slate-100">
{`NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY`}
                </pre>
              </div>
            </div>

            <div className="flex gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400">
                <Terminal className="h-4 w-4" />
              </div>
              <div className="space-y-1">
                <p className="font-semibold">3. Restart the Next.js Dev Server</p>
                <p className="text-muted-foreground">
                  Run{' '}
                  <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">
                    pnpm dev
                  </code>{' '}
                  and refresh this page to register your House Admin account.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
