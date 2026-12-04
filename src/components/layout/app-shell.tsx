'use client';

import { useState, type ReactNode } from 'react';
import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  Calculator,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  ShoppingBasket,
  Sun,
  Users,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { cn, getInitials } from '@/lib/utils';
import { BrandLogo } from '@/components/shared/brand-logo';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PeriodStatusBadge, RoleBadge } from '@/components/shared/status-badge';
import {
  PlatformAnnouncementBar,
  type PlatformAnnouncementProps,
} from '@/components/shared/platform-announcement-bar';
import { useTheme } from '@/providers/theme-provider';
import { usePeriodSelection } from '@/hooks/use-period-query';
import { logoutAction } from '@/actions/auth.actions';
import type { AuthHouseContext, MonthlyPeriodRow } from '@/types/member.types';

interface AppShellProps {
  ctx: AuthHouseContext;
  periods: MonthlyPeriodRow[];
  selectedPeriod: MonthlyPeriodRow;
  pendingCount: number;
  isPlatformAdmin?: boolean;
  announcement?: PlatformAnnouncementProps;
  children: ReactNode;
}

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/meals', label: 'Meals', icon: Utensils },
  { href: '/expenses', label: 'Bazar & Expenses', icon: ShoppingBasket },
  { href: '/collections', label: 'Collections', icon: Wallet },
  { href: '/accounting', label: 'Accounting', icon: Calculator },
  { href: '/members', label: 'Members', icon: Users },
  { href: '/reports', label: 'Monthly Reports', icon: FileBarChart2 },
  { href: '/history', label: 'Previous Months', icon: CalendarClock },
  { href: '/settings', label: 'Settings', icon: Settings },
];

const MOBILE_BOTTOM_ITEMS = [
  { href: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { href: '/meals', label: 'Meals', icon: Utensils },
  { href: '/expenses', label: 'Bazar', icon: ShoppingBasket },
  { href: '/collections', label: 'Collect', icon: Wallet },
  { href: '/reports', label: 'Reports', icon: FileBarChart2 },
];

/** Shows an Apple spinner inside a <Link> while its navigation is pending (instant feedback). */
function LinkPending({ className }: { className?: string }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return <Spinner className={cn('h-3.5 w-3.5 ml-auto', className)} />;
}

export function AppShell({
  ctx,
  periods,
  selectedPeriod,
  pendingCount,
  isPlatformAdmin = false,
  announcement,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const { selectPeriod, isPending: isSwitchingPeriod } = usePeriodSelection();

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop Collapsible Sidebar (heavier structural material than floating bars) */}
      <aside
        className={cn(
          'hidden lg:flex flex-col border-r border-border/60 bg-card/85 dark:bg-card/75 backdrop-blur-xl transition-[width] duration-300 ease-out sticky top-0 h-screen shrink-0',
          collapsed ? 'w-[74px]' : 'w-64'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-border/60 px-4">
          <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden press">
            <BrandLogo size={34} />
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-[15px] font-semibold tracking-[-0.015em] truncate">
                  MessMate
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {ctx.house.name}
                </p>
              </div>
            )}
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </Button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.98]',
                  active
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                  collapsed && 'justify-center px-2'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
                {!collapsed && <LinkPending />}
              </Link>
            );
          })}
          {isPlatformAdmin && (
            <div className="pt-3 mt-3 border-t border-border/60">
              <Link
                href="/super-admin"
                title={collapsed ? 'Owner Console' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.98]',
                  isActive('/super-admin')
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-secondary/70 text-foreground hover:bg-secondary',
                  collapsed && 'justify-center px-2'
                )}
              >
                <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
                {!collapsed && <span className="truncate">Owner Console</span>}
                {!collapsed && <LinkPending />}
              </Link>
            </div>
          )}
        </nav>

        <div className="border-t border-border/60 p-3">
          {!collapsed ? (
            <div className="rounded-2xl bg-secondary/75 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold truncate">
                  {ctx.currentMember.display_name}
                </span>
                <RoleBadge role={ctx.currentMember.role} />
              </div>
              <p className="text-[11px] text-muted-foreground truncate">
                {ctx.userEmail}
              </p>
            </div>
          ) : (
            <div className="flex justify-center">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {getInitials(ctx.currentMember.display_name)}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-sm animate-scrim"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col material-bar border-r border-border/60 shadow-xl animate-drawer">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <div className="flex items-center gap-2.5">
                <BrandLogo size={36} />
                <div>
                  <p className="text-sm font-bold">MessMate</p>
                  <p className="text-xs text-muted-foreground">{ctx.house.name}</p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.98]',
                      active
                        ? 'bg-primary/10 text-primary'
                        : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                    <LinkPending />
                  </Link>
                );
              })}
              {isPlatformAdmin && (
                <div className="pt-3 mt-3 border-t border-border/60">
                  <Link
                    href="/super-admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.98]',
                      isActive('/super-admin')
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary/70 text-foreground hover:bg-secondary'
                    )}
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
                    <span>Owner Console</span>
                    <LinkPending />
                  </Link>
                </div>
              )}
            </nav>

            <div className="border-t border-border p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Role</span>
                <RoleBadge role={ctx.currentMember.role} />
              </div>
              <form action={logoutAction}>
                <Button variant="outline" className="w-full justify-start" type="submit">
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </Button>
              </form>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 overflow-x-clip">
        {/* Sticky Topbar */}
        <header className="sticky top-0 z-30 flex h-14 sm:h-16 items-center justify-between gap-2 sm:gap-3 border-b border-border/50 material-bar px-3 sm:px-4 lg:px-6">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden shrink-0 h-9 w-9"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <Link
              href="/dashboard"
              className="lg:hidden shrink-0"
              aria-label="MessMate Dashboard"
            >
              <BrandLogo size={30} />
            </Link>

            {/* Month Period Selector */}
            <div className="flex items-center gap-2 min-w-0 flex-1 max-w-[230px] sm:max-w-none sm:flex-none">
              <Select
                value={selectedPeriod.id}
                disabled={isSwitchingPeriod}
                onValueChange={(value) => selectPeriod(value)}
              >
                <SelectTrigger className="w-full sm:w-[210px] h-9 text-xs sm:text-sm font-medium">
                  <SelectValue placeholder="Select month" />
                </SelectTrigger>
                <SelectContent>
                  {periods.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      <span className="flex items-center gap-2">
                        <span>{p.label}</span>
                        {p.status === 'closed' && (
                          <span className="text-[10px] uppercase text-muted-foreground">
                            (Closed)
                          </span>
                        )}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="hidden sm:block shrink-0">
                <PeriodStatusBadge status={selectedPeriod.status} />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {ctx.isAdmin && pendingCount > 0 && (
              <Link href="/expenses">
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 bg-amber-500/14 text-amber-800 hover:bg-amber-500/20 dark:bg-amber-400/15 dark:text-amber-300"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Pending</span>
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-600/15 px-1.5 text-[11px] font-semibold tabular-nums dark:bg-amber-400/20">
                    {pendingCount}
                  </span>
                </Button>
              </Link>
            )}

            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle light or dark mode"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-full border border-border/60 bg-card p-1 pr-2.5 text-left transition-[background-color,transform] duration-150 hover:bg-secondary active:scale-[0.98] cursor-pointer"
                >
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    {getInitials(ctx.currentMember.display_name)}
                  </div>
                  <span className="hidden md:inline text-xs font-medium max-w-[120px] truncate">
                    {ctx.currentMember.display_name}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <p className="text-sm font-semibold text-foreground">
                    {ctx.currentMember.display_name}
                  </p>
                  <p className="text-xs font-normal text-muted-foreground truncate">
                    {ctx.userEmail}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings">
                    <Settings className="h-4 w-4" />
                    Settings & Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/history">
                    <CalendarClock className="h-4 w-4" />
                    Previous Months
                  </Link>
                </DropdownMenuItem>
                {isPlatformAdmin && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link href="/super-admin">
                        <ShieldCheck className="h-4 w-4 text-primary" />
                        Owner Super Admin
                      </Link>
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelect={(e) => {
                    e.preventDefault();
                    void logoutAction();
                  }}
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {announcement && (
          <PlatformAnnouncementBar
            enabled={announcement.enabled}
            text={announcement.text}
            tone={announcement.tone}
          />
        )}

        {/* Page Body */}
        <main className="flex-1 px-3 py-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:p-5 sm:pb-24 lg:p-6 lg:pb-8 max-w-[1440px] w-full mx-auto space-y-5 sm:space-y-6 min-w-0">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 border-t border-border/50 material-bar px-1 pt-1.5 pb-[calc(0.4rem+env(safe-area-inset-bottom))] lg:hidden"
      >
        {MOBILE_BOTTOM_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-[color,transform] duration-150 active:scale-95',
                active
                  ? 'text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
              <LinkPending className="absolute top-1 right-2 ml-0 h-3 w-3" />
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
