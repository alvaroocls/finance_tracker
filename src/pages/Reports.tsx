import { lazy, Suspense, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
} from 'recharts'
import { ArrowDownLeft, ArrowUpRight, Download, Scale } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import { PageHeader } from '../components/ui/PageHeader'
import { Select } from '../components/ui/Select'
import { Spinner } from '../components/ui/Spinner'
import { StatCard } from '../components/ui/StatCard'
import { useTheme } from '../context/ThemeContext'
import { usePaycheckPeriods } from '../hooks/usePaycheckPeriods'
import { useTransactions } from '../hooks/useTransactions'
import { downloadCSV } from '../lib/csv'
import { periodKey, periodLabel, shortPeriodLabel } from '../lib/dates'
import { formatCompact, formatIDR } from '../lib/money'

const RANGE_OPTIONS = [3, 6, 12]

const ChartDetailModal = lazy(() =>
  import('../components/dashboard/ChartDetailModal').then((m) => ({
    default: m.ChartDetailModal,
  })),
)

export function Reports() {
  const navigate = useNavigate()
  const { theme } = useTheme()
  const [rangeCount, setRangeCount] = useState(6)
  const [selectedFocus, setSelectedFocus] = useState('')
  const [summaryDetail, setSummaryDetail] = useState<'income' | 'expense' | null>(null)
  const { periods, currentKey, resolve, isReady: periodsReady } = usePaycheckPeriods()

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

  const visibleKeys = useMemo(
    () => periods.slice(-rangeCount).map(periodKey),
    [periods, rangeCount],
  )
  const visible = useMemo(() => visibleKeys.map(resolve), [visibleKeys, resolve])
  const fallbackPeriod = resolve(currentKey)
  const focusKeyValue =
    selectedFocus && visibleKeys.includes(selectedFocus)
      ? selectedFocus
      : (visibleKeys[visibleKeys.length - 1] ?? currentKey)
  const focusPeriod = resolve(focusKeyValue)

  const rangeStart = visible[0]?.start ?? fallbackPeriod.start
  const rangeEnd = visible[visible.length - 1]?.end ?? fallbackPeriod.end

  const { data: transactions = [], isLoading: transactionsLoading } = useTransactions(
    {
      from: rangeStart,
      to: rangeEnd,
    },
    { enabled: periodsReady, keepPrevious: true },
  )
  const isLoading = !periodsReady || transactionsLoading

  const periodRows = useMemo(
    () =>
      visible.map((period) => {
        const rows = transactions.filter(
          (transaction) => transaction.date >= period.start && transaction.date <= period.end,
        )
        const income = rows
          .filter((transaction) => transaction.type === 'income')
          .reduce((sum, transaction) => sum + Number(transaction.amount), 0)
        const expense = rows
          .filter((transaction) => transaction.type === 'expense')
          .reduce((sum, transaction) => sum + Number(transaction.amount), 0)
        return {
          key: periodKey(period),
          period,
          label: shortPeriodLabel(period),
          Income: income,
          Expense: expense,
          Net: income - expense,
        }
      }),
    [visible, transactions],
  )

  const hasCashflow = periodRows.some((row) => row.Income > 0 || row.Expense > 0)

  const totals = useMemo(
    () =>
      periodRows.reduce(
        (acc, row) => ({
          income: acc.income + row.Income,
          expense: acc.expense + row.Expense,
          net: acc.net + row.Net,
        }),
        { income: 0, expense: 0, net: 0 },
      ),
    [periodRows],
  )

  const categorySlices = useMemo(() => {
    const focusTransactions = transactions.filter(
      (transaction) =>
        transaction.date >= focusPeriod.start && transaction.date <= focusPeriod.end,
    )
    const map = new Map<string, { name: string; color: string; amount: number }>()
    for (const transaction of focusTransactions) {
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
  }, [transactions, focusPeriod.start, focusPeriod.end])

  const focusTotal = categorySlices.reduce((sum, slice) => sum + slice.amount, 0)

  const summaryTransactions = useMemo(
    () =>
      summaryDetail
        ? transactions.filter((transaction) => transaction.type === summaryDetail)
        : [],
    [summaryDetail, transactions],
  )

  const handleExport = () => {
    const rows: (string | number)[][] = [
      ['Date', 'Type', 'Category', 'Account', 'Destination', 'Note', 'Amount'],
      ...transactions.map((transaction) => [
        transaction.date,
        transaction.type,
        transaction.category?.name ?? '',
        transaction.account?.name ?? '',
        transaction.transfer_account?.name ?? '',
        transaction.note ?? '',
        Number(transaction.amount),
      ]),
    ]
    const first = visibleKeys[0] ?? currentKey
    const last = visibleKeys[visibleKeys.length - 1] ?? currentKey
    downloadCSV(`finance-${first}_to_${last}.csv`, rows)
  }

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Understand your income, spending and trends over time."
        action={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <Select
              value={rangeCount}
              onChange={(event) => setRangeCount(Number(event.target.value))}
              className="h-9 min-w-0 flex-1 sm:w-52 sm:flex-none"
              aria-label="Date range"
            >
              {RANGE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  Last {option} pay periods
                </option>
              ))}
            </Select>
            <Button variant="outline" onClick={handleExport} disabled={transactions.length === 0}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
          </div>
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
          label="Net"
          value={formatIDR(totals.net)}
          icon={<Scale className="h-4 w-4" />}
          className="col-span-2 md:col-span-1"
        />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner className="h-6 w-6" />
        </div>
      ) : (
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2 p-5 pb-0">
              <CardTitle>Income vs expense</CardTitle>
              <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" /> Income
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-500" /> Expense
                </span>
              </div>
            </div>
            <CardContent>
              {!hasCashflow ? (
                <div className="flex h-72 items-center justify-center">
                  <p className="text-xs text-slate-400">No activity in this range yet.</p>
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={periodRows} barGap={6}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                      <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        fontSize={12}
                        stroke={axisColor}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        fontSize={12}
                        width={70}
                        stroke={axisColor}
                        tickFormatter={(value) => formatCompact(Number(value))}
                      />
                      <Tooltip
                        formatter={(value) => formatIDR(Number(value))}
                        labelFormatter={(_, payload) => {
                          const period = payload?.[0]?.payload?.period as
                            | { start: string; end: string; isFallback: boolean }
                            | undefined
                          return period ? periodLabel(period) : ''
                        }}
                        contentStyle={tooltipStyle}
                        cursor={{
                          fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(148,163,184,0.1)',
                        }}
                      />
                      <Bar dataKey="Income" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                      <Bar dataKey="Expense" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Spending breakdown</CardTitle>
              </CardHeader>
              <CardContent>
                <Select
                  value={focusKeyValue}
                  onChange={(event) => setSelectedFocus(event.target.value)}
                  className="mb-4 h-9 w-full sm:w-64"
                  aria-label="Pay period to break down"
                >
                  {visibleKeys.map((key) => (
                    <option key={key} value={key}>
                      {periodLabel(resolve(key))}
                    </option>
                  ))}
                </Select>
                {categorySlices.length === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-400">
                    No expenses in this period.
                  </p>
                ) : (
                  <div className="flex flex-col">
                    <div className="relative h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={categorySlices}
                            dataKey="amount"
                            nameKey="name"
                            innerRadius={62}
                            outerRadius={92}
                            paddingAngle={3}
                            strokeWidth={0}
                            isAnimationActive={false}
                          >
                            {categorySlices.map((slice) => (
                              <Cell key={slice.name} fill={slice.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(value) => formatIDR(Number(value))}
                            contentStyle={tooltipStyle}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Spent
                        </span>
                        <span className="num text-base font-semibold text-slate-900 dark:text-slate-100">
                          {formatCompact(focusTotal)}
                        </span>
                      </div>
                    </div>
                    <ul className="mt-2 space-y-2">
                      {categorySlices.slice(0, 5).map((slice) => (
                        <li
                          key={slice.name}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: slice.color }}
                            />
                            <span className="truncate text-slate-600 dark:text-slate-300">
                              {slice.name}
                            </span>
                          </span>
                          <span className="num shrink-0 font-medium text-slate-900 dark:text-slate-100">
                            {formatIDR(slice.amount)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle>Pay period summary</CardTitle>
              </CardHeader>
              <CardContent className="mt-4 p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm">
                    <thead>
                      <tr className="border-y border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wider text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
                        <th className="px-3 py-2.5 text-left font-semibold sm:px-5">Period</th>
                        <th className="px-3 py-2.5 text-right font-semibold sm:px-5">Income</th>
                        <th className="px-3 py-2.5 text-right font-semibold sm:px-5">Expense</th>
                        <th className="px-3 py-2.5 text-right font-semibold sm:px-5">Net</th>
                      </tr>
                    </thead>
                    <tbody>
                      {periodRows.map((row) => (
                        <tr
                          key={row.key}
                          className="border-b border-slate-100/70 transition-colors last:border-0 hover:bg-slate-50/70 dark:border-white/5 dark:hover:bg-white/5"
                        >
                          <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-700 dark:text-slate-200 sm:px-5 sm:py-3">
                            {periodLabel(row.period)}
                          </td>
                          <td className="num whitespace-nowrap px-3 py-2.5 text-right text-emerald-600 dark:text-emerald-400 sm:px-5 sm:py-3">
                            {formatIDR(row.Income)}
                          </td>
                          <td className="num whitespace-nowrap px-3 py-2.5 text-right text-rose-600 dark:text-rose-400 sm:px-5 sm:py-3">
                            {formatIDR(row.Expense)}
                          </td>
                          <td className="num whitespace-nowrap px-3 py-2.5 text-right font-semibold text-slate-900 dark:text-slate-100 sm:px-5 sm:py-3">
                            {formatIDR(row.Net)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {summaryDetail && (
        <Suspense fallback={null}>
          <ChartDetailModal
            open={Boolean(summaryDetail)}
            onClose={() => setSummaryDetail(null)}
            selection={{ kind: summaryDetail }}
            transactions={summaryTransactions}
            period={{ start: rangeStart, end: rangeEnd, isFallback: false }}
            money={formatIDR}
            onOpenTransactions={() => {
              setSummaryDetail(null)
              navigate('/transactions')
            }}
          />
        </Suspense>
      )}
    </div>
  )
}
