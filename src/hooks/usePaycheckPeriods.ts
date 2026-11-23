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
import { supabase } from '../lib/supabase'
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

  const options = useMemo(() => ({ mode: cycleMode, payday }), [cycleMode, payday])
  const periods = useMemo(
    () => periodsForSelection(salaryDates, today, 12, 1, options),
    [salaryDates, today, options],
  )
  const current = useMemo(
    () => currentPaycheckPeriod(salaryDates, today, options),
    [salaryDates, today, options],
  )
  const resolve = useCallback(
    (key: string) => periodForKey(key, salaryDates, today, options),
    [salaryDates, today, options],
  )

  const isLoading = cycleMode === 'auto' && salaryLoading

  return {
    cycleMode,
    payday,
    periods,
    currentKey: periodKey(current),
    hasSalary: cycleMode === 'auto' && salaryDates.length > 0,
    isLoading,
    isReady: !isLoading,
    resolve,
  }
}
