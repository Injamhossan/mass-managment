'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Building2,
  ChevronDown,
  ChevronUp,
  FileClock,
  LayoutDashboard,
  LogOut,
  Moon,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';
import { logoutAction } from '@/actions/auth.actions';
import { formatCurrency } from '@/lib/currency';
import { cn } from '@/lib/utils';
import { useTheme } from '@/providers/theme-provider';
import type { SuperAdminDashboardData } from '@/types/platform.types';
import { BrandLogo } from '@/components/shared/brand-logo';
import { StatCard } from '@/components/shared/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { UsersControlPanel } from './users-control-panel';
import { HousesControlPanel } from './houses-control-panel';
import { SiteControlsPanel } from './site-controls-panel';

type ConsoleTab = 'overview' | 'users' | 'houses' | 'controls' | 'audit';

export function SuperAdminConsole({ data }: { data: SuperAdminDashboardData }) {
  const { admin, settings, metrics, users, houses, auditLogs, houseAuditLogs } = data;
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<ConsoleTab>('overview');
  const [auditScope, setAuditScope] = useState<'platform' | 'houses'>('platform');
  const [auditSearch, setAuditSearch] = useState('');
  const [expandedHouseLogId, setExpandedHouseLogId] = useState<string | null>(null);

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (log) =>
        log.action.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        (log.actor_email ?? '').toLowerCase().includes(q) ||
        (log.target_id ?? '').toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const filteredHouseLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return houseAuditLogs;
    return houseAuditLogs.filter(
      (log) =>
        log.houseName.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.entityType.toLowerCase().includes(q) ||
        (log.actorName ?? '').toLowerCase().includes(q) ||
        (log.reason ?? '').toLowerCase().includes(q)
    );
  }, [houseAuditLogs, auditSearch]);

  const roleLabel =
    admin.role === 'owner'
      ? 'Website Owner'
      : admin.role === 'super_admin'
        ? 'Super Admin'
        : 'Support Admin';

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Translucent Apple Executive Header */}
      <header className="sticky top-0 z-40 border-b border-border/50 material-bar">
        <div className="mx-auto flex h-14 sm:h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link href="/" className="flex items-center gap-2 shrink-0 press">
              <BrandLogo size={28} />
              <span className="text-[15px] font-semibold tracking-[-0.015em]">
                Hishably
              </span>
            </Link>
            <span className="text-border hidden sm:inline">/</span>
            <span className="hidden sm:inline text-xs font-medium text-muted-foreground truncate">
              Owner Control Center
            </span>
            <Badge variant="info" className="hidden md:inline-flex">
              {roleLabel}
            </Badge>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {admin.hasHouseMembership && (
              <Button asChild variant="secondary" size="sm">
                <Link href="/dashboard">
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">My House</span>
                </Link>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 sm:h-8 sm:w-8"
              onClick={toggleTheme}
              aria-label="Toggle light or dark mode"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </Button>
            <form action={logoutAction}>
              <Button variant="ghost" size="sm" type="submit">
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 space-y-6">
        {/* Console Title & Live Status Strip */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em]">
              Platform Command Center
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Signed in as <strong className="text-foreground">{admin.email}</strong> ·
              Full control over website switches, users, houses, plans, and audit logs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {settings.maintenanceMode ? (
              <Badge variant="warning">Maintenance Mode Active</Badge>
            ) : (
              <Badge variant="positive">Platform Live</Badge>
            )}
            {settings.announcementEnabled && settings.announcementText.trim() && (
              <Badge variant="info">Announcement Live</Badge>
            )}
          </div>
        </div>

        {/* Apple Segmented Navigation Strip */}
        <nav
          aria-label="Owner Console Sections"
          className="inline-flex w-full sm:w-auto max-w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-2xl bg-secondary p-1"
        >
          {(
            [
              { id: 'overview', label: 'Overview', icon: Activity },
              {
                id: 'users',
                label: `Users (${metrics.totalUsers})`,
                icon: Users,
              },
              {
                id: 'houses',
                label: `Houses (${metrics.totalHouses})`,
                icon: Building2,
              },
              {
                id: 'controls',
                label: 'Site Controls',
                icon: SlidersHorizontal,
              },
              {
                id: 'audit',
                label: 'Audit Logs',
                icon: FileClock,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.98] cursor-pointer',
                  active
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Tab 1: Executive Overview */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard
                title="Registered Users"
                value={String(metrics.totalUsers)}
                subtitle={`${metrics.platformAdminsCount} platform admin(s) · ${metrics.suspendedUsersCount} suspended`}
                icon={<Users className="h-4 w-4" />}
                tone="primary"
              />
              <StatCard
                title="Active Mess Houses"
                value={String(metrics.totalHouses)}
                subtitle={`${metrics.totalActiveMembers} active members · ${metrics.suspendedHousesCount} paused`}
                icon={<Building2 className="h-4 w-4" />}
                tone="default"
              />
              <StatCard
                title="Approved Bazar Volume"
                value={formatCurrency(metrics.totalExpensesVolume, '৳')}
                subtitle={`Across ${metrics.totalPeriods} monthly accounting period(s)`}
                icon={<Activity className="h-4 w-4" />}
                tone="primary"
              />
              <StatCard
                title="Approved Collections Volume"
                value={formatCurrency(metrics.totalCollectionsVolume, '৳')}
                subtitle="Total approved bKash, Nagad, Rocket, Bank & Cash deposits"
                icon={<Wallet className="h-4 w-4" />}
                tone="positive"
              />
              <StatCard
                title="Plan Distribution"
                value={`${metrics.planCounts.free} / ${metrics.planCounts.pro} / ${metrics.planCounts.hostel}`}
                subtitle="Starter Free · Pro Mess · Hostel houses"
                icon={<ShieldCheck className="h-4 w-4" />}
                tone="default"
              />
              <StatCard
                title="Active Site Switches"
                value={
                  settings.maintenanceMode
                    ? 'Maintenance'
                    : settings.allowNewRegistrations
                      ? 'Open'
                      : 'Signups Paused'
                }
                subtitle={`House creation: ${settings.allowHouseCreation ? 'On' : 'Off'} · Exports: ${settings.allowExports ? 'On' : 'Off'}`}
                icon={<SlidersHorizontal className="h-4 w-4" />}
                tone={settings.maintenanceMode ? 'warning' : 'positive'}
              />
            </div>

            {/* Quick System Health + Recent Houses + Recent Audit Actions */}
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="rounded-3xl">
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle>Live Feature Switch Status</CardTitle>
                    <CardDescription>
                      Global user functions currently enforced across Hishably
                    </CardDescription>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setActiveTab('controls')}
                  >
                    Configure
                  </Button>
                </CardHeader>
                <CardContent className="divide-y divide-border/60 text-sm">
                  {[
                    {
                      label: 'Maintenance Mode',
                      value: settings.maintenanceMode ? 'Enabled' : 'Off',
                      tone: settings.maintenanceMode ? 'warning' : 'positive',
                    },
                    {
                      label: 'New User Registrations',
                      value: settings.allowNewRegistrations ? 'Enabled' : 'Paused',
                      tone: settings.allowNewRegistrations ? 'positive' : 'negative',
                    },
                    {
                      label: 'House Creation',
                      value: settings.allowHouseCreation ? 'Enabled' : 'Paused',
                      tone: settings.allowHouseCreation ? 'positive' : 'negative',
                    },
                    {
                      label: 'Join via Invite Code',
                      value: settings.allowHouseJoins ? 'Enabled' : 'Paused',
                      tone: settings.allowHouseJoins ? 'positive' : 'negative',
                    },
                    {
                      label: 'Receipt Uploads',
                      value: settings.allowReceiptUploads ? 'Enabled' : 'Paused',
                      tone: settings.allowReceiptUploads ? 'positive' : 'negative',
                    },
                    {
                      label: 'Report Exports',
                      value: settings.allowExports ? 'Enabled' : 'Paused',
                      tone: settings.allowExports ? 'positive' : 'negative',
                    },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0"
                    >
                      <span className="text-foreground/90">{row.label}</span>
                      <Badge
                        variant={
                          row.tone as 'positive' | 'negative' | 'warning'
                        }
                      >
                        {row.value}
                      </Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className="rounded-3xl">
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle>Recent Owner Activity</CardTitle>
                    <CardDescription>
                      Latest platform-wide administrative actions
                    </CardDescription>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setActiveTab('audit')}
                  >
                    View All
                  </Button>
                </CardHeader>
                <CardContent>
                  {auditLogs.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      No platform admin actions logged yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-border/60">
                      {auditLogs.slice(0, 6).map((log) => (
                        <div
                          key={log.id}
                          className="py-2.5 first:pt-0 last:pb-0 space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-foreground truncate">
                              {log.summary}
                            </p>
                            <Badge variant="secondary" className="shrink-0 font-mono text-[10px]">
                              {log.action}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {log.actor_email || 'System'} ·{' '}
                            {new Date(log.created_at).toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* Tab 2: Users Management */}
        {activeTab === 'users' && (
          <UsersControlPanel admin={admin} users={users} />
        )}

        {/* Tab 3: Houses & Subscriptions */}
        {activeTab === 'houses' && <HousesControlPanel houses={houses} />}

        {/* Tab 4: Website Controls */}
        {activeTab === 'controls' && <SiteControlsPanel settings={settings} />}

        {/* Tab 5: Internal Audit Logs (Platform Owner + House Database Logs) */}
        {activeTab === 'audit' && (
          <Card className="rounded-3xl">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Internal Audit Logs</CardTitle>
                <CardDescription>
                  Owner-only audit trail covering both platform-wide actions and
                  internal house database changes.
                </CardDescription>
              </div>
              <div className="inline-grid grid-cols-2 rounded-full bg-secondary p-1 text-xs font-medium shrink-0">
                <button
                  type="button"
                  onClick={() => setAuditScope('platform')}
                  className={cn(
                    'rounded-full px-3.5 py-1.5 transition-[background-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer',
                    auditScope === 'platform'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  Platform ({auditLogs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAuditScope('houses')}
                  className={cn(
                    'rounded-full px-3.5 py-1.5 transition-[background-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer',
                    auditScope === 'houses'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  House Activity ({houseAuditLogs.length})
                </button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="relative max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder={
                    auditScope === 'platform'
                      ? 'Filter platform logs by action, email, or summary...'
                      : 'Filter house logs by house, entity, actor, or action...'
                  }
                  className="pl-9"
                />
              </div>

              {auditScope === 'platform' ? (
                filteredLogs.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    No platform audit logs match your filter.
                  </p>
                ) : (
                  <div className="divide-y divide-border/60">
                    {filteredLogs.map((log) => (
                      <div key={log.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="info" className="font-mono text-[10px]">
                              {log.action}
                            </Badge>
                            <span className="text-sm font-medium text-foreground">
                              {log.summary}
                            </span>
                          </div>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {new Date(log.created_at).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Actor:{' '}
                          <strong className="text-foreground">
                            {log.actor_email || 'Owner'}
                          </strong>{' '}
                          · Target: <code className="font-mono">{log.target_type}</code>
                          {log.target_id ? ` (${log.target_id})` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )
              ) : filteredHouseLogs.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  No house activity audit logs match your filter.
                </p>
              ) : (
                <div className="divide-y divide-border/60">
                  {filteredHouseLogs.map((log) => {
                    const expanded = expandedHouseLogId === log.id;
                    return (
                      <div key={log.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="secondary">{log.houseName}</Badge>
                            <Badge
                              variant={
                                log.action.includes('delete') || log.action === 'reject'
                                  ? 'negative'
                                  : log.action === 'approve' ||
                                      log.action.includes('create')
                                    ? 'positive'
                                    : 'info'
                              }
                              className="font-mono text-[10px]"
                            >
                              {log.action}
                            </Badge>
                            <code className="text-xs text-muted-foreground">
                              {log.entityType}
                            </code>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {new Date(log.createdAt).toLocaleString()}
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs"
                              onClick={() =>
                                setExpandedHouseLogId(expanded ? null : log.id)
                              }
                            >
                              {expanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                              JSON
                            </Button>
                          </div>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Actor:{' '}
                          <strong className="text-foreground">
                            {log.actorName || 'System'}
                          </strong>
                          {log.reason ? ` · ${log.reason}` : ''}
                        </p>
                        {expanded && (
                          <div className="grid gap-3 pt-1 md:grid-cols-2">
                            <div>
                              <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                                Previous State
                              </p>
                              <pre className="max-h-44 overflow-auto rounded-2xl bg-secondary p-3 font-mono text-[11px] text-foreground">
                                {log.oldData
                                  ? JSON.stringify(log.oldData, null, 2)
                                  : 'null'}
                              </pre>
                            </div>
                            <div>
                              <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                                New State
                              </p>
                              <pre className="max-h-44 overflow-auto rounded-2xl bg-secondary p-3 font-mono text-[11px] text-foreground">
                                {log.newData
                                  ? JSON.stringify(log.newData, null, 2)
                                  : 'null'}
                              </pre>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
