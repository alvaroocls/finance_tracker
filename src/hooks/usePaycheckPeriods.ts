import { useCallback, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { addMonths, subMonths } from 'date-fns'
import {
  currentPaycheckPeriod,
  isoDate,
  looksLikeSalary,
  periodForKey,
  periodKey,
  periodsForSelection,
  todayISO,
} from '../lib/dates'
import { demoGetSalaryDates, isDemoMode } from '../lib/demoStore'
import { supabase } from '../lib/supabase'
import { useCustomPeriods } from './useCustomPeriods'
import { useProfile } from './useProfile'

interface SalaryRow {
  date: string
  note: string | null
  category: { name: string } | { name: string }[] | null
}

export function usePaycheckPeriods() {
  const today = todayISO()
  const { data: profile } = useProfile()
  const cycleMode = profile?.cycle_mode ?? 'auto'
  const payday = profile?.payday ?? null

  const from = useMemo(() => isoDate(subMonths(new Date(), 12)), [])
  const to = useMemo(() => isoDate(addMonths(new Date(), 1)), [])

  const { data: salaryDates = [], isLoading: salaryLoading } = useQuery({
    queryKey: ['salary_dates', from, to],
    enabled: cycleMode === 'auto',
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (isDemoMode()) return demoGetSalaryDates(from, to)
      const { data, error } = await supabase
        .from('transactions')
        .select('date, note, category:categories(name)')
        .eq('type', 'income')
        .gte('date', from)
        .lte('date', to)
        .order('date', { ascending: true })

      if (error) throw error
      return ((data ?? []) as SalaryRow[])
        .filter((row) => {
          const cat = Array.isArray(row.category) ? row.category[0] : row.category
          return looksLikeSalary(cat?.name, row.note)
        })
        .map((row) => row.date)
    },
  })

  const {
    data: customPeriodData,
    isLoading: customPeriodsLoading,
  } = useCustomPeriods()
  const customPeriods = useMemo(
    () => customPeriodData?.items ?? [],
    [customPeriodData?.items],
  )
  const customPeriodsTableMissing = Boolean(customPeriodData?.tableMissing)

  const options = useMemo(() => ({ mode: cycleMode, payday }), [cycleMode, payday])
  const periods = useMemo(
    () => periodsForSelection(salaryDates, today, 12, 1, options, customPeriods),
    [salaryDates, today, options, customPeriods],
  )
  const periodByKey = useMemo(
    () => new Map(periods.map((item) => [periodKey(item), item])),
    [periods],
  )
  const current = useMemo(
    () => currentPaycheckPeriod(salaryDates, today, options, customPeriods),
    [salaryDates, today, options, customPeriods],
  )
  const resolve = useCallback(
    (key: string) => {
      const existing = periodByKey.get(key)
      if (existing) return existing
      return periodForKey(key, salaryDates, today, options, customPeriods)
    },
    [periodByKey, salaryDates, today, options, customPeriods],
  )

  const isLoading = (cycleMode === 'auto' && salaryLoading) || customPeriodsLoading

  return {
    cycleMode,
    payday,
    periods,
    customPeriods,
    customPeriodsTableMissing,
    currentKey: periodKey(current),
    hasSalary: cycleMode === 'auto' && salaryDates.length > 0,
    isLoading,
    isReady: !isLoading,
    resolve,
  }
}
