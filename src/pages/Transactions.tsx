import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Filter,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Search,
  Trash2,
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
import { StatCard } from '../components/ui/StatCard'
import { TransactionItem } from '../components/transactions/TransactionItem'
import { useAccounts } from '../hooks/useAccounts'
import { useCategories } from '../hooks/useCategories'
import {
  useDeleteRecurringTransaction,
  useLogRecurringTransaction,
  useRecurringTransactions,
  useToggleRecurringActive,
} from '../hooks/useRecurring'
import { useDeleteTransaction, useTransactions } from '../hooks/useTransactions'
import { usePaycheckPeriods } from '../hooks/usePaycheckPeriods'
import { dueDateInPeriod, formatDate, periodDaysElapsed, periodLabel, todayISO } from '../lib/dates'
import { formatCompact, formatIDR } from '../lib/money'
import type {
  RecurringTransactionWithRelations,
  TransactionType,
  TransactionWithRelations,
} from '../lib/types'

const TransactionForm = lazy(() =>
  import('../components/transactions/TransactionForm').then((m) => ({
    default: m.TransactionForm,
  })),
)
const RecurringForm = lazy(() =>
  import('../components/recurring/RecurringForm').then((m) => ({
    default: m.RecurringForm,
  })),
)
const ChartDetailModal = lazy(() =>
  import('../components/dashboard/ChartDetailModal').then((m) => ({
    default: m.ChartDetailModal,
  })),
)

export function Transactions() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [selectedPeriod, setSelectedPeriod] = useState('')
  const [type, setType] = useState<'all' | TransactionType>('all')
  const [accountId, setAccountId] = useState('all')
  const [categoryId, setCategoryId] = useState('all')
  const [search, setSearch] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TransactionWithRelations | null>(null)
  const [deletingTx, setDeletingTx] = useState<TransactionWithRelations | null>(null)
  const [summaryDetail, setSummaryDetail] = useState<'income' | 'expense' | null>(null)

  const [recurringOpen, setRecurringOpen] = useState(false)
  const [recurringFormOpen, setRecurringFormOpen] = useState(false)
  const [editingRecurring, setEditingRecurring] =
    useState<RecurringTransactionWithRelations | null>(null)
  const [deletingRecurring, setDeletingRecurring] =
    useState<RecurringTransactionWithRelations | null>(null)

  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const deleteTransaction = useDeleteTransaction()
  const { data: recurringData } = useRecurringTransactions()
  const logRecurring = useLogRecurringTransaction()
  const toggleRecurring = useToggleRecurringActive()
  const deleteRecurring = useDeleteRecurringTransaction()
  const { periods, currentKey, resolve, isReady: periodsReady } = usePaycheckPeriods()

  const periodKeyValue = selectedPeriod || currentKey
  const period = resolve(periodKeyValue)
  const currentPeriodObj = resolve(currentKey)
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
    const query = search.trim().toLowerCase()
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
  }, [rawTransactions, search])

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
  const recurringTableMissing = Boolean(recurringData?.tableMissing)
  const dueCount = recurringItems.filter(
    (item) => item.active && item.last_logged_period !== currentKey,
  ).length

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (transaction: TransactionWithRelations) => {
    setEditing(transaction)
    setFormOpen(true)
  }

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

  const confirmDeleteRecurring = () => {
    if (!deletingRecurring) return
    deleteRecurring.mutate(deletingRecurring.id, {
      onSuccess: () => {
        toast.success('Recurring template deleted')
        setDeletingRecurring(null)
      },
      onError: (error) => toast.error(error.message),
    })
  }

  return (
    <div>
      <PageHeader
        title="Transactions"
        description="Record and review your income, expenses and transfers."
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add transaction
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard
          label="Income"
          value={formatIDR(totals.income)}
          compactValue={formatCompact(totals.income)}
          tone="income"
          icon={<ArrowDownLeft className="h-4 w-4" />}
          onClick={() => setSummaryDetail('income')}
        />
        <StatCard
          label="Expense"
          value={formatIDR(totals.expense)}
          compactValue={formatCompact(totals.expense)}
          tone="expense"
          icon={<ArrowUpRight className="h-4 w-4" />}
          onClick={() => setSummaryDetail('expense')}
        />
        <StatCard
          label="Daily avg spent"
          value={formatIDR(dailyAverage)}
          compactValue={formatCompact(dailyAverage)}
          hint={`${elapsedDays} day${elapsedDays === 1 ? '' : 's'} so far`}
          icon={<CalendarDays className="h-4 w-4" />}
          className="col-span-2 md:col-span-1"
        />
      </div>

      <Card className="mb-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <button
            type="button"
            onClick={() => setRecurringOpen((open) => !open)}
            className="flex cursor-pointer items-center gap-2 text-left"
          >
            <Repeat className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recurring bills & income
            </span>
            {dueCount > 0 && <Badge variant="warning">{dueCount} due</Badge>}
            {dueCount === 0 && recurringItems.length > 0 && (
              <Badge variant="income">{recurringItems.length}</Badge>
            )}
            {recurringOpen ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>
          {!recurringTableMissing && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setEditingRecurring(null)
                setRecurringFormOpen(true)
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Add recurring
            </Button>
          )}
        </div>

        {recurringOpen && (
          <div className="border-t border-slate-100 px-4 py-3 dark:border-white/10">
            {recurringTableMissing ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Run <code>supabase/migrations/0004_improvements.sql</code> in Supabase to enable
                recurring bills & income templates.
              </p>
            ) : recurringItems.length === 0 ? (
              <p className="py-2 text-xs text-slate-400">
                No recurring templates yet. Add monthly bills, subscriptions, or salary for 1-tap logging.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/10">
                {recurringItems.map((item) => {
                  const isLogged = item.last_logged_period === currentKey
                  const dueDate = dueDateInPeriod(currentPeriodObj, item.day_of_month)
                  const amountTone =
                    item.type === 'income'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : item.type === 'transfer'
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-rose-600 dark:text-rose-400'
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={
                              item.active
                                ? 'break-words text-sm font-medium leading-snug text-slate-900 dark:text-slate-100'
                                : 'break-words text-sm font-medium leading-snug text-slate-400 line-through'
                            }
                          >
                            {item.name}
                          </p>
                          <span
                            className={`num shrink-0 whitespace-nowrap text-sm font-semibold sm:hidden ${amountTone}`}
                          >
                            {formatIDR(item.amount)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                          {!item.active ? (
                            <Badge>Paused</Badge>
                          ) : isLogged ? (
                            <Badge variant="income">
                              <CheckCircle2 className="h-3 w-3" /> Logged
                            </Badge>
                          ) : (
                            <Badge variant="warning">Due {formatDate(dueDate)}</Badge>
                          )}
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {item.category?.name ??
                              (item.type === 'transfer'
                                ? `Transfer → ${item.transfer_account?.name ?? 'Account'}`
                                : item.type)}
                            {item.account?.name ? ` · ${item.account.name}` : ''}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 sm:shrink-0 sm:justify-end">
                        <span
                          className={`num mr-1 hidden whitespace-nowrap text-sm font-semibold sm:inline ${amountTone}`}
                        >
                          {formatIDR(item.amount)}
                        </span>
                        <div className="ml-auto flex items-center gap-1 sm:ml-0">
                          {item.active && !isLogged && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={logRecurring.isPending}
                              onClick={() =>
                                logRecurring.mutate(
                                  { item, period: currentPeriodObj, periodKey: currentKey },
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
                            >
                              Log
                            </Button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              toggleRecurring.mutate({ id: item.id, active: !item.active })
                            }
                            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
                            aria-label={item.active ? 'Pause template' : 'Resume template'}
                            title={item.active ? 'Pause' : 'Resume'}
                          >
                            {item.active ? (
                              <Pause className="h-3.5 w-3.5" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRecurring(item)
                              setRecurringFormOpen(true)
                            }}
                            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
                            aria-label="Edit recurring template"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingRecurring(item)}
                            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                            aria-label="Delete recurring template"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </Card>

      <Card className="mb-4 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-500 dark:bg-white/5 dark:text-slate-400 sm:flex">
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
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search notes, category…"
              className="h-9 pl-8"
              aria-label="Search transactions"
            />
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Spinner className="h-6 w-6" />
          </div>
        ) : transactions.length === 0 ? (
          <div className="p-4">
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
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-white/10">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {transactions.length} transaction{transactions.length === 1 ? '' : 's'}
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500">{periodLabel(period)}</p>
            </div>
            <div className="divide-y divide-slate-100 px-4 dark:divide-white/10">
              {transactions.map((transaction) => (
                <TransactionItem
                  key={transaction.id}
                  transaction={transaction}
                  onEdit={openEdit}
                  onDelete={setDeletingTx}
                />
              ))}
            </div>
          </>
        )}
      </Card>

      {formOpen && (
        <Suspense fallback={null}>
          <TransactionForm
            open={formOpen}
            onClose={() => setFormOpen(false)}
            transaction={editing}
          />
        </Suspense>
      )}

      {recurringFormOpen && (
        <Suspense fallback={null}>
          <RecurringForm
            open={recurringFormOpen}
            onClose={() => setRecurringFormOpen(false)}
            item={editingRecurring}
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

      <ConfirmDialog
        open={Boolean(deletingRecurring)}
        onClose={() => setDeletingRecurring(null)}
        onConfirm={confirmDeleteRecurring}
        loading={deleteRecurring.isPending}
        title="Delete recurring template?"
        description={
          deletingRecurring
            ? `Remove "${deletingRecurring.name}". Previously logged transactions will remain.`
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
