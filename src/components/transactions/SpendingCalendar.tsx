import { memo, useMemo, useState } from 'react'
import {
  eachDayOfInterval,
  endOfWeek,
  format,
  isSameMonth,
  startOfWeek,
} from 'date-fns'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Flame,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Modal } from '../ui/Modal'
import { TransactionItem } from './TransactionItem'
import { useIsMobile } from '../../hooks/useIsMobile'
import { getCategoryIcon } from '../../lib/categoryIcons'
import { cn } from '../../lib/cn'
import { isoDate, periodLabel, todayISO, type PaycheckPeriod } from '../../lib/dates'
import { formatCompact, formatIDR } from '../../lib/money'
import type { TransactionWithRelations } from '../../lib/types'

interface SpendingCalendarProps {
  period: PaycheckPeriod
  transactions: TransactionWithRelations[]
  hideAmount?: boolean
  embedded?: boolean
  onEdit?: (transaction: TransactionWithRelations) => void
  onDelete?: (transaction: TransactionWithRelations) => void
  onSelectDay?: (date: string) => void
}

interface CategoryVisualSummary {
  key: string
  color: string
  Icon: LucideIcon
  name: string
  isExpense: boolean
  total: number
}

interface DaySummary {
  items: TransactionWithRelations[]
  expense: number
  income: number
  net: number
  uniqueCategories: CategoryVisualSummary[]
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const HIDDEN_AMOUNT = '••••••'

const HEATMAP_CLASSES = [
  'bg-slate-100/75 dark:bg-white/[0.04]',
  'bg-rose-500/[0.11] dark:bg-rose-500/[0.16]',
  'bg-rose-500/[0.22] dark:bg-rose-500/[0.28]',
  'bg-rose-500/[0.36] dark:bg-rose-500/[0.44]',
  'bg-rose-500/[0.52] dark:bg-rose-500/[0.62] ring-1 ring-inset ring-rose-500/30',
] as const

function heatmapLevel(expense: number, maxExpense: number): 0 | 1 | 2 | 3 | 4 {
  if (expense <= 0 || maxExpense <= 0) return 0
  const ratio = expense / maxExpense
  if (ratio <= 0.25) return 1
  if (ratio <= 0.5) return 2
  if (ratio <= 0.75) return 3
  return 4
}

function contrastIconColor(hex: string): string {
  const clean = hex.trim().replace(/^#/, '')
  const normalized =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean
  if (!/^[0-9a-f]{6}$/i.test(normalized)) return '#ffffff'
  const r = Number.parseInt(normalized.slice(0, 2), 16)
  const g = Number.parseInt(normalized.slice(2, 4), 16)
  const b = Number.parseInt(normalized.slice(4, 6), 16)
  const yiq = (r * 299 + g * 587 + b * 114) / 1000
  return yiq >= 185 ? '#0f172a' : '#ffffff'
}

function transactionVisual(tx: TransactionWithRelations): {
  color: string
  Icon: LucideIcon
  label: string
  categoryName: string
} {
  const note = tx.note?.trim()
  if (tx.type === 'transfer') {
    return {
      color: '#2563eb',
      Icon: ArrowLeftRight,
      label: note || 'Transfer',
      categoryName: 'Transfer',
    }
  }
  if (tx.category) {
    return {
      color: tx.category.color || '#64748b',
      Icon: getCategoryIcon(tx.category.name, tx.type === 'income' ? 'income' : 'expense'),
      label: note || tx.category.name,
      categoryName: tx.category.name,
    }
  }
  if (tx.type === 'income') {
    return {
      color: '#2563eb',
      Icon: ArrowDownLeft,
      label: note || 'Income',
      categoryName: 'Income',
    }
  }
  return {
    color: '#f43f5e',
    Icon: ArrowUpRight,
    label: note || 'Expense',
    categoryName: 'Expense',
  }
}

export const SpendingCalendar = memo(function SpendingCalendar({
  period,
  transactions,
  hideAmount = false,
  embedded = false,
  onEdit,
  onDelete,
  onSelectDay,
}: SpendingCalendarProps) {
  const isMobile = useIsMobile()
  const today = todayISO()
  const [heatmapEnabled, setHeatmapEnabled] = useState(true)
  const [modalDate, setModalDate] = useState<string | null>(null)
  const [hoveredDate, setHoveredDate] = useState<string | null>(null)

  const startDate = useMemo(() => new Date(`${period.start}T00:00:00`), [period.start])
  const endDate = useMemo(() => new Date(`${period.end}T00:00:00`), [period.end])

  const calendarDays = useMemo(() => {
    const gridStart = startOfWeek(startDate, { weekStartsOn: 0 })
    const gridEnd = endOfWeek(endDate, { weekStartsOn: 0 })
    return eachDayOfInterval({ start: gridStart, end: gridEnd }).map((dateObj) => ({
      dateObj,
      iso: isoDate(dateObj),
      dayNum: dateObj.getDate(),
      monthShort: format(dateObj, 'MMM'),
    }))
  }, [startDate, endDate])

  const { dayMap, maxDailyExpense } = useMemo(() => {
    const map = new Map<string, DaySummary>()
    const catMaps = new Map<string, Map<string, CategoryVisualSummary>>()

    for (const tx of transactions) {
      let entry = map.get(tx.date)
      if (!entry) {
        entry = { items: [], expense: 0, income: 0, net: 0, uniqueCategories: [] }
        map.set(tx.date, entry)
      }
      entry.items.push(tx)
      const amt = Number(tx.amount)
      if (tx.type === 'expense') {
        entry.expense += amt
        entry.net -= amt
      } else if (tx.type === 'income') {
        entry.income += amt
        entry.net += amt
      }

      let dayCatMap = catMaps.get(tx.date)
      if (!dayCatMap) {
        dayCatMap = new Map<string, CategoryVisualSummary>()
        catMaps.set(tx.date, dayCatMap)
      }
      const catKey =
        tx.type === 'transfer' ? 'transfer' : tx.category?.id ?? tx.type
      const existingCat = dayCatMap.get(catKey)
      if (existingCat) {
        existingCat.total += amt
        if (tx.type === 'expense') existingCat.isExpense = true
      } else {
        const visual = transactionVisual(tx)
        dayCatMap.set(catKey, {
          key: catKey,
          color: visual.color,
          Icon: visual.Icon,
          name: visual.categoryName,
          isExpense: tx.type === 'expense',
          total: amt,
        })
      }
    }

    let maxExp = 0
    for (const [date, entry] of map.entries()) {
      entry.items.sort((a, b) => {
        const rankA = a.type === 'expense' ? 0 : 1
        const rankB = b.type === 'expense' ? 0 : 1
        if (rankA !== rankB) return rankA - rankB
        return Number(b.amount) - Number(a.amount)
      })
      entry.uniqueCategories = [...(catMaps.get(date)?.values() ?? [])].sort((a, b) => {
        if (a.isExpense !== b.isExpense) return a.isExpense ? -1 : 1
        return b.total - a.total
      })
      if (date >= period.start && date <= period.end && entry.expense > maxExp) {
        maxExp = entry.expense
      }
    }

    return { dayMap: map, maxDailyExpense: maxExp }
  }, [transactions, period.start, period.end])

  const headerTitle = isSameMonth(startDate, endDate)
    ? format(startDate, 'MMMM yyyy')
    : periodLabel(period)

  const crossesMonth = !isSameMonth(startDate, endDate)

  const modalSummary = modalDate
    ? (dayMap.get(modalDate) ?? {
        items: [],
        expense: 0,
        income: 0,
        net: 0,
        uniqueCategories: [],
      })
    : null

  const calendarBody = (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <h3 className="font-display text-sm font-bold tracking-tight text-slate-950 dark:text-white sm:text-base">
          {headerTitle}
        </h3>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {heatmapEnabled && (
            <div className="flex items-center gap-1 text-[10px] font-medium text-slate-400 dark:text-slate-500">
              <span>Less</span>
              {HEATMAP_CLASSES.map((cls, idx) => (
                <span
                  key={idx}
                  aria-hidden="true"
                  className={cn('h-2.5 w-2.5 rounded-[3px]', cls)}
                />
              ))}
              <span>More</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setHeatmapEnabled((enabled) => !enabled)}
            aria-pressed={heatmapEnabled}
            title={heatmapEnabled ? 'Hide spending heatmap' : 'Show spending heatmap'}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors',
              heatmapEnabled
                ? 'bg-rose-500/12 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300'
                : 'bg-slate-100 text-slate-500 hover:text-slate-800 dark:bg-white/10 dark:text-slate-400',
            )}
          >
            <Flame className="h-3 w-3" />
            Heatmap
          </button>
        </div>
      </div>

      <div className="mb-1.5 grid grid-cols-7 gap-1 text-center sm:gap-2">
        {WEEKDAYS.map((day) => (
          <span
            key={day}
            className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500"
          >
            {day}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {calendarDays.map(({ dateObj, iso, dayNum, monthShort }, idx) => {
          const inPeriod = iso >= period.start && iso <= period.end

          if (!inPeriod) {
            return (
              <div
                key={iso}
                aria-hidden="true"
                className="flex h-[54px] flex-col justify-start rounded-xl p-1 text-left sm:h-[82px] sm:rounded-2xl sm:p-2"
              >
                <span className="text-[11px] font-medium text-slate-300 dark:text-slate-600">
                  {dayNum}
                </span>
              </div>
            )
          }

          const day = dayMap.get(iso)
          const items = day?.items ?? []
          const uniqueCats = day?.uniqueCategories ?? []
          const expense = day?.expense ?? 0
          const income = day?.income ?? 0
          const isSelected = modalDate === iso
          const isHovered = !isMobile && hoveredDate === iso && !modalDate && items.length > 0
          const isToday = iso === today
          const level = heatmapEnabled ? heatmapLevel(expense, maxDailyExpense) : 0

          const col = idx % 7
          const row = Math.floor(idx / 7)
          const alignClass =
            col <= 1
              ? 'left-0'
              : col >= 5
                ? 'right-0'
                : 'left-1/2 -translate-x-1/2'
          const verticalClass = row === 0 ? 'top-full mt-2' : 'bottom-full mb-2'

          const showMonthPrefix = crossesMonth && dayNum === 1
          const visibleCats = uniqueCats.slice(0, 3)
          const extraCatCount = Math.max(0, uniqueCats.length - 3)
          const mobileDots = uniqueCats.length > 4 ? uniqueCats.slice(0, 3) : uniqueCats

          return (
            <div
              key={iso}
              className="relative"
              onMouseEnter={
                !isMobile
                  ? () => {
                      if (items.length > 0) setHoveredDate(iso)
                    }
                  : undefined
              }
              onMouseLeave={
                !isMobile
                  ? () => {
                      setHoveredDate((prev) => (prev === iso ? null : prev))
                    }
                  : undefined
              }
            >
              <button
                type="button"
                onClick={() => {
                  if (!isMobile) setHoveredDate(null)
                  setModalDate(iso)
                  onSelectDay?.(iso)
                }}
                className={cn(
                  'flex h-[54px] w-full cursor-pointer flex-col justify-between overflow-hidden rounded-xl p-1 text-left transition-colors hover:brightness-95 sm:h-[82px] sm:rounded-2xl sm:p-2',
                  HEATMAP_CLASSES[level],
                  isSelected && 'ring-2 ring-blue-500 shadow-sm dark:ring-blue-400',
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 text-[11px] font-semibold leading-none',
                      isSelected
                        ? 'text-blue-600 dark:text-blue-300'
                        : 'text-slate-700 dark:text-slate-200',
                    )}
                  >
                    <span>{dayNum}</span>
                    {!isMobile && showMonthPrefix && <span>{monthShort}</span>}
                    {isToday && (
                      <span
                        aria-label="Today"
                        className="h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-blue-400"
                      />
                    )}
                  </span>
                  {!isMobile && expense > 0 && !hideAmount && (
                    <span className="num truncate text-[10px] font-medium text-slate-600 dark:text-slate-300">
                      {formatCompact(expense).replace(/^Rp\s*/, '')}
                    </span>
                  )}
                </div>

                {isMobile ? (
                  uniqueCats.length > 0 && (
                    <div className="flex flex-1 items-center justify-center">
                      <div className="flex items-center justify-center gap-1">
                        {mobileDots.map((cat) => (
                          <span
                            key={cat.key}
                            style={{ backgroundColor: cat.color }}
                            className="h-2 w-2 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/20"
                          />
                        ))}
                        {uniqueCats.length > 4 && (
                          <span className="text-[9px] font-bold leading-none text-slate-600 dark:text-slate-300">
                            +
                          </span>
                        )}
                      </div>
                    </div>
                  )
                ) : (
                  <>
                    {uniqueCats.length === 1 && (() => {
                      const cat = uniqueCats[0]
                      return (
                        <div className="flex flex-1 items-center justify-center">
                          <div
                            style={{
                              backgroundColor: cat.color,
                              color: contrastIconColor(cat.color),
                            }}
                            className="flex h-9 w-9 items-center justify-center rounded-[10px] shadow-xs ring-1 ring-black/5 dark:ring-white/15"
                          >
                            <cat.Icon className="h-[18px] w-[18px]" />
                          </div>
                        </div>
                      )
                    })()}

                    {uniqueCats.length > 1 && (
                      <div className="flex flex-1 items-center justify-center">
                        <div className="flex items-center justify-center -space-x-2">
                          {visibleCats.map((cat, catIdx) => (
                            <span
                              key={cat.key}
                              style={{
                                backgroundColor: cat.color,
                                color: contrastIconColor(cat.color),
                                zIndex: catIdx + 1,
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-[8px] shadow-xs ring-2 ring-white dark:ring-[#141720]"
                            >
                              <cat.Icon className="h-3.5 w-3.5" />
                            </span>
                          ))}
                          {extraCatCount > 0 && (
                            <span
                              style={{ zIndex: visibleCats.length + 1 }}
                              className="flex h-7 min-w-7 items-center justify-center rounded-[8px] bg-slate-950/90 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:bg-black/90 dark:ring-[#141720]"
                            >
                              +{extraCatCount}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </button>

              {isHovered && (
                <div
                  role="tooltip"
                  className={cn(
                    'pointer-events-none absolute z-30 hidden w-64 rounded-[20px] border border-slate-200/80 bg-white/95 p-3 shadow-2xl backdrop-blur-xl dark:border-white/12 dark:bg-[#161a24]/95 sm:block',
                    alignClass,
                    verticalClass,
                  )}
                >
                  <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-white/[0.08]">
                    <span className="text-xs font-bold text-slate-950 dark:text-white">
                      {format(dateObj, 'EEE, d MMM')}
                    </span>
                    <span
                      className={cn(
                        'num text-xs font-bold',
                        expense > 0
                          ? 'text-rose-500 dark:text-rose-400'
                          : 'text-blue-600 dark:text-blue-400',
                      )}
                    >
                      {hideAmount
                        ? HIDDEN_AMOUNT
                        : expense > 0
                          ? `-${formatIDR(expense)}`
                          : `+${formatIDR(income)}`}
                    </span>
                  </div>

                  <ul className="space-y-1.5">
                    {items.slice(0, 7).map((tx) => {
                      const visual = transactionVisual(tx)
                      const isIncome = tx.type === 'income'
                      const isTransfer = tx.type === 'transfer'
                      return (
                        <li key={tx.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              style={{
                                backgroundColor: visual.color,
                                color: contrastIconColor(visual.color),
                              }}
                              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px]"
                            >
                              <visual.Icon className="h-3 w-3" />
                            </span>
                            <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                              {visual.label}
                            </span>
                          </span>
                          <span
                            className={cn(
                              'num shrink-0 font-semibold',
                              isIncome
                                ? 'text-blue-600 dark:text-blue-400'
                                : isTransfer
                                  ? 'text-slate-600 dark:text-slate-300'
                                  : 'text-rose-500 dark:text-rose-400',
                            )}
                          >
                            {hideAmount
                              ? HIDDEN_AMOUNT
                              : `${isIncome ? '+' : isTransfer ? '' : '-'}${formatIDR(tx.amount)}`}
                          </span>
                        </li>
                      )
                    })}
                  </ul>

                  {items.length > 7 && (
                    <p className="mt-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      +{items.length - 7} more · click to view all
                    </p>
                  )}

                  <p className="mt-2 border-t border-slate-100 pt-1.5 text-[10px] font-medium text-slate-400 dark:border-white/[0.08] dark:text-slate-500">
                    Click for full details
                  </p>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </>
  )

  return (
    <>
      {embedded ? <div>{calendarBody}</div> : <Card className="p-3 sm:p-5">{calendarBody}</Card>}

      <Modal
        open={Boolean(modalDate)}
        onClose={() => setModalDate(null)}
        title={
          modalDate
            ? format(new Date(`${modalDate}T00:00:00`), 'EEEE, d MMM yyyy')
            : undefined
        }
        description={
          modalSummary
            ? `${modalSummary.items.length} transaction${modalSummary.items.length === 1 ? '' : 's'}`
            : undefined
        }
        footer={<Button onClick={() => setModalDate(null)}>Close</Button>}
      >
        {modalSummary && modalSummary.items.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
            No transactions on this day.
          </p>
        ) : modalSummary ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-white/[0.04]">
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-500 dark:text-slate-400">Spent</span>
                <span className="num font-bold text-rose-500 dark:text-rose-400">
                  {hideAmount ? HIDDEN_AMOUNT : `-${formatIDR(modalSummary.expense)}`}
                </span>
              </div>
              {modalSummary.income > 0 && (
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-500 dark:text-slate-400">Income</span>
                  <span className="num font-bold text-blue-600 dark:text-blue-400">
                    {hideAmount ? HIDDEN_AMOUNT : `+${formatIDR(modalSummary.income)}`}
                  </span>
                </div>
              )}
            </div>

            <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto pr-1 dark:divide-white/[0.08]">
              {modalSummary.items.map((transaction) => (
                <TransactionItem
                  key={transaction.id}
                  transaction={transaction}
                  hideAmount={hideAmount}
                  hideDate
                  onEdit={
                    onEdit
                      ? (tx) => {
                          setModalDate(null)
                          onEdit(tx)
                        }
                      : undefined
                  }
                  onDelete={
                    onDelete
                      ? (tx) => {
                          setModalDate(null)
                          onDelete(tx)
                        }
                      : undefined
                  }
                />
              ))}
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  )
})
