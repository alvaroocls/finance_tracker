import { useMemo } from 'react'
import { useBudgets } from './useBudgets'
import { usePaycheckPeriods } from './usePaycheckPeriods'
import { useSavingsContributions } from './useSavings'
import { useTransactions } from './useTransactions'
import { periodCutoff, todayISO, type PaycheckPeriod } from '../lib/dates'
import type { Budget, SavingsContribution, TransactionWithRelations } from '../lib/types'

export function calculateMoneyLeftToSave(
  transactions: TransactionWithRelations[],
  budgets: Budget[],
  contributions: SavingsContribution[],
  currentKey: string,
  period: PaycheckPeriod,
  cutoff: string = period.end,
) {
  const periodBudgets = budgets.filter(
    (budget) => budget.period === currentKey && Boolean(budget.category_id),
  )
  const budgetedCategoryIds = new Set(
    periodBudgets.map((budget) => budget.category_id).filter((id): id is string => Boolean(id)),
  )

  const spentByCategory = new Map<string, number>()
  let income = 0
  let outsideBudgetExpense = 0

  for (const transaction of transactions) {
    const amount = Number(transaction.amount)
    if (transaction.type === 'income') {
      income += amount
    } else if (transaction.type === 'expense') {
      if (transaction.category_id && budgetedCategoryIds.has(transaction.category_id)) {
        spentByCategory.set(
          transaction.category_id,
          (spentByCategory.get(transaction.category_id) ?? 0) + amount,
        )
      } else {
        outsideBudgetExpense += amount
      }
    }
  }

  const budgetTotal = periodBudgets.reduce((sum, budget) => sum + Number(budget.amount), 0)
  const budgetedCommitment = periodBudgets.reduce(
    (sum, budget) =>
      sum + Math.max(Number(budget.amount), spentByCategory.get(budget.category_id ?? '') ?? 0),
    0,
  )
  const budgetOverspend = budgetedCommitment - budgetTotal

  const periodSavings = contributions
    .filter((contribution) => contribution.date >= period.start && contribution.date <= cutoff)
    .reduce((sum, contribution) => sum + Number(contribution.amount), 0)

  return {
    amount: income - budgetedCommitment - outsideBudgetExpense - periodSavings,
    income,
    outsideBudgetExpense,
    budgetTotal,
    budgetOverspend,
    budgetedCommitment,
    periodSavings,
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
  const { data: contributions = [] } = useSavingsContributions()

  return useMemo(
    () =>
      calculateMoneyLeftToSave(
        transactions,
        budgets,
        contributions,
        currentKey,
        period,
        cutoff,
      ),
    [transactions, budgets, contributions, currentKey, period, cutoff],
  )
}
