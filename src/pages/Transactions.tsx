import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { format } from 'date-fns'
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  CalendarDays,
  ChevronRight,
  Filter,
  List,
  Plus,
  Repeat,
  Search,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/EmptyState'
import { Input } from '../components/ui/Input'
import { PageHeader } from '../components/ui/PageHeader'
import { PeriodPicker } from '../components/ui/PeriodPicker'
import { Select } from '../components/ui/Select'
import { Spinner } from '../components/ui/Spinner'
import { PendingReviewSection } from '../components/transactions/PendingReviewSection'
import { TransactionItem } from '../components/transactions/TransactionItem'
import { cn } from '../lib/cn'
import { groupTransactionsByDate } from '../lib/transactions'
import { useAccounts } from '../hooks/useAccounts'
import { useCategories } from '../hooks/useCategories'
import {
  useMarkPendingStatus,
  usePendingTransactions,
} from '../hooks/usePendingTransactions'
import { useRecurringTransactions } from '../hooks/useRecurring'
import { useDeleteTransaction, useTransactions } from '../hooks/useTransactions'
import { usePaycheckPeriods } from '../hooks/usePaycheckPeriods'
import { formatDate, periodDaysElapsed, periodLabel, todayISO } from '../lib/dates'
import { formatCompact, formatIDR } from '../lib/money'
import type { PendingTransaction, TransactionType, TransactionWithRelations } from '../lib/types'

const TransactionForm = lazy(() =>
  import('../components/transactions/TransactionForm').then((m) => ({
    default: m.TransactionForm,
  })),
)
const ChartDetailModal = lazy(() =>
  import('../components/dashboard/ChartDetailModal').then((m) => ({
    default: m.ChartDetailModal,
  })),
)
const SpendingCalendar = lazy(() =>
  import('../components/transactions/SpendingCalendar').then((m) => ({
    default: m.SpendingCalendar,
  })),
)

export function Transactions() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [selectedPeriod, setSelectedPeriod] = useState('')
  const [type, setType] = useState<'all' | TransactionType>('all')
  const [accountId, setAccountId] = useState('all')
  const [categoryId, setCategoryId] = useState('all')
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TransactionWithRelations | null>(null)
  const [reviewingPending, setReviewingPending] = useState<PendingTransaction | null>(null)
  const [dismissingPendingId, setDismissingPendingId] = useState<string | null>(null)
  const [deletingTx, setDeletingTx] = useState<TransactionWithRelations | null>(null)
  const [summaryDetail, setSummaryDetail] = useState<'income' | 'expense' | null>(null)

  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const deleteTransaction = useDeleteTransaction()
  const { data: pendingData } = usePendingTransactions()
  const markPendingStatus = useMarkPendingStatus()
  const { data: recurringData } = useRecurringTransactions()
  const { periods, currentKey, resolve, isReady: periodsReady } = usePaycheckPeriods()

  const periodKeyValue = selectedPeriod || currentKey
  const period = resolve(periodKeyValue)
  const { start, end } = period
  const { data: rawTransactions = [], isLoading: transactionsLoading } = useTransactions(
    {
      from: start,
      to: end,
      type: type === 'all' ? undefined : type,
      accountId: accountId === 'all' ? undefined : accountId,
      categoryId: categoryId === 'all' ? undefined : categoryId,
    },
    { enabled: periodsReady, keepPrevious: true },
  )

  const transactions = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase()
    if (!query) return rawTransactions
    return rawTransactions.filter((row) => {
      const haystack = [
        row.note ?? '',
        row.category?.name ?? '',
        row.account?.name ?? '',
        row.transfer_account?.name ?? '',
        String(row.amount),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(query)
    })
  }, [rawTransactions, deferredSearch])

  const groupedTransactions = useMemo(
    () => groupTransactionsByDate(transactions),
    [transactions],
  )

  const isLoading = !periodsReady || transactionsLoading

  useEffect(() => {
    if (searchParams.get('new') !== '1') return
    setEditing(null)
    setFormOpen(true)
    const next = new URLSearchParams(searchParams)
    next.delete('new')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  const totals = useMemo(() => {
    let income = 0
    let expense = 0
    for (const transaction of transactions) {
      if (transaction.type === 'income') income += Number(transaction.amount)
      if (transaction.type === 'expense') expense += Number(transaction.amount)
    }
    return { income, expense }
  }, [transactions])

  const summaryTransactions = useMemo(
    () =>
      summaryDetail
        ? transactions.filter((transaction) => transaction.type === summaryDetail)
        : [],
    [summaryDetail, transactions],
  )

  const elapsedDays = periodDaysElapsed(period, todayISO())
  const dailyAverage = totals.expense / elapsedDays

  const recurringItems = recurringData?.items ?? []
  const dueCount = recurringItems.filter(
    (item) => item.active && item.last_logged_period !== currentKey,
  ).length

  const pendingItems = pendingData?.items ?? []

  const openCreate = () => {
    setEditing(null)
    setReviewingPending(null)
    setFormOpen(true)
  }

  const openEdit = useCallback((transaction: TransactionWithRelations) => {
    setReviewingPending(null)
    setEditing(transaction)
    setFormOpen(true)
  }, [])

  const openPendingReview = useCallback((item: PendingTransaction) => {
    setEditing(null)
    setReviewingPending(item)
    setFormOpen(true)
  }, [])

  const handleDismissPending = useCallback(
    (item: PendingTransaction) => {
      setDismissingPendingId(item.id)
      markPendingStatus.mutate(
        { id: item.id, status: 'dismissed' },
        {
          onSuccess: () => toast.success('Pending item dismissed'),
          onError: (error) => toast.error(error.message),
          onSettled: () => setDismissingPendingId(null),
        },
      )
    },
    [markPendingStatus],
  )

  const confirmDeleteTx = () => {
    if (!deletingTx) return
    deleteTransaction.mutate(deletingTx.id, {
      onSuccess: (result) => {
        if (result?.queued) {
          toast.info('Saved offline — will sync when online')
        } else {
          toast.success('Transaction deleted')
        }
        setDeletingTx(null)
      },
      onError: (error) => toast.error(error.message),
    })
  }

  return (
    <div>
      <PageHeader
        title="Transactions"
        description={periodLabel(period)}
        action={
          <div className="flex items-center gap-2">
            <div className="glass-pill flex items-center gap-0.5 rounded-full p-1">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                aria-pressed={viewMode === 'list'}
                title="List view"
                className={cn(
                  'flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors',
                  viewMode === 'list'
                    ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white',
                )}
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                aria-label="Calendar view"
                aria-pressed={viewMode === 'calendar'}
                title="Calendar view"
                className={cn(
                  'flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors',
                  viewMode === 'calendar'
                    ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white',
                )}
              >
                <CalendarDays className="h-4 w-4" />
              </button>
            </div>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add transaction
            </Button>
          </div>
        }
      />

      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <Card className="overflow-hidden p-0 md:col-span-2">
          <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-white/[0.08]">
            <button
              type="button"
              onClick={() => setSummaryDetail('expense')}
              className="cursor-pointer p-4 text-center transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.03] sm:p-5"
            >
              <p className="inline-flex items-center justify-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                <ArrowUp className="h-3 w-3" /> Total expenses
              </p>
              <p
                title={formatIDR(totals.expense)}
                className="num mt-1.5 truncate font-display text-lg font-bold tracking-tight text-slate-950 dark:text-white sm:text-xl"
              >
                <span className="sm:hidden">{formatCompact(totals.expense)}</span>
                <span className="hidden sm:inline">{formatIDR(totals.expense)}</span>
              </p>
            </button>
            <button
              type="button"
              onClick={() => setSummaryDetail('income')}
              className="cursor-pointer p-4 text-center transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.03] sm:p-5"
            >
              <p className="inline-flex items-center justify-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                <ArrowDown className="h-3 w-3" /> Total income
              </p>
              <p
                title={formatIDR(totals.income)}
                className="num mt-1.5 truncate font-display text-lg font-bold tracking-tight text-blue-600 dark:text-blue-400 sm:text-xl"
              >
                <span className="sm:hidden">+{formatCompact(totals.income)}</span>
                <span className="hidden sm:inline">+{formatIDR(totals.income)}</span>
              </p>
            </button>
          </div>
        </Card>

        <Card className="flex items-center justify-between gap-3 p-4 sm:p-5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Daily average</p>
            <p
              title={formatIDR(dailyAverage)}
              className="num mt-1 truncate font-display text-lg font-bold tracking-tight text-slate-950 dark:text-white sm:text-xl"
            >
              {formatCompact(dailyAverage)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
              over {elapsedDays} {elapsedDays === 1 ? 'day' : 'days'}
            </p>
          </div>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300">
            <CalendarDays className="h-4 w-4" />
          </div>
        </Card>
      </div>

      <PendingReviewSection
        items={pendingItems}
        onReview={openPendingReview}
        onDismiss={handleDismissPending}
        dismissingId={dismissingPendingId}
      />

      <button
        type="button"
        onClick={() => navigate('/bills')}
        className="mb-4 flex w-full cursor-pointer items-center justify-between gap-3 rounded-[20px] border border-slate-900/[0.04] bg-white px-4 py-3 text-left shadow-soft transition-colors hover:bg-slate-50/90 dark:border-white/[0.07] dark:bg-[#141720] dark:hover:bg-white/[0.04]"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200">
            <Repeat className="h-4 w-4" />
          </span>
          <span className="truncate text-sm font-semibold text-slate-950 dark:text-slate-100">
            Recurring bills
          </span>
          {dueCount > 0 ? (
            <Badge variant="warning">{dueCount} due</Badge>
          ) : recurringItems.length > 0 ? (
            <Badge variant="income">{recurringItems.length}</Badge>
          ) : null}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
          Manage bills <ChevronRight className="h-4 w-4" />
        </span>
      </button>

      <Card className="mb-5 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-500 dark:bg-white/5 dark:text-slate-400 sm:flex">
            <Filter className="h-3.5 w-3.5" /> Filters
          </span>
          <PeriodPicker
            periods={periods}
            value={periodKeyValue}
            onChange={setSelectedPeriod}
            ariaLabel="Filter pay period"
            className="w-full sm:w-auto"
          />
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <Select
              value={type}
              onChange={(event) => setType(event.target.value as 'all' | TransactionType)}
              className="h-9 w-full sm:w-32"
              aria-label="Filter type"
            >
              <option value="all">All types</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
              <option value="transfer">Transfer</option>
            </Select>
            <Select
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
              className="h-9 w-full sm:w-40"
              aria-label="Filter account"
            >
              <option value="all">All accounts</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                  {account.archived ? ' (Archived)' : ''}
                </option>
              ))}
            </Select>
            <Select
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              className="col-span-2 h-9 w-full sm:col-span-1 sm:w-40"
              aria-label="Filter category"
            >
              <option value="all">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="relative w-full sm:ml-auto sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search notes, category…"
              className="h-9 pl-9"
              aria-label="Search transactions"
            />
          </div>
        </div>
      </Card>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner className="h-6 w-6" />
        </div>
      ) : viewMode === 'calendar' ? (
        <Suspense
          fallback={
            <div className="flex justify-center py-12">
              <Spinner className="h-6 w-6" />
            </div>
          }
        >
          <SpendingCalendar
            period={period}
            transactions={transactions}
            onEdit={openEdit}
            onDelete={setDeletingTx}
          />
        </Suspense>
      ) : groupedTransactions.length === 0 ? (
        <Card className="p-4">
          <EmptyState
            icon={<ArrowLeftRight className="h-6 w-6" />}
            title="No transactions found"
            description="Try a different filter, or add your first transaction."
            action={
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Add transaction
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>
              {transactions.length} transaction{transactions.length === 1 ? '' : 's'}
            </span>
            <span>{periodLabel(period)}</span>
          </div>

          {groupedTransactions.map((group) => (
            <div key={group.date} className="cv-auto">
              <div className="mb-1.5 flex items-center justify-between px-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>{format(new Date(`${group.date}T00:00:00`), 'EEE, d MMM')}</span>
                <span className="num">
                  {group.net > 0 ? '+' : group.net < 0 ? '-' : ''}
                  {formatIDR(Math.abs(group.net))}
                </span>
              </div>
              <Card className="divide-y divide-slate-100 overflow-hidden rounded-[22px] px-4 dark:divide-white/[0.08]">
                {group.items.map((transaction) => (
                  <TransactionItem
                    key={transaction.id}
                    transaction={transaction}
                    hideDate
                    onEdit={openEdit}
                    onDelete={setDeletingTx}
                  />
                ))}
              </Card>
            </div>
          ))}
        </div>
      )}

      {formOpen && (
        <Suspense fallback={null}>
          <TransactionForm
            open={formOpen}
            onClose={() => {
              setFormOpen(false)
              setReviewingPending(null)
            }}
            transaction={editing}
            pendingTransaction={reviewingPending}
            onPendingApproved={(id) => {
              markPendingStatus.mutate(
                { id, status: 'approved' },
                { onError: (error) => toast.error(error.message) },
              )
            }}
          />
        </Suspense>
      )}

      <ConfirmDialog
        open={Boolean(deletingTx)}
        onClose={() => setDeletingTx(null)}
        onConfirm={confirmDeleteTx}
        loading={deleteTransaction.isPending}
        title="Delete transaction?"
        description={
          deletingTx
            ? `${deletingTx.category?.name ?? deletingTx.type} (${formatIDR(deletingTx.amount)}) on ${formatDate(deletingTx.date)}.`
            : undefined
        }
      />

      {summaryDetail && (
        <Suspense fallback={null}>
          <ChartDetailModal
            open={Boolean(summaryDetail)}
            onClose={() => setSummaryDetail(null)}
            selection={{ kind: summaryDetail }}
            transactions={summaryTransactions}
            period={period}
            money={formatIDR}
          />
        </Suspense>
      )}
    </div>
  )
}
