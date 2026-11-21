import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { addMonths, format, subMonths } from 'date-fns'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipPayload,
} from 'recharts'
import { ArrowDownLeft, ArrowRight, ArrowUpRight, CalendarDays, Eye, EyeOff, PiggyBank, Plus, Target, Wallet } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { Progress } from '../components/ui/Progress'
import { StatCard } from '../components/ui/StatCard'
import { Spinner } from '../components/ui/Spinner'
import { TransactionItem } from '../components/transactions/TransactionItem'
import { useAccounts, useAccountBalances } from '../hooks/useAccounts'
import { useBudgets } from '../hooks/useBudgets'
import { useCategories } from '../hooks/useCategories'
import { useMoneyLeftToSave } from '../hooks/useMoneyLeftToSave'
import { useTransactions } from '../hooks/useTransactions'
import { useTheme } from '../context/ThemeContext'
import {
  currentPaycheckPeriod,
  datesBetween,
  isoDate,
  looksLikeSalary,
  monthKey,
  periodCutoff,
  periodDaysElapsed,
  periodLabel,
  todayISO,
} from '../lib/dates'
import { formatCompact, formatIDR } from '../lib/money'

const HIDDEN_AMOUNT = '••••••'
const BALANCE_VISIBILITY_KEY = 'fin-dashboard-show-balances'

type DailyCategorySlice = { name: string; color: string; amount: number }
type MoneyFormatter = (value: number | string) => string

function DailySpendingTooltip({
  active,
  payload,
  money,
}: {
  active?: boolean
  payload: TooltipPayload
  money: MoneyFormatter
}) {
  if (!active || payload.length === 0) return null

  const point = payload[0]?.payload as
    | { date?: string; Expense?: number; categories?: DailyCategorySlice[] }
    | undefined
  if (!point?.date) return null

  return (
    <div className="min-w-[12rem] rounded-xl border border-slate-200/80 bg-white/95 p-3 text-xs shadow-xl dark:border-white/10 dark:bg-slate-900/95">
      <p className="font-semibold text-slate-900 dark:text-slate-100">
        {format(new Date(`${point.date}T00:00:00`), 'd MMM yyyy')}
      </p>
      <div className="mt-1 flex items-center justify-between gap-4 text-slate-500 dark:text-slate-400">
        <span>Total</span>
        <span className="num font-semibold text-slate-900 dark:text-slate-100">
          {money(point.Expense ?? 0)}
        </span>
      </div>
      <ul className="mt-2 space-y-1.5 border-t border-slate-100 pt-2 dark:border-white/10">
        {point.categories?.map((category) => (
          <li key={category.name} className="flex items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: category.color }}
            />
            <span className="min-w-0 flex-1 truncate text-slate-600 dark:text-slate-300">
              {category.name}
            </span>
            <span className="num shrink-0 font-medium text-slate-900 dark:text-slate-100">
              {money(category.amount)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Dashboard() {
  const navigate = useNavigate()
  const { theme } = useTheme()
  const month = monthKey()
  const today = todayISO()

  const [showBalances, setShowBalances] = useState(
    () => localStorage.getItem(BALANCE_VISIBILITY_KEY) !== 'false',
  )

  useEffect(() => {
    localStorage.setItem(BALANCE_VISIBILITY_KEY, String(showBalances))
  }, [showBalances])

  const money = (value: number | string) =>
    showBalances ? formatIDR(Number(value)) : HIDDEN_AMOUNT
  const compactMoney = (value: number | string) =>
    showBalances ? formatCompact(Number(value)) : HIDDEN_AMOUNT

  const isDark = theme === 'dark'
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(100, 116, 139, 0.14)'
  const axisColor = isDark ? '#94a3b8' : '#64748b'
  const tooltipStyle = {
    borderRadius: 14,
    border: `1px solid ${isDark ? 'rgba(255,255,255,0.1)' : 'rgba(148,163,184,0.2)'}`,
    background: isDark ? 'rgba(15,23,42,0.96)' : 'rgba(255,255,255,0.98)',
    boxShadow: '0 16px 40px -16px rgba(15,23,42,0.4)',
    fontSize: 12,
    color: isDark ? '#e2e8f0' : '#0f172a',
  }

  const { data: accounts = [] } = useAccounts()
  const { data: balances = [] } = useAccountBalances()
  const { data: budgets = [] } = useBudgets()
  const { data: categories = [] } = useCategories()
  const moneyLeft = useMoneyLeftToSave()

  const { data: transactions = [], isLoading } = useTransactions({
    from: isoDate(subMonths(new Date(), 12)),
    to: isoDate(addMonths(new Date(), 1)),
  })

  const period = useMemo(() => {
    const salaryDates = transactions
      .filter(
        (transaction) =>
          transaction.type === 'income' &&
          looksLikeSalary(transaction.category?.name, transaction.note),
      )
      .map((transaction) => transaction.date)
    return currentPaycheckPeriod(salaryDates, today)
  }, [transactions, today])

  const cutoff = periodCutoff(period, today)
  const elapsedDays = periodDaysElapsed(period, today)

  const netWorth = balances.reduce((sum, row) => sum + Number(row.balance), 0)

  const currentPeriod = useMemo(
    () => transactions.filter((transaction) => transaction.date >= period.start && transaction.date <= cutoff),
    [transactions, period.start, cutoff],
  )

  const currentMonth = useMemo(
    () => transactions.filter((transaction) => transaction.date.startsWith(month)),
    [transactions, month],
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

  const dailyAverage = expense / elapsedDays

  const spendingSlices = useMemo(() => {
    const map = new Map<string, { name: string; color: string; amount: number }>()
    for (const transaction of currentPeriod) {
      if (transaction.type !== 'expense') continue
      const key = transaction.category?.id ?? 'uncategorized'
      const entry =
        map.get(key) ??
        {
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
      const categories = byDate.get(transaction.date) ?? new Map<string, DailyCategorySlice>()
      const key = transaction.category?.id ?? 'uncategorized'
      const entry =
        categories.get(key) ??
        {
          name: transaction.category?.name ?? 'Uncategorized',
          color: transaction.category?.color ?? '#94a3b8',
          amount: 0,
        }
      entry.amount += Number(transaction.amount)
      categories.set(key, entry)
      byDate.set(transaction.date, categories)
    }
    return datesBetween(period.start, cutoff).map((date) => {
      const categories = [...(byDate.get(date)?.values() ?? [])].sort(
        (a, b) => b.amount - a.amount,
      )
      return {
        date,
        label: format(new Date(`${date}T00:00:00`), 'd'),
        Expense: categories.reduce((sum, category) => sum + category.amount, 0),
        categories,
      }
    })
  }, [currentPeriod, period.start, cutoff])

  const hasCashflow = dailySpending.some((row) => row.Expense > 0)

  const spentByCategory = useMemo(() => {
    const map = new Map<string, number>()
    for (const transaction of currentMonth) {
      if (transaction.type !== 'expense' || !transaction.category_id) continue
      map.set(
        transaction.category_id,
        (map.get(transaction.category_id) ?? 0) + Number(transaction.amount),
      )
    }
    return map
  }, [currentMonth])

  const budgetHealth = useMemo(() => {
    return budgets
      .filter((budget) => budget.period === month && budget.category_id)
      .map((budget) => {
        const spent = spentByCategory.get(budget.category_id ?? '') ?? 0
        const amount = Number(budget.amount)
        const percent = amount > 0 ? (spent / amount) * 100 : 0
        const name =
          categories.find((category) => category.id === budget.category_id)?.name ?? 'Category'
        return { id: budget.id, name, spent, amount, percent, threshold: budget.threshold }
      })
      .sort((a, b) => b.percent - a.percent)
      .slice(0, 4)
  }, [budgets, month, spentByCategory, categories])

  const recent = transactions.slice(0, 6)

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={`${period.isFallback ? 'Monthly' : 'Paycheck'} period · ${periodLabel(period)}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard
          label="Net worth"
          value={money(netWorth)}
          compactValue={compactMoney(netWorth)}
          hint={`${accounts.length} account${accounts.length === 1 ? '' : 's'}`}
          icon={<Wallet className="h-4 w-4" />}
          emphasis
        />
        <StatCard
          label="Income this period"
          value={money(income)}
          compactValue={compactMoney(income)}
          tone="income"
          icon={<ArrowDownLeft className="h-4 w-4" />}
        />
        <StatCard
          label="Expenses this period"
          value={money(expense)}
          compactValue={compactMoney(expense)}
          tone="expense"
          icon={<ArrowUpRight className="h-4 w-4" />}
        />
        <StatCard
          label="Daily avg spent"
          value={money(dailyAverage)}
          compactValue={compactMoney(dailyAverage)}
          hint={`${elapsedDays} day${elapsedDays === 1 ? '' : 's'} so far`}
          icon={<CalendarDays className="h-4 w-4" />}
        />
        <StatCard
          label="Money left to save"
          value={money(moneyLeft.amount)}
          compactValue={compactMoney(moneyLeft.amount)}
          hint={
            showBalances
              ? `${formatCompact(moneyLeft.income)} income − ${formatCompact(moneyLeft.outsideBudgetExpense)} outside budget − ${formatCompact(moneyLeft.budgetTotal)} budgets`
              : undefined
          }
          icon={<PiggyBank className="h-4 w-4" />}
          tone={moneyLeft.amount < 0 ? 'expense' : 'income'}
          className="col-span-2 lg:col-span-1"
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 p-5 pb-0">
            <div>
              <CardTitle>Daily spending</CardTitle>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {periodLabel(period)}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-500" /> Spent
              </span>
            </div>
          </div>
          <CardContent>
            {isLoading ? (
              <div className="flex h-64 items-center justify-center">
                <Spinner className="h-6 w-6" />
              </div>
            ) : !hasCashflow ? (
              <div className="flex h-64 items-center justify-center">
                <p className="text-xs text-slate-400">No spending in this period yet.</p>
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailySpending} barGap={2}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                      interval={4}
                      stroke={axisColor}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      fontSize={12}
                      width={70}
                      stroke={axisColor}
                      tickFormatter={(value) => compactMoney(Number(value))}
                    />
                    <Tooltip
                      content={(props) => <DailySpendingTooltip {...props} money={money} />}
                      cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(148,163,184,0.1)' }}
                    />
                    <Bar dataKey="Expense" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Spending by category</CardTitle>
          </CardHeader>
          <CardContent>
            {spendingSlices.length === 0 ? (
              <div className="flex h-64 items-center justify-center">
                <p className="text-xs text-slate-400">No expenses this period.</p>
              </div>
            ) : (
              <div className="flex h-64 flex-col">
                <div className="relative h-40 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={spendingSlices}
                        dataKey="amount"
                        nameKey="name"
                        innerRadius={48}
                        outerRadius={70}
                        paddingAngle={3}
                        strokeWidth={0}
                        isAnimationActive={false}
                      >
                        {spendingSlices.map((slice) => (
                          <Cell key={slice.name} fill={slice.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => money(Number(value))}
                        contentStyle={tooltipStyle}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Spent
                    </span>
                    <span className="num text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {compactMoney(expense)}
                    </span>
                  </div>
                </div>
                <ul className="mt-2 min-h-0 flex-1 space-y-1.5 overflow-y-auto">
                  {spendingSlices.slice(0, 4).map((slice) => (
                    <li key={slice.name} className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="truncate text-slate-600 dark:text-slate-300">
                          {slice.name}
                        </span>
                      </span>
                      <span className="num shrink-0 font-medium text-slate-900 dark:text-slate-100">
                        {money(slice.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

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
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {budget.name}
                      </span>
                      <span className="num text-slate-500 dark:text-slate-400">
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
    </div>
  )
}
