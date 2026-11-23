import { useMemo } from 'react'
import { useBudgets } from './useBudgets'
import { usePaycheckPeriods } from './usePaycheckPeriods'
import { useTransactions } from './useTransactions'
import { periodCutoff, todayISO, type PaycheckPeriod } from '../lib/dates'
import type { Budget, TransactionWithRelations } from '../lib/types'

export function calculateMoneyLeftToSave(
  transactions: TransactionWithRelations[],
  budgets: Budget[],
  currentKey: string,
  period: PaycheckPeriod,
) {
  const periodBudgets = budgets.filter((budget) => budget.period === currentKey)
  const budgetedCategoryIds = new Set(
    periodBudgets.map((budget) => budget.category_id).filter((id): id is string => Boolean(id)),
  )

  const income = transactions
    .filter((transaction) => transaction.type === 'income')
    .reduce((sum, transaction) => sum + Number(transaction.amount), 0)
  const outsideBudgetExpense = transactions
    .filter(
      (transaction) =>
        transaction.type === 'expense' &&
        (!transaction.category_id || !budgetedCategoryIds.has(transaction.category_id)),
    )
    .reduce((sum, transaction) => sum + Number(transaction.amount), 0)
  const budgetTotal = periodBudgets.reduce((sum, budget) => sum + Number(budget.amount), 0)

  return {
    amount: income - outsideBudgetExpense - budgetTotal,
    income,
    outsideBudgetExpense,
    budgetTotal,
    period,
  }
}

export function useMoneyLeftToSave() {
  const today = todayISO()
  const { currentKey, resolve, isReady } = usePaycheckPeriods()
  const period = resolve(currentKey)
  const cutoff = periodCutoff(period, today)

  const { data: transactions = [] } = useTransactions(
    { from: period.start, to: cutoff },
    { enabled: isReady },
  )
  const { data: budgets = [] } = useBudgets()

  return useMemo(
    () => calculateMoneyLeftToSave(transactions, budgets, currentKey, period),
    [transactions, budgets, currentKey, period],
  )
}
