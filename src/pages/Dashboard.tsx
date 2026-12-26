import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format, subMonths } from 'date-fns'
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  Eye,
  EyeOff,
  Plus,
  Repeat,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { PeriodPicker } from '../components/ui/PeriodPicker'
import { Progress } from '../components/ui/Progress'
import { Spinner } from '../components/ui/Spinner'
import { PendingReviewSection } from '../components/transactions/PendingReviewSection'
import { TransactionItem } from '../components/transactions/TransactionItem'
import { groupTransactionsByDate } from '../lib/transactions'
import { DashboardFilterBar } from '../components/dashboard/DashboardFilterBar'
import type { ChartDetailSelection } from '../components/dashboard/ChartDetailModal'
import type { DailyCategorySlice } from '../components/dashboard/DashboardCharts'
import { useAccounts, useAccountBalances } from '../hooks/useAccounts'
import { useBudgets } from '../hooks/useBudgets'
import { useCategories } from '../hooks/useCategories'
import { calculateMoneyLeftToSave } from '../hooks/useMoneyLeftToSave'
import { usePaycheckPeriods } from '../hooks/usePaycheckPeriods'
import {
  useMarkPendingStatus,
  usePendingTransactions,
} from '../hooks/usePendingTransactions'
import { useLogRecurringTransaction, useRecurringTransactions } from '../hooks/useRecurring'
import { useSavingsContributions } from '../hooks/useSavings'
import { useTransactions } from '../hooks/useTransactions'
import { useTheme } from '../context/ThemeContext'
import { getCategoryIcon } from '../lib/categoryIcons'
import { cn } from '../lib/cn'
import {
  datesBetween,
  dueDateInPeriod,
  formatDate,
  isoDate,
  periodCutoff,
  periodDaysElapsed,
  periodKey,
  periodLabel,
  todayISO,
} from '../lib/dates'
import {
  countActiveDashboardFilters,
  EMPTY_DASHBOARD_FILTERS,
  getDashboardFilterSummary,
  getDefaultBillCategoryIds,
  getMatchingAccountIds,
  hasActiveDashboardFilters,
  matchesDashboardBudget,
  matchesDashboardRecurring,
  matchesDashboardTransaction,
  type DashboardFilters,
} from '../lib/dashboardFilters'
import { formatCompact, formatIDR } from '../lib/money'
import type { PendingTransaction, TransactionWithRelations } from '../lib/types'

const TransactionForm = lazy(() =>
  import('../components/transactions/TransactionForm').then((m) => ({
    default: m.TransactionForm,
  })),
)

const SpendingDonutCard = lazy(() =>
  import('../components/dashboard/DashboardCharts').then((m) => ({
    default: m.SpendingDonutCard,
  })),
)
const DailySpendingCard = lazy(() =>
  import('../components/dashboard/DashboardCharts').then((m) => ({
    default: m.DailySpendingCard,
  })),
)
const MoneyLeftDetailModal = lazy(() =>
  import('../components/savings/MoneyLeftDetailModal').then((m) => ({
    default: m.MoneyLeftDetailModal,
  })),
)
const ChartDetailModal = lazy(() =>
  import('../components/dashboard/ChartDetailModal').then((m) => ({
    default: m.ChartDetailModal,
  })),
)

const HIDDEN_AMOUNT = '••••••'
const BALANCE_VISIBILITY_KEY = 'fin-dashboard-show-balances'

function DonutSkeleton() {
  return (
    <Card className="flex min-h-[300px] items-center justify-center p-5">
      <Spinner className="h-6 w-6" />
    </Card>
  )
}

function DailyChartSkeleton() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Daily spending</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex h-60 items-center justify-center">
          <Spinner className="h-6 w-6" />
        </div>
      </CardContent>
    </Card>
  )
}

export function Dashboard() {
  const navigate = useNavigate()
  const { theme } = useTheme()
  const today = todayISO()

  const [showBalances, setShowBalances] = useState(
    () => localStorage.getItem(BALANCE_VISIBILITY_KEY) !== 'false',
  )
  const [selectedPeriod, setSelectedPeriod] = useState('')
  const [filters, setFilters] = useState<DashboardFilters>(EMPTY_DASHBOARD_FILTERS)
  const [filterOpen, setFilterOpen] = useState(false)
  const deferredQuery = useDeferredValue(filters.search).trim().toLowerCase()
  const [moneyLeftDetailOpen, setMoneyLeftDetailOpen] = useState(false)
  const [chartDetail, setChartDetail] = useState<ChartDetailSelection | null>(null)
  const [reviewingPending, setReviewingPending] = useState<PendingTransaction | null>(null)
  const [dismissingPendingId, setDismissingPendingId] = useState<string | null>(null)

  useEffect(() => {
    localStorage.setItem(BALANCE_VISIBILITY_KEY, String(showBalances))
  }, [showBalances])

  const money = useCallback(
    (value: number | string) => (showBalances ? formatIDR(Number(value)) : HIDDEN_AMOUNT),
    [showBalances],
  )
  const compactMoney = useCallback(
    (value: number | string) => (showBalances ? formatCompact(Number(value)) : HIDDEN_AMOUNT),
    [showBalances],
  )

  const isDark = theme === 'dark'

  const { data: accounts = [] } = useAccounts()
  const { data: balances = [] } = useAccountBalances()
  const { data: budgets = [] } = useBudgets()
  const { data: categories = [] } = useCategories()
  const { data: contributions = [] } = useSavingsContributions()
  const { data: pendingData } = usePendingTransactions()
  const markPendingStatus = useMarkPendingStatus()
  const { data: recurringData } = useRecurringTransactions()
  const logRecurring = useLogRecurringTransaction()
  const { periods, currentKey, resolve, isLoading: periodsLoading, isReady: periodsReady } =
    usePaycheckPeriods()

  const periodKeyValue = selectedPeriod || currentKey
  const period = resolve(periodKeyValue)
  const cutoff = periodCutoff(period, today)
  const elapsedDays = periodDaysElapsed(period, today)

  const twoMonthsAgo = useMemo(() => isoDate(subMonths(new Date(), 2)), [])
  const initialFrom = twoMonthsAgo
  const initialTo = today > period.end ? today : period.end

  const { data: initialTransactions = [], isLoading: isInitialLoading } = useTransactions({
    from: initialFrom,
    to: initialTo,
  })

  const needsOlderPeriod = periodsReady && period.start < initialFrom
  const olderTo = cutoff >= period.start ? cutoff : period.start
  const { data: olderPeriodTransactions = [], isLoading: isOlderLoading } = useTransactions(
    { from: period.start, to: olderTo },
    { enabled: needsOlderPeriod },
  )

  const { data: recentFallback = [] } = useTransactions(
    { limit: 8 },
    { enabled: !isInitialLoading && initialTransactions.length < 8 },
  )

  const defaultBillIds = useMemo(() => getDefaultBillCategoryIds(categories), [categories])
  const matchingAccountIds = useMemo(
    () => getMatchingAccountIds(accounts, filters),
    [accounts, filters],
  )
  const categoryIdSet = useMemo(() => new Set(filters.categoryIds), [filters.categoryIds])
  const hasActiveFilters = useMemo(() => hasActiveDashboardFilters(filters), [filters])
  const activeFilterCount = useMemo(() => countActiveDashboardFilters(filters), [filters])
  const filterSummary = useMemo(
    () => getDashboardFilterSummary(filters, accounts, categories),
    [filters, accounts, categories],
  )
  const matchesTx = useCallback(
    (tx: TransactionWithRelations) =>
      matchesDashboardTransaction(tx, filters, deferredQuery, matchingAccountIds, categoryIdSet),
    [filters, deferredQuery, matchingAccountIds, categoryIdSet],
  )
  const resetFilters = useCallback(() => setFilters(EMPTY_DASHBOARD_FILTERS), [])

  const totalActiveAccountsCount = useMemo(
    () => accounts.filter((account) => !account.archived).length,
    [accounts],
  )
  const activeAccountsCount = useMemo(
    () =>
      matchingAccountIds
        ? accounts.filter((account) => !account.archived && matchingAccountIds.has(account.id))
            .length
        : totalActiveAccountsCount,
    [accounts, matchingAccountIds, totalActiveAccountsCount],
  )
  const netWorth = useMemo(
    () =>
      balances.reduce((sum, row) => {
        if (matchingAccountIds && !matchingAccountIds.has(row.account_id)) return sum
        return sum + Number(row.balance)
      }, 0),
    [balances, matchingAccountIds],
  )

  const currentPeriod = useMemo(
    () =>
      needsOlderPeriod
        ? olderPeriodTransactions
        : initialTransactions.filter(
            (transaction) => transaction.date >= period.start && transaction.date <= cutoff,
          ),
    [needsOlderPeriod, olderPeriodTransactions, initialTransactions, period.start, cutoff],
  )

  const filteredCurrentPeriod = useMemo(
    () => (hasActiveFilters ? currentPeriod.filter(matchesTx) : currentPeriod),
    [currentPeriod, hasActiveFilters, matchesTx],
  )

  const recurringItems = useMemo(
    () => (periodsReady ? (recurringData?.items ?? []) : []),
    [periodsReady, recurringData?.items],
  )

  const filteredRecurringItems = useMemo(
    () =>
      hasActiveFilters
        ? recurringItems.filter((item) =>
            matchesDashboardRecurring(
              item,
              filters,
              deferredQuery,
              matchingAccountIds,
              categoryIdSet,
            ),
          )
        : recurringItems,
    [recurringItems, hasActiveFilters, filters, deferredQuery, matchingAccountIds, categoryIdSet],
  )

  const categoryMap = useMemo(
    () => new Map(categories.map((item) => [item.id, item])),
    [categories],
  )

  const filteredBudgets = useMemo(
    () =>
      hasActiveFilters
        ? budgets.filter((budget) =>
            matchesDashboardBudget(
              budget,
              categoryMap.get(budget.category_id ?? '')?.name ?? '',
              filters,
              deferredQuery,
              categoryIdSet,
            ),
          )
        : budgets,
    [budgets, hasActiveFilters, categoryMap, filters, deferredQuery, categoryIdSet],
  )

  const hasAnyPeriodBudgets = useMemo(
    () => budgets.some((budget) => budget.period === periodKeyValue && Boolean(budget.category_id)),
    [budgets, periodKeyValue],
  )

  const moneyLeft = useMemo(
    () =>
      calculateMoneyLeftToSave(
        filteredCurrentPeriod,
        filteredBudgets,
        contributions,
        periodKeyValue,
        period,
        cutoff,
        filteredRecurringItems,
      ),
    [
      filteredCurrentPeriod,
      filteredBudgets,
      contributions,
      periodKeyValue,
      period,
      cutoff,
      filteredRecurringItems,
    ],
  )

  const { income, expense, todayExpense, todayCount } = useMemo(() => {
    let incomeTotal = 0
    let expenseTotal = 0
    let dayExpense = 0
    let dayCount = 0
    for (const transaction of filteredCurrentPeriod) {
      if (transaction.type === 'income') incomeTotal += Number(transaction.amount)
      if (transaction.type === 'expense') {
        const amt = Number(transaction.amount)
        expenseTotal += amt
        if (transaction.date === today) {
          dayExpense += amt
          dayCount += 1
        }
      }
    }
    return {
      income: incomeTotal,
      expense: expenseTotal,
      todayExpense: dayExpense,
      todayCount: dayCount,
    }
  }, [filteredCurrentPeriod, today])

  const prevExpensePercent = useMemo(() => {
    const idx = periods.findIndex((item) => periodKey(item) === periodKeyValue)
    if (idx <= 0) return null
    const prev = periods[idx - 1]
    if (!prev || prev.start < initialFrom) return null
    const prevExpense = initialTransactions
      .filter(
        (tx) =>
          tx.type === 'expense' &&
          tx.date >= prev.start &&
          tx.date <= prev.end &&
          (!hasActiveFilters || matchesTx(tx)),
      )
      .reduce((sum, tx) => sum + Number(tx.amount), 0)
    if (prevExpense <= 0) return null
    return ((expense - prevExpense) / prevExpense) * 100
  }, [periods, periodKeyValue, initialFrom, initialTransactions, expense, hasActiveFilters, matchesTx])

  const spendingSlices = useMemo(() => {
    const map = new Map<string, DailyCategorySlice>()
    for (const transaction of filteredCurrentPeriod) {
      if (transaction.type !== 'expense') continue
      const key = transaction.category?.id ?? 'uncategorized'
      const entry =
        map.get(key) ??
        {
          id: key,
          name: transaction.category?.name ?? 'Uncategorized',
          color: transaction.category?.color ?? '#94a3b8',
          amount: 0,
        }
      entry.amount += Number(transaction.amount)
      map.set(key, entry)
    }
    return [...map.values()].sort((a, b) => b.amount - a.amount)
  }, [filteredCurrentPeriod])

  const dailySpending = useMemo(() => {
    const byDate = new Map<string, Map<string, DailyCategorySlice>>()
    for (const transaction of filteredCurrentPeriod) {
      if (transaction.type !== 'expense') continue
      const dayCategories = byDate.get(transaction.date) ?? new Map<string, DailyCategorySlice>()
      const key = transaction.category?.id ?? 'uncategorized'
      const entry =
        dayCategories.get(key) ??
        {
          id: key,
          name: transaction.category?.name ?? 'Uncategorized',
          color: transaction.category?.color ?? '#94a3b8',
          amount: 0,
        }
      entry.amount += Number(transaction.amount)
      dayCategories.set(key, entry)
      byDate.set(transaction.date, dayCategories)
    }
    return datesBetween(period.start, cutoff).map((date) => {
      const dayCategories = [...(byDate.get(date)?.values() ?? [])].sort(
        (a, b) => b.amount - a.amount,
      )
      return {
        date,
        label: format(new Date(`${date}T00:00:00`), 'd'),
        Expense: dayCategories.reduce((sum, category) => sum + category.amount, 0),
        categories: dayCategories,
      }
    })
  }, [filteredCurrentPeriod, period.start, cutoff])

  const chartDetailTransactions = useMemo(() => {
    if (!chartDetail) return []
    if (chartDetail.kind === 'day') {
      return filteredCurrentPeriod
        .filter((tx) => tx.type === 'expense' && tx.date === chartDetail.date)
        .sort((a, b) => Number(b.amount) - Number(a.amount))
    }
    if (chartDetail.kind === 'income' || chartDetail.kind === 'expense') {
      return filteredCurrentPeriod
        .filter((tx) => tx.type === chartDetail.kind)
        .sort((a, b) => b.date.localeCompare(a.date) || Number(b.amount) - Number(a.amount))
    }
    return filteredCurrentPeriod
      .filter(
        (tx) =>
          tx.type === 'expense' &&
          (chartDetail.id === 'uncategorized'
            ? !tx.category_id
            : tx.category_id === chartDetail.id),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || Number(b.amount) - Number(a.amount))
  }, [chartDetail, filteredCurrentPeriod])

  const dailySpendingTotal = useMemo(
    () => dailySpending.reduce((sum, row) => sum + row.Expense, 0),
    [dailySpending],
  )
  const dailyAverage = dailySpendingTotal / elapsedDays
  const hasCashflow = dailySpending.some((row) => row.Expense > 0)
  const isChartLoading = periodsLoading || (needsOlderPeriod ? isOlderLoading : isInitialLoading)

  const spentByCategory = useMemo(() => {
    const map = new Map<string, number>()
    for (const transaction of filteredCurrentPeriod) {
      if (transaction.type !== 'expense' || !transaction.category_id) continue
      map.set(
        transaction.category_id,
        (map.get(transaction.category_id) ?? 0) + Number(transaction.amount),
      )
    }
    return map
  }, [filteredCurrentPeriod])

  const allPeriodBudgets = useMemo(() => {
    return filteredBudgets
      .filter((budget) => budget.period === periodKeyValue && Boolean(budget.category_id))
      .map((budget) => {
        const spent = spentByCategory.get(budget.category_id ?? '') ?? 0
        const amount = Number(budget.amount)
        const percent = amount > 0 ? (spent / amount) * 100 : 0
        const category = budget.category_id ? categoryMap.get(budget.category_id) : undefined
        return {
          id: budget.id,
          categoryId: budget.category_id ?? '',
          name: category?.name ?? 'Category',
          color: category?.color ?? '#64748b',
          spent,
          amount,
          percent,
          threshold: budget.threshold,
        }
      })
      .sort((a, b) => b.percent - a.percent)
  }, [filteredBudgets, periodKeyValue, spentByCategory, categoryMap])

  const budgetHealth = allPeriodBudgets
  const budgetSummary = useMemo(() => {
    const totalAmount = allPeriodBudgets.reduce((sum, item) => sum + item.amount, 0)
    const totalSpent = allPeriodBudgets.reduce((sum, item) => sum + item.spent, 0)
    const totalPercent = totalAmount > 0 ? (totalSpent / totalAmount) * 100 : 0
    return {
      totalAmount,
      totalSpent,
      totalPercent,
      remaining: totalAmount - totalSpent,
    }
  }, [allPeriodBudgets])
  const budgetAlerts = allPeriodBudgets.filter((budget) => budget.percent >= budget.threshold)
  const hasOverBudget = budgetAlerts.some((budget) => budget.percent > 100)

  const dueRecurring = useMemo(() => {
    if (!periodsReady) return []
    return filteredRecurringItems
      .filter((item) => item.active && item.last_logged_period !== periodKeyValue)
      .map((item) => ({
        item,
        dueDate: dueDateInPeriod(period, item.day_of_month),
      }))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  }, [periodsReady, filteredRecurringItems, periodKeyValue, period])

  const recentSource = initialTransactions.length >= 6 ? initialTransactions : recentFallback
  const recent = useMemo(
    () => (hasActiveFilters ? recentSource.filter(matchesTx) : recentSource).slice(0, 6),
    [recentSource, hasActiveFilters, matchesTx],
  )
  const recentGroups = useMemo(() => groupTransactionsByDate(recent), [recent])

  const handleSelectCategory = useCallback((slice: DailyCategorySlice) => {
    setChartDetail({
      kind: 'category',
      id: slice.id,
      name: slice.name,
      color: slice.color,
    })
  }, [])

  const handleSelectDay = useCallback((date: string) => {
    setChartDetail({ kind: 'day', date })
  }, [])

  const pendingItems = pendingData?.items ?? []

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

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={`${period.isCustom ? (period.label ? `${period.label} · ` : 'Custom period · ') : period.isFallback ? 'Monthly period · ' : 'Paycheck period · '}${periodLabel(period)}`}
        action={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <PeriodPicker
              periods={periods}
              value={periodKeyValue}
              onChange={setSelectedPeriod}
              ariaLabel="Dashboard pay period"
              className="min-w-0 flex-1 sm:flex-none"
            />
            <button
              type="button"
              onClick={() => setFilterOpen((open) => !open)}
              aria-expanded={filterOpen}
              className={cn(
                'inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors',
                filterOpen || activeFilterCount > 0
                  ? 'border-slate-900 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                  : 'glass-pill border-transparent text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white',
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowBalances((current) => !current)}
              aria-label="Toggle balance visibility"
              aria-pressed={!showBalances}
              title={showBalances ? 'Hide balances' : 'Show balances'}
              className="glass-pill flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-700 transition-colors hover:text-slate-950 dark:text-slate-200 dark:hover:text-white"
            >
              {showBalances ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <Button onClick={() => navigate('/transactions?new=1')}>
              <Plus className="h-4 w-4" /> Add transaction
            </Button>
          </div>
        }
      />

      <DashboardFilterBar
        open={filterOpen}
        filters={filters}
        onChange={setFilters}
        onReset={resetFilters}
        accounts={accounts}
        categories={categories}
        defaultBillIds={defaultBillIds}
        isDark={isDark}
      />

      {accounts.length === 0 && (
        <Card className="mb-4 border-blue-200/60 bg-blue-50/75 p-0 dark:border-blue-500/20 dark:bg-blue-500/10">
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-950 text-white dark:bg-white dark:text-slate-950">
                <Wallet className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                  Add your first account
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Accounts hold your balances. Start there, then add transactions.
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => navigate('/accounts')}>
              Go to accounts <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      )}

      {budgetAlerts.length > 0 && (
        <Card
          className={
            hasOverBudget
              ? 'mb-4 rounded-[22px] border-rose-200/80 bg-rose-50/85 p-4 dark:border-rose-500/25 dark:bg-rose-500/10'
              : 'mb-4 rounded-[22px] border-amber-200/80 bg-amber-50/85 p-4 dark:border-amber-500/25 dark:bg-amber-500/10'
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className={
                  hasOverBudget
                    ? 'mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400'
                    : 'mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400'
                }
              />
              <div>
                <p
                  className={
                    hasOverBudget
                      ? 'text-xs font-semibold text-rose-800 dark:text-rose-200'
                      : 'text-xs font-semibold text-amber-800 dark:text-amber-200'
                  }
                >
                  {hasOverBudget ? 'Over budget alert' : 'Near budget limit'}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {budgetAlerts
                    .slice(0, 3)
                    .map((item) => `${item.name} (${Math.round(item.percent)}%)`)
                    .join(', ')}
                  {budgetAlerts.length > 3 ? ` +${budgetAlerts.length - 3} more` : ''}
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => navigate('/budgets')}>
              Review budgets
            </Button>
          </div>
        </Card>
      )}

      <PendingReviewSection
        items={pendingItems}
        hideAmount={!showBalances}
        onReview={setReviewingPending}
        onDismiss={handleDismissPending}
        dismissingId={dismissingPendingId}
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="order-2 lg:order-1 lg:col-span-5">
          <Suspense fallback={<DonutSkeleton />}>
            <SpendingDonutCard
              spendingSlices={spendingSlices}
              expense={expense}
              isDark={isDark}
              money={money}
              compactMoney={compactMoney}
              onSelectCategory={handleSelectCategory}
            />
          </Suspense>
        </div>

        <div className="order-1 space-y-3.5 lg:order-2 lg:col-span-7">
          <Card className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                    Net worth
                  </p>
                  {matchingAccountIds !== null && (
                    <Badge variant="default" className="px-2 py-0.5 text-[10px]">
                      Filtered
                    </Badge>
                  )}
                </div>
                <p className="num mt-1 truncate font-display text-[28px] font-extrabold leading-tight tracking-tight text-slate-950 dark:text-white sm:text-[32px]">
                  {money(netWorth)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBalances((current) => !current)}
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800 dark:bg-white/10 dark:text-slate-400 dark:hover:bg-white/15 dark:hover:text-white"
                aria-label={showBalances ? 'Hide balances' : 'Show balances'}
              >
                {showBalances ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-[13px] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => navigate('/accounts')}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg py-0.5 text-left transition-colors hover:text-slate-950 dark:hover:text-white"
              >
                <span className="text-slate-500 dark:text-slate-400">Active accounts</span>
                <span className="flex items-center gap-1 font-semibold text-slate-950 dark:text-slate-100">
                  <span className="num">{activeAccountsCount}</span>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMoneyLeftDetailOpen(true)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg py-0.5 text-left transition-colors hover:text-slate-950 dark:hover:text-white"
              >
                <span className="text-slate-500 dark:text-slate-400">Buffer</span>
                <span className="flex items-center gap-1 font-semibold">
                  <span
                    className={cn(
                      'num',
                      moneyLeft.amount < 0
                        ? 'text-rose-500 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400',
                    )}
                  >
                    {money(moneyLeft.amount)}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                </span>
              </button>
            </div>
          </Card>

          <Card className="overflow-hidden p-0">
            <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-white/[0.08]">
              <button
                type="button"
                onClick={() => setChartDetail({ kind: 'expense' })}
                className="cursor-pointer p-4 text-center transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.03] sm:p-5"
              >
                <p className="inline-flex items-center justify-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <ArrowUp className="h-3 w-3" /> Total expenses
                </p>
                <p
                  title={money(expense)}
                  className="num mt-1.5 truncate font-display text-lg font-bold tracking-tight text-slate-950 dark:text-white sm:text-xl"
                >
                  <span className="sm:hidden">{compactMoney(expense)}</span>
                  <span className="hidden sm:inline">{money(expense)}</span>
                </p>
              </button>

              <button
                type="button"
                onClick={() => setChartDetail({ kind: 'income' })}
                className="cursor-pointer p-4 text-center transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.03] sm:p-5"
              >
                <p className="inline-flex items-center justify-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <ArrowDown className="h-3 w-3" /> Total income
                </p>
                <p
                  title={money(income)}
                  className="num mt-1.5 truncate font-display text-lg font-bold tracking-tight text-blue-600 dark:text-blue-400 sm:text-xl"
                >
                  <span className="sm:hidden">{showBalances ? `+${compactMoney(income)}` : HIDDEN_AMOUNT}</span>
                  <span className="hidden sm:inline">{showBalances ? `+${money(income)}` : HIDDEN_AMOUNT}</span>
                </p>
              </button>
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <p className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Expense
            </p>
            <div className="grid grid-cols-3 divide-x divide-slate-100 text-center dark:divide-white/[0.08]">
              <div className="min-w-0 px-2">
                <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">Today</p>
                <p
                  title={money(todayExpense)}
                  className="num mt-1 truncate font-display text-base font-bold text-slate-950 dark:text-white sm:text-lg"
                >
                  {compactMoney(todayExpense)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                  {todayCount} {todayCount === 1 ? 'tx' : 'txs'}
                </p>
              </div>

              <div className="min-w-0 px-2">
                <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  Daily average
                </p>
                <p
                  title={money(dailyAverage)}
                  className="num mt-1 truncate font-display text-base font-bold text-slate-950 dark:text-white sm:text-lg"
                >
                  {compactMoney(dailyAverage)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                  over {elapsedDays}d
                </p>
              </div>

              <div className="flex min-w-0 flex-col items-center px-2">
                <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  vs prev
                </p>
                {prevExpensePercent === null ? (
                  <p className="mt-1.5 text-sm font-semibold text-slate-400">—</p>
                ) : (
                  <span
                    className={cn(
                      'num mt-1.5 inline-flex items-center gap-0.5 rounded-full px-2.5 py-0.5 text-xs font-bold',
                      prevExpensePercent > 0
                        ? 'bg-rose-500/12 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300'
                        : 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
                    )}
                  >
                    {prevExpensePercent > 0 ? '↑' : '↓'} {Math.abs(prevExpensePercent).toFixed(1)}%
                  </span>
                )}
              </div>
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-4">
        <Suspense fallback={<DailyChartSkeleton />}>
          <DailySpendingCard
            dailySpending={dailySpending}
            hasCashflow={hasCashflow}
            period={period}
            isLoading={isChartLoading}
            isDark={isDark}
            money={money}
            compactMoney={compactMoney}
            filterLabel={filterSummary}
            onSelectDay={handleSelectDay}
            periodTransactions={filteredCurrentPeriod}
            hideAmount={!showBalances}
          />
        </Suspense>
      </div>

      {dueRecurring.length > 0 && (
        <Card className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 p-5 pb-3">
            <div className="flex items-center gap-2">
              <CardTitle className="flex items-center gap-2">
                <Repeat className="h-4 w-4" /> Due this period
              </CardTitle>
              <Badge variant="warning">{dueRecurring.length}</Badge>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/bills')}>
              Manage
            </Button>
          </div>
          <CardContent className="pt-0">
            <div className="divide-y divide-slate-100 dark:divide-white/[0.08]">
              {dueRecurring.slice(0, 4).map(({ item, dueDate }) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                >
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold leading-snug text-slate-950 dark:text-slate-100">
                      {item.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Due {formatDate(dueDate)}
                      {item.account?.name ? ` · ${item.account.name}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2.5 sm:shrink-0 sm:justify-end">
                    <span
                      className={
                        item.type === 'income'
                          ? 'num whitespace-nowrap text-sm font-semibold text-blue-600 dark:text-blue-400'
                          : item.type === 'transfer'
                            ? 'num whitespace-nowrap text-sm font-semibold text-slate-700 dark:text-slate-200'
                            : 'num whitespace-nowrap text-sm font-semibold text-rose-500 dark:text-rose-400'
                      }
                    >
                      {money(item.amount)}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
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
                    >
                      Log
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-[15px] font-bold tracking-tight text-slate-950 dark:text-slate-100">
                Budget health
              </h2>
              {budgetHealth.length > 0 && (
                <Badge
                  variant={
                    budgetSummary.totalPercent >= 100
                      ? 'expense'
                      : budgetSummary.totalPercent >= 80
                        ? 'warning'
                        : 'income'
                  }
                >
                  {Math.round(budgetSummary.totalPercent)}% used
                </Badge>
              )}
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/budgets')}>
              Manage <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          <Card className="p-4 sm:p-5">
            {budgetHealth.length === 0 ? (
              hasActiveFilters && hasAnyPeriodBudgets ? (
                <EmptyState
                  title="No matching budgets"
                  description="Try adjusting or clearing your active filters."
                  action={
                    <Button variant="outline" size="sm" onClick={resetFilters}>
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  title="No category budgets"
                  description="Set budgets to monitor your spending."
                  action={
                    <Button variant="outline" size="sm" onClick={() => navigate('/budgets')}>
                      Set budgets
                    </Button>
                  }
                />
              )
            ) : (
              <div>
                <div className="border-b border-slate-100 pb-4 dark:border-white/[0.08]">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-950 dark:text-slate-100">
                        Total budgeted
                      </p>
                      <p
                        className={cn(
                          'mt-0.5 text-xs font-medium',
                          budgetSummary.remaining < 0
                            ? 'text-rose-500 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400',
                        )}
                      >
                        {budgetSummary.remaining < 0
                          ? `${money(Math.abs(budgetSummary.remaining))} over`
                          : `${money(budgetSummary.remaining)} left`}
                      </p>
                    </div>
                    <p className="num text-right text-xs font-semibold text-slate-950 dark:text-slate-100">
                      {money(budgetSummary.totalSpent)}
                      <span className="font-normal text-slate-400 dark:text-slate-500">
                        {' '}
                        / {compactMoney(budgetSummary.totalAmount)}
                      </span>
                    </p>
                  </div>
                  <Progress
                    className="mt-2.5 h-3"
                    value={budgetSummary.totalPercent}
                    indicatorClassName={
                      budgetSummary.totalPercent >= 100
                        ? 'bg-gradient-to-r from-rose-500 to-rose-600'
                        : budgetSummary.totalPercent >= 80
                          ? 'bg-gradient-to-r from-amber-400 to-amber-500'
                          : 'bg-gradient-to-r from-emerald-400 to-emerald-500'
                    }
                  />
                </div>

                <div className="space-y-3.5 pt-4">
                  {budgetHealth.map((budget) => {
                    const Icon = getCategoryIcon(budget.name, 'expense')
                    const diff = budget.amount - budget.spent
                    const over = diff < 0
                    const statusVariant =
                      budget.percent >= 100
                        ? 'expense'
                        : budget.percent >= budget.threshold
                          ? 'warning'
                          : 'income'
                    const barFill =
                      budget.percent >= 100
                        ? 'bg-gradient-to-r from-rose-500 to-rose-600'
                        : budget.percent >= budget.threshold
                          ? 'bg-gradient-to-r from-amber-400 to-amber-500'
                          : 'bg-gradient-to-r from-emerald-400 to-emerald-500'

                    return (
                      <button
                        key={budget.id}
                        type="button"
                        onClick={() =>
                          setChartDetail({
                            kind: 'category',
                            id: budget.categoryId || 'uncategorized',
                            name: budget.name,
                            color: budget.color,
                          })
                        }
                        className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer flex-col rounded-2xl px-2 py-1.5 text-left transition-colors hover:bg-slate-50/90 dark:hover:bg-white/[0.03]"
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                              style={{
                                backgroundColor: `${budget.color}1c`,
                                color: budget.color,
                              }}
                            >
                              <Icon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[13px] font-semibold leading-tight text-slate-950 dark:text-slate-100">
                                {budget.name}
                              </p>
                              <p
                                className={cn(
                                  'mt-0.5 truncate text-[11px] font-medium',
                                  over
                                    ? 'text-rose-500 dark:text-rose-400'
                                    : 'text-slate-400 dark:text-slate-500',
                                )}
                              >
                                {over
                                  ? `${money(Math.abs(diff))} over`
                                  : `${money(diff)} left`}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2 text-right">
                            <span className="num text-xs font-semibold text-slate-950 dark:text-slate-100">
                              {compactMoney(budget.spent)}
                              <span className="font-normal text-slate-400 dark:text-slate-500">
                                {' '}
                                / {compactMoney(budget.amount)}
                              </span>
                            </span>
                            <Badge variant={statusVariant} className="px-2 py-0.5 text-[10px]">
                              {Math.round(budget.percent)}%
                            </Badge>
                          </div>
                        </div>

                        <Progress
                          className="mt-2"
                          value={budget.percent}
                          marker={budget.threshold < 100 ? budget.threshold : undefined}
                          indicatorClassName={barFill}
                        />
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-[15px] font-bold tracking-tight text-slate-950 dark:text-slate-100">
              Recent transactions
            </h2>
            <Button variant="ghost" size="sm" onClick={() => navigate('/transactions')}>
              View all <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          {recentGroups.length === 0 ? (
            <Card className="p-5">
              {hasActiveFilters ? (
                <EmptyState
                  title="No matching transactions"
                  description="Try adjusting or clearing your active filters."
                  action={
                    <Button variant="outline" size="sm" onClick={resetFilters}>
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  title="No transactions yet"
                  description="Your latest activity will show up here."
                  action={
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate('/transactions?new=1')}
                    >
                      Add transaction
                    </Button>
                  }
                />
              )}
            </Card>
          ) : (
            <div className="space-y-3">
              {recentGroups.map((group) => (
                <div key={group.date}>
                  <div className="mb-1.5 flex items-center justify-between px-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span>{format(new Date(`${group.date}T00:00:00`), 'EEE, d MMM')}</span>
                    <span className="num">
                      {showBalances
                        ? `${group.net > 0 ? '+' : group.net < 0 ? '-' : ''}${formatIDR(Math.abs(group.net))}`
                        : HIDDEN_AMOUNT}
                    </span>
                  </div>
                  <Card className="divide-y divide-slate-100 rounded-[22px] px-4 dark:divide-white/[0.08]">
                    {group.items.map((transaction) => (
                      <TransactionItem
                        key={transaction.id}
                        transaction={transaction}
                        hideAmount={!showBalances}
                        hideDate
                      />
                    ))}
                  </Card>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {moneyLeftDetailOpen && (
        <Suspense fallback={null}>
          <MoneyLeftDetailModal
            open={moneyLeftDetailOpen}
            onClose={() => setMoneyLeftDetailOpen(false)}
            moneyLeft={moneyLeft}
            formatAmount={money}
          />
        </Suspense>
      )}

      {chartDetail && (
        <Suspense fallback={null}>
          <ChartDetailModal
            open={Boolean(chartDetail)}
            onClose={() => setChartDetail(null)}
            selection={chartDetail}
            transactions={chartDetailTransactions}
            period={period}
            totalPeriodExpense={expense}
            excludedCount={filters.categoryMode === 'exclude' ? filters.categoryIds.length : 0}
            hideAmount={!showBalances}
            money={money}
              onOpenTransactions={() => {
                setChartDetail(null)
                navigate('/transactions')
              }}
            />
          </Suspense>
        )}

      {reviewingPending && (
        <Suspense fallback={null}>
          <TransactionForm
            open={Boolean(reviewingPending)}
            onClose={() => setReviewingPending(null)}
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
    </div>
  )
}
