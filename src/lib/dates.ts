import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  eachDayOfInterval,
  format,
  subMonths,
} from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import type { CycleMode } from './types'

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

export function formatDate(date: string): string {
  return format(new Date(`${date}T00:00:00`), 'd MMM yyyy', { locale: localeId })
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
}

export interface PayCycleOptions {
  mode?: CycleMode
  payday?: number | null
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

export function currentPaycheckPeriod(
  salaryDates: string[],
  today: string = todayISO(),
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

export function periodKey(period: PaycheckPeriod): string {
  return period.isFallback ? monthKey(new Date(`${period.start}T00:00:00`)) : period.start
}

export function periodsForSelection(
  salaryDates: string[],
  today: string = todayISO(),
  monthsBack = 12,
  monthsForward = 1,
  options?: PayCycleOptions,
): PaycheckPeriod[] {
  const mode = options?.mode ?? 'auto'
  const payday = options?.payday ?? null
  const baseDate = new Date(`${today}T00:00:00`)

  const calendarMonths = () =>
    Array.from({ length: monthsBack + monthsForward + 1 }, (_, index) =>
      monthKey(subMonths(baseDate, monthsBack - index)),
    ).map((month) => ({ ...monthRange(month), isFallback: true }))

  if (mode === 'calendar') {
    return calendarMonths()
  }

  if (mode === 'fixed_day') {
    return payday ? fixedDayPeriodsForSelection(today, payday, monthsBack, monthsForward) : calendarMonths()
  }

  if (salaryDates.length === 0) {
    return payday ? fixedDayPeriodsForSelection(today, payday, monthsBack, monthsForward) : calendarMonths()
  }

  const sorted = uniqueSortedDates(salaryDates)
  const lookback = isoDate(subMonths(baseDate, monthsBack))
  const current = currentPaycheckPeriod(sorted, today, options)
  const starts = [...new Set([...sorted.filter((date) => date >= lookback), current.start])].sort()
  return starts.map((start) => paycheckPeriodFromStart(start, sorted))
}

export function periodForKey(
  key: string,
  salaryDates: string[],
  today: string = todayISO(),
  options?: PayCycleOptions,
): PaycheckPeriod {
  const mode = options?.mode ?? 'auto'
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    return paycheckPeriodFromStart(key, mode === 'fixed_day' ? [] : salaryDates)
  }
  if (/^\d{4}-\d{2}$/.test(key)) {
    return { ...monthRange(key), isFallback: true }
  }
  return currentPaycheckPeriod(salaryDates, today, options)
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

export function datesBetween(start: string, end: string): string[] {
  return eachDayOfInterval({
    start: new Date(`${start}T00:00:00`),
    end: new Date(`${end}T00:00:00`),
  }).map(isoDate)
}
