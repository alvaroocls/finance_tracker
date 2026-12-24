import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  eachDayOfInterval,
  format,
  subMonths,
} from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import type { CustomPeriod, CycleMode } from './types'

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

export function monthKey(date: Date = new Date()): string {
  return format(date, 'yyyy-MM')
}

export function monthLabel(period: string): string {
  const parsed = new Date(`${period}-01T00:00:00`)
  return format(parsed, 'MMMM yyyy', { locale: localeId })
}

export function monthRange(period: string): { start: string; end: string } {
  const [year, month] = period.split('-').map(Number)
  const start = new Date(year, month - 1, 1)
  const end = new Date(year, month, 0)
  return { start: format(start, 'yyyy-MM-dd'), end: format(end, 'yyyy-MM-dd') }
}

export function lastMonths(count: number, from: Date = new Date()): string[] {
  return Array.from({ length: count }, (_, i) => monthKey(subMonths(from, count - 1 - i)))
}

const formatDateCache = new Map<string, string>()

export function formatDate(date: string): string {
  const cached = formatDateCache.get(date)
  if (cached !== undefined) return cached
  const formatted = format(new Date(`${date}T00:00:00`), 'd MMM yyyy', { locale: localeId })
  if (formatDateCache.size >= 500) {
    formatDateCache.clear()
  }
  formatDateCache.set(date, formatted)
  return formatted
}

export function shiftMonth(period: string, delta: number): string {
  const [year, month] = period.split('-').map(Number)
  const date = new Date(year, month - 1 + delta, 1)
  return monthKey(date)
}

export function isoDate(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

const SALARY_KEYWORDS = /salary|gaji|paycheck|payroll|upah/i

export function looksLikeSalary(...values: (string | null | undefined)[]): boolean {
  return values.some((value) => !!value && SALARY_KEYWORDS.test(value))
}

export interface PaycheckPeriod {
  start: string
  end: string
  isFallback: boolean
  isCustom?: boolean
  customId?: string
  sourceKey?: string | null
  label?: string | null
}

export type CustomPeriodLike = Pick<
  CustomPeriod,
  'id' | 'source_key' | 'start_date' | 'end_date' | 'label'
>

export interface PayCycleOptions {
  mode?: CycleMode
  payday?: number | null
}

export function toCustomPaycheckPeriod(record: CustomPeriodLike): PaycheckPeriod {
  return {
    start: record.start_date,
    end: record.end_date,
    isFallback: false,
    isCustom: true,
    customId: record.id,
    sourceKey: record.source_key,
    label: record.label,
  }
}

export function mergeCustomPeriods(
  generated: PaycheckPeriod[],
  customPeriods: CustomPeriodLike[],
): PaycheckPeriod[] {
  if (customPeriods.length === 0) return generated

  const overriddenKeys = new Set(
    customPeriods.map((item) => item.source_key).filter((key): key is string => Boolean(key)),
  )
  const customStarts = new Set(customPeriods.map((item) => item.start_date))

  const remaining = generated.filter(
    (period) => !overriddenKeys.has(periodKey(period)) && !customStarts.has(period.start),
  )

  return [...remaining, ...customPeriods.map(toCustomPaycheckPeriod)].sort((a, b) =>
    a.start.localeCompare(b.start),
  )
}

function uniqueSortedDates(dates: string[]): string[] {
  return [...new Set(dates)].sort()
}

function clampPayday(payday: number): number {
  return Math.min(28, Math.max(1, Math.trunc(payday)))
}

function fixedDayPeriodFromStart(
  year: number,
  monthIndex: number,
  payday: number,
): PaycheckPeriod {
  const day = clampPayday(payday)
  const startDate = new Date(year, monthIndex, day)
  const endDate = addDays(new Date(year, monthIndex + 1, day), -1)
  return { start: isoDate(startDate), end: isoDate(endDate), isFallback: false }
}

function fixedDayPeriodForDate(today: string, payday: number): PaycheckPeriod {
  const day = clampPayday(payday)
  const date = new Date(`${today}T00:00:00`)
  const monthIndex = date.getDate() >= day ? date.getMonth() : date.getMonth() - 1
  return fixedDayPeriodFromStart(date.getFullYear(), monthIndex, day)
}

function fixedDayPeriodsForSelection(
  today: string,
  payday: number,
  monthsBack = 12,
  monthsForward = 1,
): PaycheckPeriod[] {
  const current = fixedDayPeriodForDate(today, payday)
  const base = new Date(`${current.start}T00:00:00`)
  return Array.from({ length: monthsBack + monthsForward + 1 }, (_, index) => {
    const d = subMonths(base, monthsBack - index)
    return fixedDayPeriodFromStart(d.getFullYear(), d.getMonth(), payday)
  })
}

export function paycheckPeriodFromStart(start: string, salaryDates: string[]): PaycheckPeriod {
  const next = uniqueSortedDates(salaryDates).find((date) => date > start)
  const end = next
    ? isoDate(addDays(new Date(`${next}T00:00:00`), -1))
    : isoDate(addDays(addMonths(new Date(`${start}T00:00:00`), 1), -1))
  return { start, end, isFallback: false }
}

function defaultCurrentPaycheckPeriod(
  salaryDates: string[],
  today: string,
  options?: PayCycleOptions,
): PaycheckPeriod {
  const mode = options?.mode ?? 'auto'
  const payday = options?.payday ?? null

  if (mode === 'calendar') {
    return { ...monthRange(monthKey(new Date(`${today}T00:00:00`))), isFallback: true }
  }

  if (mode === 'fixed_day' && payday) {
    return fixedDayPeriodForDate(today, payday)
  }

  const past = uniqueSortedDates(salaryDates).filter((date) => date <= today)

  if (past.length === 0) {
    if (payday) return fixedDayPeriodForDate(today, payday)
    return { ...monthRange(monthKey(new Date(`${today}T00:00:00`))), isFallback: true }
  }

  return paycheckPeriodFromStart(past[past.length - 1], salaryDates)
}

export function currentPaycheckPeriod(
  salaryDates: string[],
  today: string = todayISO(),
  options?: PayCycleOptions,
  customPeriods: CustomPeriodLike[] = [],
): PaycheckPeriod {
  const fallback = defaultCurrentPaycheckPeriod(salaryDates, today, options)
  if (customPeriods.length === 0) return fallback

  const merged = periodsForSelection(salaryDates, today, 12, 1, options, customPeriods)
  const activeCustom = merged.filter((p) => p.isCustom && p.start <= today && today <= p.end)
  if (activeCustom.length > 0) return activeCustom[activeCustom.length - 1]

  const active = merged.filter((p) => p.start <= today && today <= p.end)
  if (active.length > 0) return active[active.length - 1]

  const started = merged.filter((p) => p.start <= today)
  if (started.length > 0) return started[started.length - 1]

  return fallback
}

export function periodKey(period: PaycheckPeriod): string {
  return period.isFallback ? monthKey(new Date(`${period.start}T00:00:00`)) : period.start
}

export function periodsForSelection(
  salaryDates: string[],
  today: string = todayISO(),
  monthsBack = 12,
  monthsForward = 1,
  options?: PayCycleOptions,
  customPeriods: CustomPeriodLike[] = [],
): PaycheckPeriod[] {
  const mode = options?.mode ?? 'auto'
  const payday = options?.payday ?? null
  const baseDate = new Date(`${today}T00:00:00`)

  const calendarMonths = () =>
    Array.from({ length: monthsBack + monthsForward + 1 }, (_, index) =>
      monthKey(subMonths(baseDate, monthsBack - index)),
    ).map((month) => ({ ...monthRange(month), isFallback: true }))

  let generated: PaycheckPeriod[]
  if (mode === 'calendar') {
    generated = calendarMonths()
  } else if (mode === 'fixed_day') {
    generated = payday
      ? fixedDayPeriodsForSelection(today, payday, monthsBack, monthsForward)
      : calendarMonths()
  } else if (salaryDates.length === 0) {
    generated = payday
      ? fixedDayPeriodsForSelection(today, payday, monthsBack, monthsForward)
      : calendarMonths()
  } else {
    const sorted = uniqueSortedDates(salaryDates)
    const lookback = isoDate(subMonths(baseDate, monthsBack))
    const current = defaultCurrentPaycheckPeriod(sorted, today, options)
    const starts = [...new Set([...sorted.filter((date) => date >= lookback), current.start])].sort()
    generated = starts.map((start) => paycheckPeriodFromStart(start, sorted))
  }

  return mergeCustomPeriods(generated, customPeriods)
}

export function periodForKey(
  key: string,
  salaryDates: string[],
  today: string = todayISO(),
  options?: PayCycleOptions,
  customPeriods: CustomPeriodLike[] = [],
): PaycheckPeriod {
  const customMatch =
    customPeriods.find((item) => item.start_date === key) ??
    customPeriods.find((item) => item.source_key === key)
  if (customMatch) {
    return toCustomPaycheckPeriod(customMatch)
  }

  const mode = options?.mode ?? 'auto'
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    return paycheckPeriodFromStart(key, mode === 'fixed_day' ? [] : salaryDates)
  }
  if (/^\d{4}-\d{2}$/.test(key)) {
    return { ...monthRange(key), isFallback: true }
  }
  return currentPaycheckPeriod(salaryDates, today, options, customPeriods)
}

export function dueDateInPeriod(period: PaycheckPeriod, dayOfMonth: number): string {
  const startDate = new Date(`${period.start}T00:00:00`)
  const endDate = new Date(`${period.end}T00:00:00`)
  const candidates = [
    { y: startDate.getFullYear(), m: startDate.getMonth() },
    { y: endDate.getFullYear(), m: endDate.getMonth() },
  ]
  for (const { y, m } of candidates) {
    const lastDay = new Date(y, m + 1, 0).getDate()
    const clamped = Math.min(Math.max(1, Math.trunc(dayOfMonth)), lastDay)
    const iso = isoDate(new Date(y, m, clamped))
    if (iso >= period.start && iso <= period.end) return iso
  }
  return period.start
}

export function shortPeriodLabel(period: PaycheckPeriod): string {
  return format(new Date(`${period.start}T00:00:00`), 'd MMM', { locale: localeId })
}

export function periodTotalDays(period: PaycheckPeriod): number {
  return (
    differenceInCalendarDays(
      new Date(`${period.end}T00:00:00`),
      new Date(`${period.start}T00:00:00`),
    ) + 1
  )
}

export function periodDaysElapsed(period: PaycheckPeriod, today: string = todayISO()): number {
  const total = periodTotalDays(period)
  const elapsed =
    differenceInCalendarDays(
      new Date(`${today}T00:00:00`),
      new Date(`${period.start}T00:00:00`),
    ) + 1
  return Math.min(Math.max(elapsed, 1), total)
}

export function periodDaysRemaining(period: PaycheckPeriod, today: string = todayISO()): number {
  if (today > period.end) return 0
  if (today < period.start) return periodTotalDays(period)
  return (
    differenceInCalendarDays(
      new Date(`${period.end}T00:00:00`),
      new Date(`${today}T00:00:00`),
    ) + 1
  )
}

export function periodCutoff(period: PaycheckPeriod, today: string = todayISO()): string {
  return period.end < today ? period.end : today
}

export function periodLabel(period: PaycheckPeriod): string {
  const start = new Date(`${period.start}T00:00:00`)
  const end = new Date(`${period.end}T00:00:00`)
  return `${format(start, 'd MMM', { locale: localeId })} – ${format(end, 'd MMM yyyy', {
    locale: localeId,
  })}`
}

export function periodOptionLabel(period: PaycheckPeriod): string {
  const trimmed = period.label?.trim()
  if (trimmed) return `${periodLabel(period)} · ${trimmed}`
  if (period.isCustom) return `${periodLabel(period)} (Custom)`
  return periodLabel(period)
}

export function datesBetween(start: string, end: string): string[] {
  if (start > end) return []
  return eachDayOfInterval({
    start: new Date(`${start}T00:00:00`),
    end: new Date(`${end}T00:00:00`),
  }).map(isoDate)
}
