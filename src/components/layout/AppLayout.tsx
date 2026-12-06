import { lazy, Suspense, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Moon,
  PiggyBank,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings as SettingsIcon,
  Sparkles,
  Sun,
  Target,
  Wallet,
  WifiOff,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { format } from 'date-fns'
import { toast } from 'sonner'
import { BrandMark } from '../BrandMark'
import { Button } from '../ui/Button'
import { Spinner } from '../ui/Spinner'
import { cn } from '../../lib/cn'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { useOfflineSync } from '../../hooks/useOfflineSync'
import { useProfile } from '../../hooks/useProfile'

const TransactionForm = lazy(() =>
  import('../transactions/TransactionForm').then((m) => ({ default: m.TransactionForm })),
)

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

const DESKTOP_NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/accounts', label: 'Accounts', icon: Wallet },
  { to: '/budgets', label: 'Budgets', icon: Target },
  { to: '/savings', label: 'Savings', icon: PiggyBank },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
]

const MOBILE_HEADER_ITEMS: NavItem[] = [
  { to: '/accounts', label: 'Accounts', icon: Wallet },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
]

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-lg shadow-blue-600/30">
        <BrandMark className="h-[18px] w-[18px]" />
      </div>
      <div className="leading-tight">
        <p className="whitespace-nowrap font-display text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Finance Tracker
        </p>
        {!compact && (
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
            Personal
          </p>
        )}
      </div>
    </div>
  )
}

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-transparent text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-200"
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
    >
      {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  )
}

function MobileBottomLink({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          'flex flex-col items-center gap-1 py-2 text-[10px] font-medium transition-colors',
          isActive
            ? 'text-blue-600 dark:text-blue-400'
            : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300',
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cn(
              'flex h-7 w-11 items-center justify-center rounded-full transition-colors',
              isActive && 'bg-blue-50 dark:bg-blue-500/15',
            )}
          >
            <item.icon className="h-5 w-5" />
          </span>
          <span className="truncate px-0.5">{item.label}</span>
        </>
      )}
    </NavLink>
  )
}

export function AppLayout() {
  const { signOut, user, isDemo, resetDemo } = useAuth()
  const { data: profile } = useProfile()
  const { isOnline, pendingCount, failedCount, isSyncing, syncNow, clearFailed } = useOfflineSync()
  const location = useLocation()
  const [quickAddOpen, setQuickAddOpen] = useState(false)

  const label = profile?.display_name || user?.email || 'Account'
  const initials =
    label
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'A'

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-slate-200/70 bg-white/70 px-3 py-5 backdrop-blur-md dark:border-white/10 dark:bg-slate-950/40 lg:flex">
        <div className="px-2">
          <Brand />
        </div>

        <nav className="mt-8 flex flex-1 flex-col gap-1">
          {DESKTOP_NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                  isActive
                    ? 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/15 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/20'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100',
                )
              }
            >
              <item.icon className="h-[18px] w-[18px]" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-3 rounded-2xl border border-slate-200/80 bg-white/70 p-3 dark:border-white/10 dark:bg-white/5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-600 text-xs font-semibold text-white shadow-sm shadow-blue-600/30">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                {label}
              </p>
              <p className="truncate text-[11px] text-slate-400 dark:text-slate-500">
                {user?.email}
              </p>
            </div>
            <button
              type="button"
              onClick={() => signOut()}
              className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/70 bg-white/95 px-4 dark:border-white/10 dark:bg-[#070b14]/95 sm:px-6 lg:bg-white/80 lg:backdrop-blur-md lg:dark:bg-[#070b14]/80">
          <div className="lg:hidden">
            <Brand compact />
          </div>
          <div className="hidden items-center gap-2 text-sm text-slate-500 dark:text-slate-400 lg:flex">
            <CalendarDays className="h-4 w-4" />
            {format(new Date(), 'EEEE, d MMMM')}
          </div>
          <div className="flex items-center gap-1">
            <div className="flex items-center gap-0.5 lg:hidden">
              {MOBILE_HEADER_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  aria-label={item.label}
                  title={item.label}
                  className={({ isActive }) =>
                    cn(
                      'flex h-9 w-9 items-center justify-center rounded-xl transition-colors',
                      isActive
                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-200',
                    )
                  }
                >
                  <item.icon className="h-4 w-4" />
                </NavLink>
              ))}
            </div>
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
          {isDemo && (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200/80 bg-indigo-50/90 px-3.5 py-2.5 text-xs text-indigo-900 dark:border-indigo-500/25 dark:bg-indigo-500/10 dark:text-indigo-200"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span className="font-medium">
                  Demo mode · Sample data stored locally in your browser
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    resetDemo()
                    toast.success('Demo data reset to defaults')
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset demo
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void signOut()}>
                  Exit demo
                </Button>
              </div>
            </div>
          )}
          {(!isOnline || pendingCount > 0 || isSyncing) && (
            <div
              role="status"
              className={cn(
                'mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs',
                !isOnline
                  ? 'border-amber-200/80 bg-amber-50/90 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200'
                  : failedCount > 0
                    ? 'border-rose-200/80 bg-rose-50/90 text-rose-900 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-200'
                    : 'border-blue-200/80 bg-blue-50/90 text-blue-900 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-200',
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                {!isOnline ? (
                  <WifiOff className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <RefreshCw className={cn('h-3.5 w-3.5 shrink-0', isSyncing && 'animate-spin')} />
                )}
                <span className="font-medium">
                  {!isOnline
                    ? `Offline · Viewing cached data${
                        pendingCount > 0
                          ? ` (${pendingCount} ${pendingCount === 1 ? 'change' : 'changes'} waiting to sync)`
                          : ''
                      }`
                    : isSyncing
                      ? `Syncing ${pendingCount} offline ${pendingCount === 1 ? 'change' : 'changes'}…`
                      : failedCount > 0
                        ? `${failedCount} offline ${failedCount === 1 ? 'change' : 'changes'} failed to sync`
                        : `${pendingCount} offline ${pendingCount === 1 ? 'change' : 'changes'} waiting to sync`}
                </span>
              </div>
              {isOnline && pendingCount > 0 && !isSyncing && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => void syncNow()}>
                    Sync now
                  </Button>
                  {failedCount > 0 && (
                    <Button size="sm" variant="ghost" onClick={clearFailed}>
                      Discard failed
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
          <div key={location.pathname} className="animate-rise">
            <Suspense
              fallback={
                <div className="flex justify-center py-16">
                  <Spinner className="h-6 w-6" />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-center border-t border-slate-200/70 bg-white/95 pb-[env(safe-area-inset-bottom)] dark:border-white/10 dark:bg-[#070b14]/95 lg:hidden">
        <MobileBottomLink item={DESKTOP_NAV_ITEMS[0]} />
        <MobileBottomLink item={DESKTOP_NAV_ITEMS[1]} />
        <div className="flex items-center justify-center py-1">
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            aria-label="Add transaction"
            title="Add transaction"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-lg shadow-blue-600/30 transition-transform active:scale-95"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>
        <MobileBottomLink item={DESKTOP_NAV_ITEMS[3]} />
        <MobileBottomLink item={DESKTOP_NAV_ITEMS[4]} />
      </nav>

      {quickAddOpen && (
        <Suspense fallback={null}>
          <TransactionForm open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
        </Suspense>
      )}
    </div>
  )
}
