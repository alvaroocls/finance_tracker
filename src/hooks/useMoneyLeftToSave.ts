import { useMemo } from 'react'
import { useBudgets } from './useBudgets'
import { usePaycheckPeriods } from './usePaycheckPeriods'
import { useTransactions } from './useTransactions'
import { periodCutoff, todayISO } from '../lib/dates'

export function useMoneyLeftToSave() {
  const today = todayISO()
  const { currentKey, resolve } = usePaycheckPeriods()
  const period = resolve(currentKey)
  const cutoff = periodCutoff(period, today)

  const { data: transactions = [] } = useTransactions({ from: period.start, to: cutoff })
  const { data: budgets = [] } = useBudgets()

  return useMemo(() => {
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
  }, [transactions, budgets, currentKey, period])
}
