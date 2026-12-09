import { memo, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { BarChart3, CalendarDays, ChevronRight, SlidersHorizontal } from 'lucide-react'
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
import { Card, CardContent, CardTitle } from '../ui/Card'
import { Spinner } from '../ui/Spinner'
import { SpendingCalendar } from '../transactions/SpendingCalendar'
import { getCategoryIcon } from '../../lib/categoryIcons'
import { cn } from '../../lib/cn'
import { periodLabel, type PaycheckPeriod } from '../../lib/dates'
import type { Category, TransactionWithRelations } from '../../lib/types'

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
    <div className="min-w-[12rem] rounded-2xl border border-slate-200/80 bg-white/95 p-3 text-xs shadow-xl dark:border-white/10 dark:bg-[#141720]/95">
      <p className="font-semibold text-slate-950 dark:text-slate-100">
        {format(new Date(`${point.date}T00:00:00`), 'd MMM yyyy')}
      </p>
      <div className="mt-1 flex items-center justify-between gap-4 text-slate-500 dark:text-slate-400">
        <span>Total</span>
        <span className="num font-semibold text-slate-950 dark:text-slate-100">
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
            <span className="num shrink-0 font-medium text-slate-950 dark:text-slate-100">
              {money(category.amount)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

interface SpendingDonutCardProps {
  spendingSlices: DailyCategorySlice[]
  expense: number
  isDark: boolean
  money: MoneyFormatter
  compactMoney: MoneyFormatter
  onSelectCategory?: (slice: DailyCategorySlice) => void
}

export const SpendingDonutCard = memo(function SpendingDonutCard({
  spendingSlices,
  expense,
  isDark,
  money,
  compactMoney,
  onSelectCategory,
}: SpendingDonutCardProps) {
  const topSlice = spendingSlices[0] ?? null
  const TopIcon = topSlice ? getCategoryIcon(topSlice.name, 'expense') : null

  const tooltipStyle = useMemo(
    () => ({
      borderRadius: 16,
      border: `1px solid ${isDark ? 'rgba(255,255,255,0.1)' : 'rgba(148,163,184,0.2)'}`,
      background: isDark ? 'rgba(20,23,32,0.96)' : 'rgba(255,255,255,0.98)',
      boxShadow: '0 16px 40px -16px rgba(15,23,42,0.3)',
      fontSize: 12,
      color: isDark ? '#e2e8f0' : '#0f172a',
    }),
    [isDark],
  )

  return (
    <div className="flex h-full flex-col gap-3">
      <Card className="flex flex-1 flex-col justify-between p-5">
        {spendingSlices.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center text-center">
            <div className="flex h-36 w-36 items-center justify-center rounded-full border-[14px] border-slate-100 dark:border-white/[0.06]">
              <div>
                <p className="text-xs font-medium text-slate-400">Total</p>
                <p className="num mt-0.5 font-display text-xl font-bold text-slate-950 dark:text-white">
                  {compactMoney(0)}
                </p>
              </div>
            </div>
            <p className="mt-4 text-xs text-slate-400">No expenses this period.</p>
          </div>
        ) : (
          <>
            <div className="relative mx-auto h-52 w-full max-w-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={spendingSlices}
                    dataKey="amount"
                    nameKey="name"
                    innerRadius={64}
                    outerRadius={92}
                    paddingAngle={6}
                    cornerRadius={10}
                    stroke="none"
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
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                  Total
                </span>
                <span className="num mt-0.5 font-display text-[26px] font-extrabold leading-none tracking-tight text-slate-950 dark:text-white">
                  {compactMoney(expense)}
                </span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              {spendingSlices.slice(0, 8).map((slice) => (
                <button
                  key={slice.id}
                  type="button"
                  onClick={() => onSelectCategory?.(slice)}
                  style={{
                    backgroundColor: isDark ? `${slice.color}24` : `${slice.color}22`,
                    color: isDark
                      ? slice.color
                      : `color-mix(in srgb, ${slice.color} 78%, #0f172a)`,
                  }}
                  className="cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-transform hover:scale-[1.03] active:scale-95"
                >
                  {slice.name}
                </button>
              ))}
            </div>
          </>
        )}
      </Card>

      {topSlice && TopIcon && (
        <button
          type="button"
          onClick={() => onSelectCategory?.(topSlice)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[20px] border border-slate-900/[0.04] bg-white px-4 py-3 text-left shadow-soft transition-colors hover:bg-slate-50/90 dark:border-white/[0.07] dark:bg-[#141720] dark:hover:bg-white/[0.04]"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: `${topSlice.color}1e`, color: topSlice.color }}
            >
              <TopIcon className="h-3.5 w-3.5" />
            </span>
            <span className="truncate text-sm font-semibold text-slate-950 dark:text-slate-100">
              {topSlice.name}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            <span className="num text-sm font-bold text-slate-950 dark:text-white">
              {money(topSlice.amount)}
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          </span>
        </button>
      )}
    </div>
  )
})

interface DailySpendingCardProps {
  dailySpending: DailySpendingPoint[]
  hasCashflow: boolean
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
  periodTransactions?: TransactionWithRelations[]
  hideAmount?: boolean
}

export const DailySpendingCard = memo(function DailySpendingCard({
  dailySpending,
  hasCashflow,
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
  periodTransactions,
  hideAmount = false,
}: DailySpendingCardProps) {
  const [filterOpen, setFilterOpen] = useState(false)
  const [chartView, setChartView] = useState<'bars' | 'calendar'>('calendar')
  const excludedSet = useMemo(() => new Set(excludedCategoryIds), [excludedCategoryIds])
  const excludedNames = expenseCategories
    .filter((category) => excludedSet.has(category.id))
    .map((category) => category.name)
  const excludedLabel =
    excludedNames.length === 0
      ? null
      : excludedNames.length === 1
        ? `Excl. ${excludedNames[0]}`
        : `Excl. ${excludedNames.length} categories`

  const filteredCalendarTransactions = useMemo(
    () =>
      (periodTransactions ?? []).filter(
        (tx) => !(tx.type === 'expense' && tx.category_id && excludedSet.has(tx.category_id)),
      ),
    [periodTransactions, excludedSet],
  )

  const gridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(100, 116, 139, 0.12)'
  const axisColor = isDark ? '#94a3b8' : '#64748b'

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 p-5 pb-0">
        <div>
          <CardTitle>Daily spending</CardTitle>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {periodLabel(period)}
            {excludedLabel ? ` · ${excludedLabel}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {chartView === 'bars' && (
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span className="h-2 w-2 rounded-full bg-rose-500" /> Spent
            </span>
          )}
          {periodTransactions && (
            <div className="inline-flex items-center gap-0.5 rounded-full bg-slate-100/90 p-0.5 dark:bg-white/10">
              <button
                type="button"
                onClick={() => setChartView('calendar')}
                aria-label="Calendar heatmap view"
                aria-pressed={chartView === 'calendar'}
                title="Calendar heatmap"
                className={cn(
                  'flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-colors',
                  chartView === 'calendar'
                    ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
                )}
              >
                <CalendarDays className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setChartView('bars')}
                aria-label="Bar chart view"
                aria-pressed={chartView === 'bars'}
                title="Bar chart"
                className={cn(
                  'flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-colors',
                  chartView === 'bars'
                    ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
                )}
              >
                <BarChart3 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {expenseCategories.length > 0 && (
            <button
              type="button"
              onClick={() => setFilterOpen((open) => !open)}
              aria-expanded={filterOpen}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors',
                filterOpen || excludedNames.length > 0
                  ? 'border-slate-900 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                  : 'border-slate-200/80 bg-slate-100/80 text-slate-700 hover:bg-slate-200/70 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10',
              )}
            >
              <SlidersHorizontal className="h-3 w-3" />
              Filter
              {excludedNames.length > 0 && (
                <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                  -{excludedNames.length}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {filterOpen && expenseCategories.length > 0 && (
        <div className="mx-5 mt-3 rounded-2xl border border-slate-200/70 bg-slate-50/90 p-3 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Tap categories to include or exclude from daily spending
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={excludedNames.length === 0}
                onClick={onShowAllCategories}
                className="cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-200/70 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-white/10"
              >
                Show all
              </button>
              {hasBillCategory && (
                <button
                  type="button"
                  onClick={onExcludeBills}
                  className="cursor-pointer rounded-full bg-slate-200/70 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-200 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/15"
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
                  style={
                    isExcluded
                      ? undefined
                      : {
                          backgroundColor: `${category.color}20`,
                          color: isDark
                            ? category.color
                            : `color-mix(in srgb, ${category.color} 78%, #0f172a)`,
                        }
                  }
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                    isExcluded &&
                      'border border-slate-200/80 bg-transparent text-slate-400 line-through opacity-60 hover:opacity-90 dark:border-white/10 dark:text-slate-500',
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
          <div className="flex h-60 items-center justify-center">
            <Spinner className="h-6 w-6" />
          </div>
        ) : chartView === 'calendar' && periodTransactions ? (
          <SpendingCalendar
            period={period}
            transactions={filteredCalendarTransactions}
            hideAmount={hideAmount}
            embedded
          />
        ) : !hasCashflow ? (
          <div className="flex h-60 items-center justify-center">
            <p className="text-xs text-slate-400">
              {excludedNames.length > 0
                ? 'No spending for the selected categories.'
                : 'No spending in this period yet.'}
            </p>
          </div>
        ) : (
          <div className={cn('h-60 w-full', onSelectDay && 'cursor-pointer')}>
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
                  radius={[8, 8, 8, 8]}
                  maxBarSize={14}
                  cursor={onSelectDay ? 'pointer' : undefined}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  )
})
