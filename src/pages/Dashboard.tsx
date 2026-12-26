import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format, subMonths } from 'date-fns'
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronDown,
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
import { useSavingsContributions, useSavingsGoals } from '../hooks/useSavings'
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
  periodDaysRemaining,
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
const NetWorthDetailModal = lazy(() =>
  import('../components/dashboard/NetWorthDetailModal').then((m) => ({
    default: m.NetWorthDetailModal,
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
  const [netWorthDetailOpen, setNetWorthDetailOpen] = useState(false)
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
  const { data: savingsGoals = [] } = useSavingsGoals()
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
  const remainingDays = periodDaysRemaining(period, today)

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
  const { totalSavings, availableNetWorth, savingsSharePercent, netWorthAccounts, netWorthGoals } =
    useMemo(() => {
      const balanceMap = new Map(balances.map((row) => [row.account_id, Number(row.balance)]))
      const accountMap = new Map(accounts.map((account) => [account.id, account]))
      const scopedAccounts = matchingAccountIds
        ? accounts.filter((account) => matchingAccountIds.has(account.id))
        : accounts
      const scopedGoals = matchingAccountIds
        ? savingsGoals.filter(
            (goal) => goal.account_id !== null && matchingAccountIds.has(goal.account_id),
          )
        : savingsGoals
      const savedByGoal = new Map<string, number>()
      for (const contribution of contributions) {
        savedByGoal.set(
          contribution.goal_id,
          (savedByGoal.get(contribution.goal_id) ?? 0) + Number(contribution.amount),
        )
      }
      const savingsTotal = scopedGoals.reduce(
        (sum, goal) => sum + (savedByGoal.get(goal.id) ?? 0),
        0,
      )
      const accountRows = scopedAccounts
        .map((account) => ({
          id: account.id,
          name: account.name,
          type: account.type,
          color: account.color,
          archived: account.archived,
          balance: balanceMap.get(account.id) ?? Number(account.opening_balance),
        }))
        .filter((account) => !account.archived || account.balance !== 0)
        .sort((a, b) => b.balance - a.balance)
      const goalRows = scopedGoals
        .map((goal) => ({
          id: goal.id,
          name: goal.name,
          color: goal.color,
          saved: savedByGoal.get(goal.id) ?? 0,
          target: Number(goal.target_amount),
          accountName: goal.account_id ? (accountMap.get(goal.account_id)?.name ?? null) : null,
        }))
        .sort((a, b) => b.saved - a.saved)

      return {
        totalSavings: savingsTotal,
        availableNetWorth: netWorth - savingsTotal,
        savingsSharePercent:
          netWorth > 0 ? Math.min(100, Math.max(0, (savingsTotal / netWorth) * 100)) : 0,
        netWorthAccounts: accountRows,
        netWorthGoals: goalRows,
      }
    }, [accounts, balances, contributions, savingsGoals, netWorth, matchingAccountIds])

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
  const hasBudgets = budgetSummary.totalAmount > 0
  const safePerDay =
    hasBudgets && remainingDays > 0 ? Math.max(0, budgetSummary.remaining) / remainingDays : null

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
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <PeriodPicker
              periods={periods}
              value={periodKeyValue}
              onChange={setSelectedPeriod}
              ariaLabel="Dashboard pay period"
              className="w-full sm:w-auto"
            />
            <div className="flex items-center gap-2 sm:contents">
              <button
                type="button"
                onClick={() => setFilterOpen((open) => !open)}
                aria-expanded={filterOpen}
                className={cn(
                  'inline-flex h-10 flex-1 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors sm:flex-none',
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
                <ChevronDown
                  className={cn(
                    'h-3.5 w-3.5 transition-transform',
                    filterOpen && 'rotate-180',
                  )}
                />
              </button>
              <button
                type="button"
                onClick={() => setShowBalances((current) => !current)}
                aria-label="Toggle balance visibility"
                aria-pressed={!showBalances}
                title={showBalances ? 'Hide balances' : 'Show balances'}
                className="glass-pill hidden h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-700 transition-colors hover:text-slate-950 dark:text-slate-200 dark:hover:text-white sm:flex"
              >
                {showBalances ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
              <Button
                onClick={() => navigate('/transactions?new=1')}
                className="flex-1 justify-center whitespace-nowrap px-3.5 text-xs sm:flex-none sm:px-4.5 sm:text-sm"
              >
                <Plus className="h-4 w-4" /> Add transaction
              </Button>
            </div>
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="order-2 min-w-0 lg:order-1 lg:col-span-5">
          <Suspense fallback={<DonutSkeleton />}>
            <SpendingDonutCard
              spendingSlices={spendingSlices}
              expense={expense}
              isDark={isDark}
              money={money}
              onSelectCategory={handleSelectCategory}
            />
          </Suspense>
        </div>

        <div className="order-1 min-w-0 space-y-3.5 lg:order-2 lg:col-span-7">
          <Card className="border-sky-200/60 bg-gradient-to-br from-[#edf5ff] via-[#f6faff] to-[#edf9f7] p-5 dark:border-sky-400/[0.14] dark:from-[#121d2e] dark:via-[#131a26] dark:to-[#101e22]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                  Net worth
                </p>
                {matchingAccountIds !== null && (
                  <Badge variant="default" className="px-2 py-0.5 text-[10px]">
                    Filtered
                  </Badge>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setNetWorthDetailOpen(true)}
                  className="cursor-pointer rounded-full bg-white/80 px-3 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-sky-900/[0.06] transition-colors hover:bg-white hover:text-slate-950 dark:bg-white/10 dark:text-slate-300 dark:ring-0 dark:hover:bg-white/15 dark:hover:text-white"
                >
                  Breakdown
                </button>
                <button
                  type="button"
                  onClick={() => setShowBalances((current) => !current)}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/80 text-slate-500 ring-1 ring-sky-900/[0.06] transition-colors hover:bg-white hover:text-slate-800 dark:bg-white/10 dark:text-slate-400 dark:ring-0 dark:hover:bg-white/15 dark:hover:text-white"
                  aria-label={showBalances ? 'Hide balances' : 'Show balances'}
                >
                  {showBalances ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <p className="num mt-1 truncate font-display text-[28px] font-extrabold leading-tight tracking-tight text-slate-950 dark:text-white sm:text-[32px]">
              {money(netWorth)}
            </p>

            {netWorth > 0 && totalSavings > 0 && (
              <div className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                <div
                  className="h-full bg-blue-500/75 transition-[width] duration-300"
                  style={{ width: `${Math.max(0, 100 - savingsSharePercent)}%` }}
                />
                <div
                  className="h-full bg-teal-500 transition-[width] duration-300"
                  style={{ width: `${savingsSharePercent}%` }}
                />
              </div>
            )}

            <div className="mt-4 space-y-2 border-t border-sky-900/[0.08] pt-3 text-[13px] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => setNetWorthDetailOpen(true)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg py-0.5 text-left transition-colors hover:text-slate-950 dark:hover:text-white"
              >
                <span className="flex min-w-0 items-center gap-2 text-slate-500 dark:text-slate-400">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-blue-500/75" />
                  <span className="truncate">Available</span>
                </span>
                <span
                  className={cn(
                    'num shrink-0 whitespace-nowrap font-semibold',
                    availableNetWorth < 0
                      ? 'text-rose-500 dark:text-rose-400'
                      : 'text-slate-950 dark:text-slate-100',
                  )}
                >
                  {money(availableNetWorth)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setNetWorthDetailOpen(true)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg py-0.5 text-left transition-colors hover:text-slate-950 dark:hover:text-white"
              >
                <span className="flex min-w-0 items-center gap-2 text-slate-500 dark:text-slate-400">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-teal-500" />
                  <span className="truncate">Savings</span>
                  {netWorth > 0 && totalSavings > 0 && showBalances && (
                    <span className="shrink-0 rounded-full bg-teal-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:bg-teal-500/20 dark:text-teal-300">
                      {Math.round(savingsSharePercent)}%
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-1 font-semibold">
                  <span className="num text-teal-600 dark:text-teal-400">
                    {money(totalSavings)}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                </span>
              </button>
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
            </div>
          </Card>

          <Card className="overflow-hidden border-slate-200/75 bg-gradient-to-r from-[#fff6f6] via-[#fcfcfe] to-[#f0f7ff] p-0 dark:border-white/[0.09] dark:from-[#1e151c] dark:via-[#161822] dark:to-[#121b29]">
            <div className="grid grid-cols-2 divide-x divide-slate-900/[0.06] dark:divide-white/[0.08]">
              <button
                type="button"
                onClick={() => setChartDetail({ kind: 'expense' })}
                className="cursor-pointer p-4 text-center transition-colors hover:bg-rose-500/[0.04] dark:hover:bg-rose-400/[0.06] sm:p-5"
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
                className="cursor-pointer p-4 text-center transition-colors hover:bg-sky-500/[0.05] dark:hover:bg-sky-400/[0.06] sm:p-5"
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

          <Card className="border-emerald-200/60 bg-gradient-to-br from-[#ecf9f3] via-[#f5fcf9] to-[#eef8f7] p-4 dark:border-emerald-400/[0.14] dark:from-[#10201b] dark:via-[#121c1a] dark:to-[#11191d] sm:p-5">
            <p className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Budget &amp; buffer
            </p>
            <div className="grid grid-cols-3 divide-x divide-emerald-900/[0.08] text-center dark:divide-white/[0.08]">
              <button
                type="button"
                onClick={() => navigate('/budgets')}
                className="min-w-0 cursor-pointer rounded-xl px-2 py-1 transition-colors hover:bg-white/65 dark:hover:bg-white/[0.05]"
              >
                <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  Budget left
                </p>
                {hasBudgets ? (
                  <p
                    title={money(budgetSummary.remaining)}
                    className={cn(
                      'num mt-1 truncate font-display text-base font-bold sm:text-lg',
                      budgetSummary.remaining < 0
                        ? 'text-rose-500 dark:text-rose-400'
                        : 'text-slate-950 dark:text-white',
                    )}
                  >
                    {compactMoney(budgetSummary.remaining)}
                  </p>
                ) : (
                  <p className="mt-1 font-display text-base font-bold text-slate-400 sm:text-lg">
                    —
                  </p>
                )}
                <p className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-slate-500">
                  {!hasBudgets
                    ? 'No budgets'
                    : budgetSummary.remaining < 0
                      ? 'over budget'
                      : `${Math.max(0, Math.round(100 - budgetSummary.totalPercent))}% left`}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMoneyLeftDetailOpen(true)}
                className="min-w-0 cursor-pointer rounded-xl px-2 py-1 transition-colors hover:bg-white/65 dark:hover:bg-white/[0.05]"
              >
                <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  Buffer
                </p>
                <p
                  title={money(moneyLeft.amount)}
                  className={cn(
                    'num mt-1 truncate font-display text-base font-bold sm:text-lg',
                    moneyLeft.amount < 0
                      ? 'text-rose-500 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400',
                  )}
                >
                  {compactMoney(moneyLeft.amount)}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-slate-500">
                  Tap for detail
                </p>
              </button>

              <div className="min-w-0 px-2 py-1">
                <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  Safe / day
                </p>
                {safePerDay === null ? (
                  <p className="mt-1 font-display text-base font-bold text-slate-400 sm:text-lg">
                    —
                  </p>
                ) : (
                  <p
                    title={money(safePerDay)}
                    className={cn(
                      'num mt-1 truncate font-display text-base font-bold sm:text-lg',
                      budgetSummary.remaining < 0
                        ? 'text-rose-500 dark:text-rose-400'
                        : 'text-slate-950 dark:text-white',
                    )}
                  >
                    {compactMoney(safePerDay)}
                  </p>
                )}
                <p className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-slate-500">
                  {remainingDays === 0
                    ? 'Period ended'
                    : !hasBudgets
                      ? 'Set budgets'
                      : `${remainingDays}d left`}
                </p>
              </div>
            </div>
          </Card>

          <Card className="border-orange-200/55 bg-gradient-to-br from-[#fff6ee] via-[#fffaf5] to-[#fef4f3] p-4 dark:border-amber-400/[0.13] dark:from-[#211815] dark:via-[#1b1617] dark:to-[#1d1519] sm:p-5">
            <p className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Expense
            </p>
            <div className="grid grid-cols-3 divide-x divide-orange-900/[0.08] text-center dark:divide-white/[0.08]">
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
        <Card className="mt-4 border-amber-200/60 bg-gradient-to-br from-[#fffbf0] via-[#fffdf7] to-[#fff6ea] dark:border-amber-400/[0.14] dark:from-[#211c13] dark:via-[#1a1815] dark:to-[#1e1713]">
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
            <div className="divide-y divide-amber-900/[0.08] dark:divide-white/[0.08]">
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

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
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

          <Card className="border-teal-200/55 bg-gradient-to-br from-[#eefaf8] via-[#f7fdfc] to-[#f1f8fc] p-4 dark:border-teal-400/[0.13] dark:from-[#101e22] dark:via-[#121b20] dark:to-[#131922] sm:p-5">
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
                <div className="border-b border-teal-900/[0.08] pb-4 dark:border-white/[0.08]">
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
                        className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer flex-col rounded-2xl px-2 py-1.5 text-left transition-colors hover:bg-white/65 dark:hover:bg-white/[0.04]"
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

        <div className="min-w-0 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-[15px] font-bold tracking-tight text-slate-950 dark:text-slate-100">
              Recent transactions
            </h2>
            <Button variant="ghost" size="sm" onClick={() => navigate('/transactions')}>
              View all <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          {recentGroups.length === 0 ? (
            <Card className="border-slate-200/75 bg-gradient-to-b from-white to-[#f8f9fd] p-5 dark:border-white/[0.09] dark:from-[#171923] dark:to-[#141620]">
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
                  <Card className="divide-y divide-slate-100 overflow-hidden rounded-[22px] border-slate-200/75 bg-gradient-to-b from-white to-[#f8f9fd] px-4 dark:divide-white/[0.08] dark:border-white/[0.09] dark:from-[#171923] dark:to-[#141620]">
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

      {netWorthDetailOpen && (
        <Suspense fallback={null}>
          <NetWorthDetailModal
            open={netWorthDetailOpen}
            onClose={() => setNetWorthDetailOpen(false)}
            netWorth={netWorth}
            totalSavings={totalSavings}
            accounts={netWorthAccounts}
            goals={netWorthGoals}
            hideAmount={!showBalances}
            formatAmount={money}
            onOpenAccounts={() => {
              setNetWorthDetailOpen(false)
              navigate('/accounts')
            }}
            onOpenSavings={() => {
              setNetWorthDetailOpen(false)
              navigate('/savings')
            }}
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
