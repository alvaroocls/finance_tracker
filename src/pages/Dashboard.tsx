import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format, subMonths } from 'date-fns'
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Eye,
  EyeOff,
  PiggyBank,
  Plus,
  Repeat,
  Target,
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
import { StatCard } from '../components/ui/StatCard'
import { Spinner } from '../components/ui/Spinner'
import { TransactionItem } from '../components/transactions/TransactionItem'
import type { ChartDetailSelection } from '../components/dashboard/ChartDetailModal'
import type { DailyCategorySlice } from '../components/dashboard/DashboardCharts'
import { useAccounts, useAccountBalances } from '../hooks/useAccounts'
import { useBudgets } from '../hooks/useBudgets'
import { useCategories } from '../hooks/useCategories'
import { calculateMoneyLeftToSave } from '../hooks/useMoneyLeftToSave'
import { usePaycheckPeriods } from '../hooks/usePaycheckPeriods'
import { useLogRecurringTransaction, useRecurringTransactions } from '../hooks/useRecurring'
import { useSavingsContributions } from '../hooks/useSavings'
import { useTransactions } from '../hooks/useTransactions'
import { useTheme } from '../context/ThemeContext'
import {
  datesBetween,
  dueDateInPeriod,
  formatDate,
  isoDate,
  periodCutoff,
  periodDaysElapsed,
  periodLabel,
  todayISO,
} from '../lib/dates'
import { formatCompact, formatIDR } from '../lib/money'

const DashboardCharts = lazy(() =>
  import('../components/dashboard/DashboardCharts').then((m) => ({ default: m.DashboardCharts })),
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
const DAILY_EXCLUDED_CATEGORIES_KEY = 'fin-dashboard-daily-excluded-categories'
const BILLS_CATEGORY_PATTERN = /bill|utilit/i

function readSavedExcludedCategories(): string[] | null {
  try {
    const raw = localStorage.getItem(DAILY_EXCLUDED_CATEGORIES_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')) {
      return parsed
    }
  } catch {
    // ignore storage errors
  }
  return null
}

function ChartsSkeleton() {
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Daily spending</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-64 items-center justify-center">
            <Spinner className="h-6 w-6" />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Spending by category</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-64 items-center justify-center">
            <Spinner className="h-6 w-6" />
          </div>
        </CardContent>
      </Card>
    </div>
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
  const [moneyLeftDetailOpen, setMoneyLeftDetailOpen] = useState(false)
  const [chartDetail, setChartDetail] = useState<ChartDetailSelection | null>(null)
  const [savedExcluded, setSavedExcluded] = useState<string[] | null>(readSavedExcludedCategories)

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
    { limit: 6 },
    { enabled: !isInitialLoading && initialTransactions.length < 6 },
  )

  const activeAccountsCount = accounts.filter((account) => !account.archived).length
  const netWorth = balances.reduce((sum, row) => sum + Number(row.balance), 0)

  const currentPeriod = useMemo(
    () =>
      needsOlderPeriod
        ? olderPeriodTransactions
        : initialTransactions.filter(
            (transaction) => transaction.date >= period.start && transaction.date <= cutoff,
          ),
    [needsOlderPeriod, olderPeriodTransactions, initialTransactions, period.start, cutoff],
  )

  const recurringItems = useMemo(
    () => (periodsReady ? (recurringData?.items ?? []) : []),
    [periodsReady, recurringData?.items],
  )

  const moneyLeft = useMemo(
    () =>
      calculateMoneyLeftToSave(
        currentPeriod,
        budgets,
        contributions,
        periodKeyValue,
        period,
        cutoff,
        recurringItems,
      ),
    [currentPeriod, budgets, contributions, periodKeyValue, period, cutoff, recurringItems],
  )

  const { income, expense } = useMemo(() => {
    let incomeTotal = 0
    let expenseTotal = 0
    for (const transaction of currentPeriod) {
      if (transaction.type === 'income') incomeTotal += Number(transaction.amount)
      if (transaction.type === 'expense') expenseTotal += Number(transaction.amount)
    }
    return { income: incomeTotal, expense: expenseTotal }
  }, [currentPeriod])

  const expenseCategories = useMemo(
    () => categories.filter((category) => category.type === 'expense'),
    [categories],
  )
  const defaultBillIds = useMemo(
    () =>
      expenseCategories
        .filter((category) => BILLS_CATEGORY_PATTERN.test(category.name))
        .map((category) => category.id),
    [expenseCategories],
  )
  const excludedCategoryIds = useMemo(() => {
    const raw = savedExcluded ?? defaultBillIds
    const validIds = new Set(expenseCategories.map((category) => category.id))
    return raw.filter((id) => validIds.has(id))
  }, [savedExcluded, defaultBillIds, expenseCategories])
  const excludedCategorySet = useMemo(
    () => new Set(excludedCategoryIds),
    [excludedCategoryIds],
  )

  const updateExcludedCategories = useCallback((next: string[]) => {
    setSavedExcluded(next)
    try {
      localStorage.setItem(DAILY_EXCLUDED_CATEGORIES_KEY, JSON.stringify(next))
    } catch {
      // ignore storage errors
    }
  }, [])

  const toggleDailyCategory = useCallback(
    (id: string) => {
      const next = excludedCategorySet.has(id)
        ? excludedCategoryIds.filter((item) => item !== id)
        : [...excludedCategoryIds, id]
      updateExcludedCategories(next)
    },
    [excludedCategoryIds, excludedCategorySet, updateExcludedCategories],
  )

  const showAllDailyCategories = useCallback(
    () => updateExcludedCategories([]),
    [updateExcludedCategories],
  )

  const excludeBillsDailyCategories = useCallback(
    () => updateExcludedCategories(defaultBillIds),
    [defaultBillIds, updateExcludedCategories],
  )

  const spendingSlices = useMemo(() => {
    const map = new Map<string, DailyCategorySlice>()
    for (const transaction of currentPeriod) {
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
  }, [currentPeriod])

  const dailySpending = useMemo(() => {
    const byDate = new Map<string, Map<string, DailyCategorySlice>>()
    for (const transaction of currentPeriod) {
      if (transaction.type !== 'expense') continue
      if (transaction.category_id && excludedCategorySet.has(transaction.category_id)) continue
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
  }, [currentPeriod, excludedCategorySet, period.start, cutoff])

  const chartDetailTransactions = useMemo(() => {
    if (!chartDetail) return []
    if (chartDetail.kind === 'day') {
      return currentPeriod
        .filter(
          (tx) =>
            tx.type === 'expense' &&
            tx.date === chartDetail.date &&
            !(tx.category_id && excludedCategorySet.has(tx.category_id)),
        )
        .sort((a, b) => Number(b.amount) - Number(a.amount))
    }
    if (chartDetail.kind === 'income' || chartDetail.kind === 'expense') {
      return currentPeriod
        .filter((tx) => tx.type === chartDetail.kind)
        .sort((a, b) => b.date.localeCompare(a.date) || Number(b.amount) - Number(a.amount))
    }
    return currentPeriod
      .filter(
        (tx) =>
          tx.type === 'expense' &&
          (chartDetail.id === 'uncategorized'
            ? !tx.category_id
            : tx.category_id === chartDetail.id),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || Number(b.amount) - Number(a.amount))
  }, [chartDetail, currentPeriod, excludedCategorySet])

  const dailySpendingTotal = useMemo(
    () => dailySpending.reduce((sum, row) => sum + row.Expense, 0),
    [dailySpending],
  )
  const dailyAverage = dailySpendingTotal / elapsedDays
  const hasCashflow = dailySpending.some((row) => row.Expense > 0)
  const isChartLoading = periodsLoading || (needsOlderPeriod ? isOlderLoading : isInitialLoading)

  const spentByCategory = useMemo(() => {
    const map = new Map<string, number>()
    for (const transaction of currentPeriod) {
      if (transaction.type !== 'expense' || !transaction.category_id) continue
      map.set(
        transaction.category_id,
        (map.get(transaction.category_id) ?? 0) + Number(transaction.amount),
      )
    }
    return map
  }, [currentPeriod])

  const allPeriodBudgets = useMemo(() => {
    return budgets
      .filter((budget) => budget.period === periodKeyValue && Boolean(budget.category_id))
      .map((budget) => {
        const spent = spentByCategory.get(budget.category_id ?? '') ?? 0
        const amount = Number(budget.amount)
        const percent = amount > 0 ? (spent / amount) * 100 : 0
        const name =
          categories.find((category) => category.id === budget.category_id)?.name ?? 'Category'
        return { id: budget.id, name, spent, amount, percent, threshold: budget.threshold }
      })
      .sort((a, b) => b.percent - a.percent)
  }, [budgets, periodKeyValue, spentByCategory, categories])

  const budgetHealth = allPeriodBudgets
  const budgetAlerts = allPeriodBudgets.filter((budget) => budget.percent >= budget.threshold)
  const hasOverBudget = budgetAlerts.some((budget) => budget.percent > 100)

  const dueRecurring = useMemo(() => {
    if (!periodsReady) return []
    return (recurringData?.items ?? [])
      .filter((item) => item.active && item.last_logged_period !== periodKeyValue)
      .map((item) => ({
        item,
        dueDate: dueDateInPeriod(period, item.day_of_month),
      }))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  }, [periodsReady, recurringData?.items, periodKeyValue, period])

  const recent =
    initialTransactions.length >= 6 ? initialTransactions.slice(0, 6) : recentFallback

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
              className="w-full sm:w-auto"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowBalances((current) => !current)}
              aria-label="Toggle balance visibility"
              aria-pressed={!showBalances}
              title={showBalances ? 'Hide balances' : 'Show balances'}
            >
              {showBalances ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              {showBalances ? 'Hide balances' : 'Show balances'}
            </Button>
            <Button onClick={() => navigate('/transactions?new=1')}>
              <Plus className="h-4 w-4" /> Add transaction
            </Button>
          </div>
        }
      />

      {accounts.length === 0 && (
        <Card className="mb-5 overflow-hidden border-blue-200/60 bg-gradient-to-r from-blue-50/80 via-white to-blue-50/60 p-0 dark:border-blue-500/20 dark:from-blue-500/10 dark:via-slate-900/40 dark:to-blue-500/10">
          <div className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-lg shadow-blue-600/25">
                <Wallet className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Add your first account
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Accounts hold your balances. Start there, then add transactions.
                </p>
              </div>
            </div>
            <Button variant="outline" onClick={() => navigate('/accounts')}>
              Go to accounts <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      )}

      {budgetAlerts.length > 0 && (
        <Card
          className={
            hasOverBudget
              ? 'mb-4 border-rose-200/80 bg-rose-50/80 p-4 dark:border-rose-500/25 dark:bg-rose-500/10'
              : 'mb-4 border-amber-200/80 bg-amber-50/80 p-4 dark:border-amber-500/25 dark:bg-amber-500/10'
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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard
          label="Net worth"
          value={money(netWorth)}
          hint={`${activeAccountsCount} active account${activeAccountsCount === 1 ? '' : 's'}`}
          icon={<Wallet className="h-4 w-4" />}
          emphasis
          className="col-span-2"
          valueClassName="text-2xl sm:text-3xl"
        />
        <StatCard
          label="Income this period"
          value={money(income)}
          compactValue={compactMoney(income)}
          tone="income"
          icon={<ArrowDownLeft className="h-4 w-4" />}
          onClick={() => setChartDetail({ kind: 'income' })}
        />
        <StatCard
          label="Expenses this period"
          value={money(expense)}
          compactValue={compactMoney(expense)}
          tone="expense"
          icon={<ArrowUpRight className="h-4 w-4" />}
          onClick={() => setChartDetail({ kind: 'expense' })}
        />
        <StatCard
          label="Daily avg spent"
          value={money(dailyAverage)}
          compactValue={compactMoney(dailyAverage)}
          hint={`${elapsedDays} day${elapsedDays === 1 ? '' : 's'}${excludedCategoryIds.length > 0 ? ` · excl. ${excludedCategoryIds.length}` : period.end < today ? ' total' : ' so far'}`}
          icon={<CalendarDays className="h-4 w-4" />}
        />
        <StatCard
          label="Buffer"
          value={money(moneyLeft.amount)}
          compactValue={compactMoney(moneyLeft.amount)}
          icon={<PiggyBank className="h-4 w-4" />}
          tone={moneyLeft.amount < 0 ? 'expense' : 'income'}
          onClick={() => setMoneyLeftDetailOpen(true)}
        />
      </div>

      <Suspense fallback={<ChartsSkeleton />}>
        <DashboardCharts
          dailySpending={dailySpending}
          hasCashflow={hasCashflow}
          spendingSlices={spendingSlices}
          expense={expense}
          period={period}
          isLoading={isChartLoading}
          isDark={isDark}
          money={money}
          compactMoney={compactMoney}
          expenseCategories={expenseCategories}
          excludedCategoryIds={excludedCategoryIds}
          onToggleCategory={toggleDailyCategory}
          onShowAllCategories={showAllDailyCategories}
          onExcludeBills={excludeBillsDailyCategories}
          hasBillCategory={defaultBillIds.length > 0}
          onSelectDay={(date) => setChartDetail({ kind: 'day', date })}
          onSelectCategory={(slice) =>
            setChartDetail({
              kind: 'category',
              id: slice.id,
              name: slice.name,
              color: slice.color,
            })
          }
        />
      </Suspense>

      {dueRecurring.length > 0 && (
        <Card className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 p-5 pb-3">
            <div className="flex items-center gap-2">
              <CardTitle className="flex items-center gap-2">
                <Repeat className="h-4 w-4" /> Due this period
              </CardTitle>
              <Badge variant="warning">{dueRecurring.length}</Badge>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/transactions')}>
              Manage
            </Button>
          </div>
          <CardContent className="pt-0">
            <div className="divide-y divide-slate-100 dark:divide-white/10">
              {dueRecurring.slice(0, 4).map(({ item, dueDate }) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                >
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium leading-snug text-slate-900 dark:text-slate-100">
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
                          ? 'num whitespace-nowrap text-sm font-semibold text-emerald-600 dark:text-emerald-400'
                          : item.type === 'transfer'
                            ? 'num whitespace-nowrap text-sm font-semibold text-sky-600 dark:text-sky-400'
                            : 'num whitespace-nowrap text-sm font-semibold text-rose-600 dark:text-rose-400'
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
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="h-4 w-4" /> Budget health
            </CardTitle>
          </CardHeader>
          <CardContent>
            {budgetHealth.length === 0 ? (
              <EmptyState
                title="No category budgets"
                description="Set budgets to monitor your spending."
                action={
                  <Button variant="outline" size="sm" onClick={() => navigate('/budgets')}>
                    Set budgets
                  </Button>
                }
              />
            ) : (
              <div className="space-y-4">
                {budgetHealth.map((budget) => (
                  <div key={budget.id}>
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <span className="min-w-0 font-medium text-slate-700 dark:text-slate-200">
                        {budget.name}
                      </span>
                      <span className="num shrink-0 whitespace-nowrap text-slate-500 dark:text-slate-400">
                        {money(budget.spent)} / {money(budget.amount)}
                      </span>
                    </div>
                    <Progress
                      className="mt-1.5"
                      value={budget.percent}
                      indicatorClassName={
                        budget.percent >= 100
                          ? 'bg-rose-500'
                          : budget.percent >= budget.threshold
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent transactions</CardTitle>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <EmptyState
                title="No transactions yet"
                description="Your latest activity will show up here."
                action={
                  <Button variant="outline" size="sm" onClick={() => navigate('/transactions?new=1')}>
                    Add transaction
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/10">
                {recent.map((transaction) => (
                  <TransactionItem
                    key={transaction.id}
                    transaction={transaction}
                    hideAmount={!showBalances}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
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
            excludedCount={excludedCategoryIds.length}
            hideAmount={!showBalances}
            money={money}
            onOpenTransactions={() => {
              setChartDetail(null)
              navigate('/transactions')
            }}
          />
        </Suspense>
      )}
    </div>
  )
}
