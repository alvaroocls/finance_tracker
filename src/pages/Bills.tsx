import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { differenceInCalendarDays } from 'date-fns'
import {
  ArrowUpDown,
  CalendarClock,
  Check,
  Eye,
  EyeOff,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { PeriodPicker } from '../components/ui/PeriodPicker'
import { Spinner } from '../components/ui/Spinner'
import { usePaycheckPeriods } from '../hooks/usePaycheckPeriods'
import {
  useDeleteRecurringTransaction,
  useLogRecurringTransaction,
  useRecurringTransactions,
  useToggleRecurringActive,
} from '../hooks/useRecurring'
import { getCategoryIcon } from '../lib/categoryIcons'
import { cn } from '../lib/cn'
import { dueDateInPeriod, todayISO } from '../lib/dates'
import { formatIDR } from '../lib/money'
import type { RecurringTransactionWithRelations } from '../lib/types'

const RecurringForm = lazy(() =>
  import('../components/recurring/RecurringForm').then((m) => ({
    default: m.RecurringForm,
  })),
)

const BALANCE_VISIBILITY_KEY = 'fin-dashboard-show-balances'
const HIDDEN_AMOUNT = '••••••'

const VIVID_BILL_PALETTE = [
  '#e11d48',
  '#0d9488',
  '#dc2626',
  '#16a34a',
  '#ef4444',
  '#22c55e',
  '#2563eb',
  '#312e81',
  '#ec4899',
  '#7c3aed',
]

function dueBadgeText(
  active: boolean,
  isLogged: boolean,
  dueDate: string,
  today: string,
): { label: string; isDone?: boolean } {
  if (!active) return { label: 'Paused' }
  if (isLogged) return { label: 'Paid ✓', isDone: true }
  const diffDays = differenceInCalendarDays(
    new Date(`${dueDate}T00:00:00`),
    new Date(`${today}T00:00:00`),
  )
  if (diffDays < 0) return { label: 'Overdue' }
  if (diffDays === 0) return { label: 'Today' }
  if (diffDays === 1) return { label: 'Tomorrow' }
  return { label: `${diffDays} days left` }
}

export function Bills() {
  const today = todayISO()
  const [showBalances, setShowBalances] = useState(
    () => localStorage.getItem(BALANCE_VISIBILITY_KEY) !== 'false',
  )
  const [selectedPeriod, setSelectedPeriod] = useState('')
  const [sortBy, setSortBy] = useState<'due' | 'amount'>('due')
  const [filterMode, setFilterMode] = useState<'bills' | 'all' | 'income'>('bills')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<RecurringTransactionWithRelations | null>(null)
  const [deleting, setDeleting] = useState<RecurringTransactionWithRelations | null>(null)

  useEffect(() => {
    localStorage.setItem(BALANCE_VISIBILITY_KEY, String(showBalances))
  }, [showBalances])

  const money = (value: number) => (showBalances ? formatIDR(value) : HIDDEN_AMOUNT)

  const { periods, currentKey, resolve, isReady: periodsReady } = usePaycheckPeriods()
  const periodKeyValue = selectedPeriod || currentKey
  const period = resolve(periodKeyValue)

  const { data: recurringData, isLoading } = useRecurringTransactions()
  const logRecurring = useLogRecurringTransaction()
  const toggleRecurring = useToggleRecurringActive()
  const deleteRecurring = useDeleteRecurringTransaction()

  const recurringItems = useMemo(() => recurringData?.items ?? [], [recurringData?.items])
  const tableMissing = Boolean(recurringData?.tableMissing)

  const hasNonExpense = useMemo(
    () => recurringItems.some((item) => item.type !== 'expense'),
    [recurringItems],
  )

  const summary = useMemo(() => {
    const activeBills = recurringItems.filter((item) => item.active && item.type === 'expense')
    const totalBillsAmount = activeBills.reduce((sum, item) => sum + Number(item.amount), 0)
    const paidBills = activeBills.filter((item) => item.last_logged_period === periodKeyValue)
    const paidAmount = paidBills.reduce((sum, item) => sum + Number(item.amount), 0)
    const leftToPay = Math.max(0, totalBillsAmount - paidAmount)
    const paidPercent =
      totalBillsAmount > 0 ? Math.round((paidAmount / totalBillsAmount) * 100) : 0
    return {
      activeCount: activeBills.length,
      unpaidCount: activeBills.length - paidBills.length,
      totalBillsAmount,
      paidAmount,
      leftToPay,
      paidPercent,
    }
  }, [recurringItems, periodKeyValue])

  const visibleItems = useMemo(() => {
    const filtered = recurringItems.filter((item) => {
      if (!hasNonExpense || filterMode === 'all') return true
      if (filterMode === 'bills') return item.type === 'expense'
      return item.type !== 'expense'
    })

    return [...filtered].sort((a, b) => {
      if (sortBy === 'amount') {
        return Number(b.amount) - Number(a.amount)
      }
      const dueA = dueDateInPeriod(period, a.day_of_month)
      const dueB = dueDateInPeriod(period, b.day_of_month)
      return dueA.localeCompare(dueB) || a.name.localeCompare(b.name)
    })
  }, [recurringItems, hasNonExpense, filterMode, sortBy, period])

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (item: RecurringTransactionWithRelations) => {
    setEditing(item)
    setFormOpen(true)
  }

  const confirmDelete = () => {
    if (!deleting) return
    deleteRecurring.mutate(deleting.id, {
      onSuccess: () => {
        toast.success('Recurring template deleted')
        setDeleting(null)
      },
      onError: (error) => toast.error(error.message),
    })
  }

  return (
    <div>
      <PageHeader
        title="Bills"
        action={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <PeriodPicker
              periods={periods}
              value={periodKeyValue}
              onChange={setSelectedPeriod}
              ariaLabel="Bills period"
              className="min-w-0 flex-1 sm:flex-none"
            />
            <button
              type="button"
              onClick={() => setSortBy((current) => (current === 'due' ? 'amount' : 'due'))}
              className="glass-pill flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-700 transition-colors hover:text-slate-950 dark:text-slate-200 dark:hover:text-white"
              aria-label={sortBy === 'due' ? 'Sort by amount' : 'Sort by due date'}
              title={sortBy === 'due' ? 'Sorting by due date' : 'Sorting by amount'}
            >
              <ArrowUpDown className="h-4 w-4" />
            </button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add
            </Button>
          </div>
        }
      />

      <div className="mx-auto max-w-2xl space-y-4">
        <Card className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                Left to pay
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2.5">
                <p className="num font-display text-[30px] font-extrabold leading-tight tracking-tight text-slate-950 dark:text-white sm:text-[34px]">
                  {money(summary.leftToPay)}
                </p>
                <span className="rounded-full bg-emerald-500/14 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                  {summary.paidPercent}% paid
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowBalances((current) => !current)}
              className="mt-1 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800 dark:bg-white/10 dark:text-slate-400 dark:hover:bg-white/15 dark:hover:text-white"
              aria-label={showBalances ? 'Hide balances' : 'Show balances'}
            >
              {showBalances ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <div className="mt-4 space-y-2 border-t border-slate-100 pt-3.5 text-[13px] dark:border-white/[0.08]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Total</span>
              <span className="num font-semibold text-slate-950 dark:text-slate-100">
                {money(summary.totalBillsAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Paid</span>
              <span className="num font-semibold text-slate-950 dark:text-slate-100">
                {money(summary.paidAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Remaining</span>
              {summary.activeCount > 0 && summary.unpaidCount === 0 ? (
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  All paid
                </span>
              ) : (
                <span className="num font-semibold text-slate-950 dark:text-slate-100">
                  {summary.unpaidCount} of {summary.activeCount} bills
                </span>
              )}
            </div>
          </div>
        </Card>

        {hasNonExpense && (
          <div className="flex justify-center">
            <div className="glass-pill inline-flex rounded-full p-1">
              {(
                [
                  { id: 'bills', label: 'Bills' },
                  { id: 'all', label: 'All' },
                  { id: 'income', label: 'Income & Transfers' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={cn(
                    'cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold transition-colors',
                    filterMode === tab.id
                      ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {isLoading || !periodsReady ? (
          <div className="flex justify-center py-12">
            <Spinner className="h-6 w-6" />
          </div>
        ) : tableMissing ? (
          <Card className="p-5">
            <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">
              Recurring bills table not found
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Run <code>supabase/migrations/0004_improvements.sql</code> in Supabase to enable
              recurring bills &amp; income templates.
            </p>
          </Card>
        ) : visibleItems.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="h-6 w-6" />}
            title="No recurring bills yet"
            description="Add monthly bills, subscriptions, or salary templates to track what's left to pay."
            action={
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Add bill
              </Button>
            }
          />
        ) : (
          <div className="pt-1">
            {visibleItems.map((item, index) => {
              const isLogged = item.last_logged_period === periodKeyValue
              const dueDate = dueDateInPeriod(period, item.day_of_month)
              const badge = dueBadgeText(item.active, isLogged, dueDate, today)
              const fallbackColor = VIVID_BILL_PALETTE[index % VIVID_BILL_PALETTE.length]
              const baseColor = item.active
                ? item.category?.color || fallbackColor
                : '#475569'
              const Icon = getCategoryIcon(
                item.category?.name ?? item.name,
                item.type === 'income' ? 'income' : 'expense',
              )
              const isExpanded = expandedId === item.id
              const isLast = index === visibleItems.length - 1
              const subtitle = [
                item.category?.name ??
                  (item.type === 'transfer'
                    ? `Transfer → ${item.transfer_account?.name ?? 'Account'}`
                    : item.type),
                item.account?.name,
              ]
                .filter(Boolean)
                .join(' · ')

              return (
                <div
                  key={item.id}
                  onClick={() => setExpandedId((prev) => (prev === item.id ? null : item.id))}
                  style={{
                    background: `linear-gradient(135deg, ${baseColor} 0%, color-mix(in srgb, ${baseColor} 74%, #060913) 100%)`,
                    zIndex: index + 1,
                  }}
                  className={cn(
                    'relative cursor-pointer rounded-[24px] px-4 py-4 pb-6 text-white shadow-[0_-4px_16px_rgba(0,0,0,0.14)] ring-1 ring-inset ring-white/18 transition-all duration-200',
                    index > 0 && '-mt-3',
                    isExpanded && !isLast && 'mb-3',
                    !item.active && 'opacity-80',
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-white shadow-sm">
                        <Icon className="h-5 w-5" style={{ color: baseColor }} />
                      </div>
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate text-[15px] font-bold leading-snug text-white">
                          <span className="truncate">{item.name}</span>
                          {item.active && (
                            <Zap className="h-3.5 w-3.5 shrink-0 fill-white/90 text-white/90" />
                          )}
                        </p>
                        <p className="truncate text-xs font-medium text-white/80">{subtitle}</p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="num whitespace-nowrap text-[15px] font-bold leading-snug text-white">
                        {money(Number(item.amount))}
                      </p>
                      <span
                        className={cn(
                          'mt-1 inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-xs',
                          badge.isDone
                            ? 'bg-emerald-950/50 text-emerald-200'
                            : 'bg-black/35 text-white',
                        )}
                      >
                        {badge.label}
                      </span>
                    </div>
                  </div>

                  {isExpanded && (
                    <div
                      className="mt-4 flex flex-wrap items-center justify-end gap-1.5 border-t border-white/15 pt-3"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {item.active && !isLogged && (
                        <button
                          type="button"
                          disabled={logRecurring.isPending}
                          onClick={() =>
                            logRecurring.mutate(
                              { item, period, periodKey: periodKeyValue },
                              {
                                onSuccess: (result) => {
                                  if (result?.queued) {
                                    toast.info('Saved offline — will sync when online')
                                  } else {
                                    toast.success(`Logged "${item.name}"`)
                                  }
                                },
                                onError: (error) => toast.error(error.message),
                              },
                            )
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-xs transition-transform active:scale-95 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" /> Log now
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          toggleRecurring.mutate({ id: item.id, active: !item.active })
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/20 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/30"
                      >
                        {item.active ? (
                          <>
                            <Pause className="h-3.5 w-3.5" /> Pause
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" /> Resume
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/20 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/30"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(item)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-black/30 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-rose-600/80"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {formOpen && (
        <Suspense fallback={null}>
          <RecurringForm open={formOpen} onClose={() => setFormOpen(false)} item={editing} />
        </Suspense>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={deleteRecurring.isPending}
        title="Delete recurring template?"
        description={
          deleting
            ? `Remove "${deleting.name}". Previously logged transactions will remain.`
            : undefined
        }
      />
    </div>
  )
}
