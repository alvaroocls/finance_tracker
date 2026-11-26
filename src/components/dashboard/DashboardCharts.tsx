import { useState } from 'react'
import { format } from 'date-fns'
import { SlidersHorizontal } from 'lucide-react'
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
import { cn } from '../../lib/cn'
import { periodLabel, type PaycheckPeriod } from '../../lib/dates'
import type { Category } from '../../lib/types'

export type DailyCategorySlice = { id: string; name: string; color: string; amount: number }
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
  expenseCategories: Category[]
  excludedCategoryIds: string[]
  onToggleCategory: (id: string) => void
  onShowAllCategories: () => void
  onExcludeBills: () => void
  hasBillCategory: boolean
  onSelectDay?: (date: string) => void
  onSelectCategory?: (slice: DailyCategorySlice) => void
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
  expenseCategories,
  excludedCategoryIds,
  onToggleCategory,
  onShowAllCategories,
  onExcludeBills,
  hasBillCategory,
  onSelectDay,
  onSelectCategory,
}: DashboardChartsProps) {
  const [filterOpen, setFilterOpen] = useState(false)
  const excludedSet = new Set(excludedCategoryIds)
  const excludedNames = expenseCategories
    .filter((category) => excludedSet.has(category.id))
    .map((category) => category.name)
  const excludedLabel =
    excludedNames.length === 0
      ? null
      : excludedNames.length === 1
        ? `Excl. ${excludedNames[0]}`
        : `Excl. ${excludedNames.length} categories`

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
              {excludedLabel ? ` · ${excludedLabel}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span className="h-2 w-2 rounded-full bg-rose-500" /> Spent
            </span>
            {expenseCategories.length > 0 && (
              <button
                type="button"
                onClick={() => setFilterOpen((open) => !open)}
                aria-expanded={filterOpen}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors',
                  filterOpen || excludedNames.length > 0
                    ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10',
                )}
              >
                <SlidersHorizontal className="h-3 w-3" />
                Filter
                {excludedNames.length > 0 && (
                  <span className="rounded-full bg-blue-600 px-1.5 text-[10px] font-semibold text-white">
                    -{excludedNames.length}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>

        {filterOpen && expenseCategories.length > 0 && (
          <div className="mx-5 mt-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Tap categories to include or exclude from daily spending
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={excludedNames.length === 0}
                  onClick={onShowAllCategories}
                  className="cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-200/70 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-white/10"
                >
                  Show all
                </button>
                {hasBillCategory && (
                  <button
                    type="button"
                    onClick={onExcludeBills}
                    className="cursor-pointer rounded-md bg-slate-200/70 px-2 py-0.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-200 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/15"
                  >
                    Excl. bills
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {expenseCategories.map((category) => {
                const isExcluded = excludedSet.has(category.id)
                return (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={!isExcluded}
                    onClick={() => onToggleCategory(category.id)}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all',
                      isExcluded
                        ? 'border-slate-200/80 bg-transparent text-slate-400 line-through opacity-60 hover:opacity-90 dark:border-white/10 dark:text-slate-500'
                        : 'border-slate-200 bg-white text-slate-700 shadow-2xs hover:border-slate-300 dark:border-white/15 dark:bg-white/10 dark:text-slate-200',
                    )}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: category.color }}
                    />
                    {category.name}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <CardContent>
          {isLoading ? (
            <div className="flex h-64 items-center justify-center">
              <Spinner className="h-6 w-6" />
            </div>
          ) : !hasCashflow ? (
            <div className="flex h-64 items-center justify-center">
              <p className="text-xs text-slate-400">
                {excludedNames.length > 0
                  ? 'No spending for the selected categories.'
                  : 'No spending in this period yet.'}
              </p>
            </div>
          ) : (
            <div className={cn('h-64 w-full', onSelectDay && 'cursor-pointer')}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dailySpending}
                  barGap={2}
                  onClick={(state) => {
                    if (!onSelectDay || state.activeTooltipIndex == null) return
                    const idx = Number(state.activeTooltipIndex)
                    if (!Number.isInteger(idx)) return
                    const point = dailySpending[idx]
                    if (point && point.Expense > 0) {
                      onSelectDay(point.date)
                    }
                  }}
                >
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
                    width={56}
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
                    cursor={onSelectDay ? 'pointer' : undefined}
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
                      className={onSelectCategory ? 'cursor-pointer' : undefined}
                      onClick={(_, index) => {
                        const slice = spendingSlices[index]
                        if (slice) onSelectCategory?.(slice)
                      }}
                    >
                      {spendingSlices.map((slice) => (
                        <Cell
                          key={slice.id}
                          fill={slice.color}
                          cursor={onSelectCategory ? 'pointer' : undefined}
                        />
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
              <ul className="mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto">
                {spendingSlices.map((slice) => (
                  <li key={slice.id}>
                    <button
                      type="button"
                      onClick={() => onSelectCategory?.(slice)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-xs transition-colors hover:bg-slate-100/80 dark:hover:bg-white/5"
                    >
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
                    </button>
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
