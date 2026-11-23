import { format } from 'date-fns'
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
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card'
import { Spinner } from '../ui/Spinner'
import { periodLabel, type PaycheckPeriod } from '../../lib/dates'

export type DailyCategorySlice = { name: string; color: string; amount: number }
export type DailySpendingPoint = {
  date: string
  label: string
  Expense: number
  categories: DailyCategorySlice[]
}
export type MoneyFormatter = (value: number | string) => string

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

interface DashboardChartsProps {
  dailySpending: DailySpendingPoint[]
  hasCashflow: boolean
  spendingSlices: DailyCategorySlice[]
  expense: number
  period: PaycheckPeriod
  isLoading: boolean
  isDark: boolean
  money: MoneyFormatter
  compactMoney: MoneyFormatter
}

export function DashboardCharts({
  dailySpending,
  hasCashflow,
  spendingSlices,
  expense,
  period,
  isLoading,
  isDark,
  money,
  compactMoney,
}: DashboardChartsProps) {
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

  return (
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
                  <Bar
                    dataKey="Expense"
                    fill="#f43f5e"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={16}
                    isAnimationActive={false}
                  />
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
  )
}
