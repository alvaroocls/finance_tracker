import { memo, useId, useMemo, useState } from 'react'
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
  Sector,
  Tooltip,
  XAxis,
  YAxis,
  type PieLabelRenderProps,
  type PieSectorShapeProps,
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

function mixHex(hex: string, targetHex: string, ratio: number): string {
  const clean = /^#([0-9a-f]{6})$/i
  const a = hex.trim().match(clean)
  const b = targetHex.trim().match(clean)
  if (!a || !b) return hex
  const t = Math.min(1, Math.max(0, ratio))
  const parse = (s: string) => [
    Number.parseInt(s.slice(0, 2), 16),
    Number.parseInt(s.slice(2, 4), 16),
    Number.parseInt(s.slice(4, 6), 16),
  ]
  const [r1, g1, b1] = parse(a[1])
  const [r2, g2, b2] = parse(b[1])
  const toHex = (n: number) => Math.round(n).toString(16).padStart(2, '0')
  return `#${toHex(r1 + (r2 - r1) * t)}${toHex(g1 + (g2 - g1) * t)}${toHex(b1 + (b2 - b1) * t)}`
}

function SpendingPieTooltip({
  active,
  payload,
  total,
  money,
}: {
  active?: boolean
  payload?: TooltipPayload
  total: number
  money: MoneyFormatter
}) {
  if (!active || !payload || payload.length === 0) return null
  const slice = payload[0]?.payload as DailyCategorySlice | undefined
  if (!slice) return null
  const pct = total > 0 ? Math.round((slice.amount / total) * 100) : 0

  return (
    <div className="min-w-[10.5rem] rounded-2xl border border-slate-200/80 bg-white/95 px-3 py-2.5 text-xs shadow-xl backdrop-blur-sm dark:border-white/10 dark:bg-[#141720]/95">
      <div className="flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: slice.color }}
        />
        <span className="min-w-0 flex-1 truncate font-semibold text-slate-950 dark:text-slate-100">
          {slice.name}
        </span>
        <span className="num shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">
          {pct}%
        </span>
      </div>
      <p className="num mt-1.5 font-display text-sm font-bold text-slate-950 dark:text-white">
        {money(slice.amount)}
      </p>
    </div>
  )
}

interface SpendingDonutCardProps {
  spendingSlices: DailyCategorySlice[]
  expense: number
  isDark: boolean
  money: MoneyFormatter
  onSelectCategory?: (slice: DailyCategorySlice) => void
}

export const SpendingDonutCard = memo(function SpendingDonutCard({
  spendingSlices,
  expense,
  isDark,
  money,
  onSelectCategory,
}: SpendingDonutCardProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const rawId = useId()
  const gradientPrefix = useMemo(
    () => `pie-grad-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`,
    [rawId],
  )

  const safeActiveIndex =
    activeIndex !== null && activeIndex < spendingSlices.length ? activeIndex : null
  const activeSlice = safeActiveIndex !== null ? spendingSlices[safeActiveIndex] : null
  const activePercent =
    activeSlice && expense > 0 ? Math.round((activeSlice.amount / expense) * 100) : 0

  const topSlice = spendingSlices[0] ?? null
  const topPercent =
    topSlice && expense > 0 ? Math.round((topSlice.amount / expense) * 100) : 0
  const TopIcon = topSlice ? getCategoryIcon(topSlice.name, 'expense') : null
  const sliceStroke = isDark ? '#151824' : '#fafbff'
  const isMultiSlice = spendingSlices.length > 1

  const renderSector = (props: PieSectorShapeProps) => {
    const isHighlighted = safeActiveIndex === props.index
    const isDimmed = safeActiveIndex !== null && !isHighlighted
    const baseOuter = Number(props.outerRadius ?? 100)

    return (
      <Sector
        cx={props.cx}
        cy={props.cy}
        innerRadius={0}
        outerRadius={isHighlighted ? baseOuter + 6 : baseOuter}
        startAngle={props.startAngle}
        endAngle={props.endAngle}
        cornerRadius={isMultiSlice ? 14 : 0}
        fill={`url(#${gradientPrefix}-${props.index})`}
        fillOpacity={isDimmed ? 0.38 : 1}
        stroke={sliceStroke}
        strokeWidth={isMultiSlice ? 2.5 : 0}
        strokeLinejoin="round"
        style={{
          cursor: onSelectCategory ? 'pointer' : undefined,
          transition: 'all 180ms ease-out',
        }}
      />
    )
  }

  const renderPercentLabel = (props: PieLabelRenderProps) => {
    const percent = Number(props.percent ?? 0)
    if (percent < 0.1) return null
    const cx = Number(props.cx ?? 0)
    const cy = Number(props.cy ?? 0)
    const outerRadius = Number(props.outerRadius ?? 100)
    const midAngle = Number(props.midAngle ?? 0)
    const rad = Math.PI / 180
    const radius = outerRadius * 0.6
    const x = cx + radius * Math.cos(-midAngle * rad)
    const y = cy + radius * Math.sin(-midAngle * rad)
    const isDimmed = safeActiveIndex !== null && safeActiveIndex !== props.index

    return (
      <text
        x={x}
        y={y}
        fill="#ffffff"
        textAnchor="middle"
        dominantBaseline="central"
        className="pointer-events-none select-none text-xs font-bold"
        style={{
          opacity: isDimmed ? 0.35 : 1,
          filter: 'drop-shadow(0 1px 2px rgba(15,23,42,0.45))',
          transition: 'opacity 180ms ease-out',
        }}
      >
        {`${Math.round(percent * 100)}%`}
      </text>
    )
  }

  return (
    <div className="flex h-full flex-col gap-3">
      <Card
        className="flex flex-1 flex-col border-indigo-200/50 bg-gradient-to-br from-[#f5f7ff] via-[#fafbff] to-[#f1f4fc] p-5 dark:border-indigo-400/[0.13] dark:from-[#171b2b] dark:via-[#151824] dark:to-[#131622]"
        onMouseLeave={() => setActiveIndex(null)}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">Spending</p>
          {spendingSlices.length > 0 && (
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
              {spendingSlices.length}{' '}
              {spendingSlices.length === 1 ? 'category' : 'categories'}
            </span>
          )}
        </div>

        {spendingSlices.length === 0 ? (
          <div className="flex min-h-[260px] flex-1 flex-col items-center justify-center text-center">
            <div className="h-44 w-44 rounded-full bg-gradient-to-br from-slate-100 to-slate-200/70 shadow-inner dark:from-white/[0.08] dark:to-white/[0.03] lg:h-52 lg:w-52" />
            <div className="mt-4">
              <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                Total spent
              </p>
              <p className="num mt-0.5 font-display text-2xl font-extrabold leading-tight tracking-tight text-slate-950 dark:text-white">
                {money(0)}
              </p>
            </div>
            <p className="mt-2 text-xs text-slate-400">No expenses this period.</p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-5 py-2">
            <div className="flex w-full flex-col items-center">
              <div
                className="mx-auto h-60 w-full max-w-[260px] drop-shadow-[0_10px_22px_rgba(15,23,42,0.10)] dark:drop-shadow-[0_12px_26px_rgba(0,0,0,0.42)] lg:h-72 lg:max-w-[320px]"
                onMouseLeave={() => setActiveIndex(null)}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <defs>
                      {spendingSlices.map((slice, index) => (
                        <linearGradient
                          key={slice.id}
                          id={`${gradientPrefix}-${index}`}
                          x1="0"
                          y1="0"
                          x2="1"
                          y2="1"
                        >
                          <stop offset="0%" stopColor={mixHex(slice.color, '#ffffff', 0.28)} />
                          <stop offset="60%" stopColor={slice.color} />
                          <stop offset="100%" stopColor={mixHex(slice.color, '#0f172a', 0.08)} />
                        </linearGradient>
                      ))}
                    </defs>
                    <Pie
                      data={spendingSlices}
                      dataKey="amount"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={0}
                      outerRadius="86%"
                      paddingAngle={isMultiSlice ? 2 : 0}
                      cornerRadius={isMultiSlice ? 14 : 0}
                      startAngle={90}
                      endAngle={-270}
                      stroke={sliceStroke}
                      strokeWidth={isMultiSlice ? 2.5 : 0}
                      shape={renderSector}
                      labelLine={false}
                      label={renderPercentLabel}
                      isAnimationActive={false}
                      onMouseEnter={(_, index) => setActiveIndex(index)}
                      onMouseLeave={() => setActiveIndex(null)}
                      className={onSelectCategory ? 'cursor-pointer' : undefined}
                      onClick={(_, index) => {
                        const slice = spendingSlices[index]
                        if (slice) onSelectCategory?.(slice)
                      }}
                    >
                      {spendingSlices.map((slice, index) => (
                        <Cell
                          key={slice.id}
                          fill={`url(#${gradientPrefix}-${index})`}
                          cursor={onSelectCategory ? 'pointer' : undefined}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      content={(props) => (
                        <SpendingPieTooltip
                          active={props.active}
                          payload={props.payload}
                          total={expense}
                          money={money}
                        />
                      )}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-2 flex min-h-[52px] max-w-full flex-col items-center justify-center text-center">
                {activeSlice ? (
                  <>
                    <span className="inline-flex max-w-full items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: activeSlice.color }}
                      />
                      <span className="truncate">{activeSlice.name}</span>
                      <span className="num shrink-0 font-semibold text-slate-400 dark:text-slate-500">
                        · {activePercent}%
                      </span>
                    </span>
                    <span
                      title={money(activeSlice.amount)}
                      className="num mt-0.5 max-w-full truncate font-display text-2xl font-extrabold leading-tight tracking-tight text-slate-950 dark:text-white"
                    >
                      {money(activeSlice.amount)}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                      Total spent
                    </span>
                    <span
                      title={money(expense)}
                      className="num mt-0.5 max-w-full truncate font-display text-2xl font-extrabold leading-tight tracking-tight text-slate-950 dark:text-white"
                    >
                      {money(expense)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {spendingSlices.slice(0, 8).map((slice, index) => {
                const pct = expense > 0 ? Math.round((slice.amount / expense) * 100) : 0
                const isActive = safeActiveIndex === index
                return (
                  <button
                    key={slice.id}
                    type="button"
                    onClick={() => onSelectCategory?.(slice)}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseLeave={() => setActiveIndex(null)}
                    onFocus={() => setActiveIndex(index)}
                    onBlur={() => setActiveIndex(null)}
                    style={{
                      backgroundColor: isDark
                        ? `${slice.color}${isActive ? '38' : '22'}`
                        : `${slice.color}${isActive ? '32' : '1d'}`,
                      color: isDark
                        ? slice.color
                        : `color-mix(in srgb, ${slice.color} 78%, #0f172a)`,
                      boxShadow: isActive ? `0 0 0 1.5px ${slice.color}80` : undefined,
                    }}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-all duration-150 active:scale-95',
                      isActive ? 'scale-[1.04]' : 'hover:scale-[1.03]',
                    )}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span>{slice.name}</span>
                    <span className="num text-[11px] font-medium opacity-70">{pct}%</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </Card>

      {topSlice && TopIcon && (
        <button
          type="button"
          onClick={() => onSelectCategory?.(topSlice)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[20px] border border-violet-200/55 bg-gradient-to-r from-[#f3f0ff] via-[#f9f7ff] to-[#fdfcff] px-4 py-3 text-left shadow-soft transition-colors hover:from-[#ece7ff] hover:to-[#f6f3ff] dark:border-violet-400/[0.14] dark:from-[#1b182a] dark:via-[#171625] dark:to-[#151722] dark:hover:from-[#211d34] dark:hover:to-[#1a1c2a]"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: `${topSlice.color}1e`, color: topSlice.color }}
            >
              <TopIcon className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                Top category · {topPercent}%
              </span>
              <span className="block truncate text-sm font-semibold text-slate-950 dark:text-slate-100">
                {topSlice.name}
              </span>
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
    <Card className="border-slate-200/70 bg-gradient-to-br from-[#f7f9fc] via-[#ffffff] to-[#f2f6fb] dark:border-slate-400/[0.12] dark:from-[#151924] dark:via-[#141720] dark:to-[#121925]">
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
