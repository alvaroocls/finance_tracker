import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CalendarDays, Filter, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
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
import { useDeleteTransaction, useTransactions } from '../hooks/useTransactions'
import { usePaycheckPeriods } from '../hooks/usePaycheckPeriods'
import { periodDaysElapsed, periodLabel, todayISO } from '../lib/dates'
import { formatCompact, formatIDR } from '../lib/money'
import type { TransactionType, TransactionWithRelations } from '../lib/types'

const TransactionForm = lazy(() =>
  import('../components/transactions/TransactionForm').then((m) => ({
    default: m.TransactionForm,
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

  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const deleteTransaction = useDeleteTransaction()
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

  const elapsedDays = periodDaysElapsed(period, todayISO())
  const dailyAverage = totals.expense / elapsedDays

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (transaction: TransactionWithRelations) => {
    setEditing(transaction)
    setFormOpen(true)
  }

  const handleDelete = (transaction: TransactionWithRelations) => {
    if (!window.confirm('Delete this transaction?')) return
    deleteTransaction.mutate(transaction.id, {
      onSuccess: () => toast.success('Transaction deleted'),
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
        />
        <StatCard
          label="Expense"
          value={formatIDR(totals.expense)}
          compactValue={formatCompact(totals.expense)}
          tone="expense"
          icon={<ArrowUpRight className="h-4 w-4" />}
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
          />
          <Select
            value={type}
            onChange={(event) => setType(event.target.value as 'all' | TransactionType)}
            className="h-9 w-32"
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
            className="h-9 w-40"
            aria-label="Filter account"
          >
            <option value="all">All accounts</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </Select>
          <Select
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            className="h-9 w-40"
            aria-label="Filter category"
          >
            <option value="all">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
          <div className="relative ml-auto w-full sm:w-56">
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
                  onDelete={handleDelete}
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
    </div>
  )
}
