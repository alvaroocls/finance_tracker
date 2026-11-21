import { useCallback, useMemo } from 'react'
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
import { useTransactions } from './useTransactions'

export function usePaycheckPeriods() {
  const today = todayISO()
  const { data: transactions = [] } = useTransactions({
    from: isoDate(subMonths(new Date(), 12)),
    to: isoDate(addMonths(new Date(), 1)),
  })

  const salaryDates = useMemo(
    () =>
      transactions
        .filter(
          (transaction) =>
            transaction.type === 'income' &&
            looksLikeSalary(transaction.category?.name, transaction.note),
        )
        .map((transaction) => transaction.date),
    [transactions],
  )

  const periods = useMemo(() => periodsForSelection(salaryDates, today), [salaryDates, today])
  const current = useMemo(() => currentPaycheckPeriod(salaryDates, today), [salaryDates, today])
  const resolve = useCallback(
    (key: string) => periodForKey(key, salaryDates, today),
    [salaryDates, today],
  )

  return {
    periods,
    currentKey: periodKey(current),
    hasSalary: salaryDates.length > 0,
    resolve,
  }
}
