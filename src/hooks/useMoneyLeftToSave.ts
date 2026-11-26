import { useMemo } from 'react'
import { useBudgets } from './useBudgets'
import { usePaycheckPeriods } from './usePaycheckPeriods'
import { useRecurringTransactions } from './useRecurring'
import { useSavingsContributions } from './useSavings'
import { useTransactions } from './useTransactions'
import { dueDateInPeriod, periodCutoff, todayISO, type PaycheckPeriod } from '../lib/dates'
import type {
  Budget,
  RecurringTransactionWithRelations,
  SavingsContribution,
  TransactionWithRelations,
} from '../lib/types'

export interface DueBillItem {
  id: string
  name: string
  amount: number
  dueDate: string
  coveredByBudget: boolean
}

export interface MoneyLeftToSaveResult {
  amount: number
  income: number
  outsideBudgetExpense: number
  budgetTotal: number
  budgetOverspend: number
  budgetedCommitment: number
  dueBills: number
  dueBillsTotal: number
  dueBillsCoveredByBudget: number
  dueBillItems: DueBillItem[]
  periodSavings: number
  period: PaycheckPeriod
}

export function calculateMoneyLeftToSave(
  transactions: TransactionWithRelations[],
  budgets: Budget[],
  contributions: SavingsContribution[],
  currentKey: string,
  period: PaycheckPeriod,
  cutoff: string = period.end,
  recurringItems: RecurringTransactionWithRelations[] = [],
): MoneyLeftToSaveResult {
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

  const dueByCategory = new Map<string, number>()
  let unbudgetedDueBills = 0
  const dueBillItems: DueBillItem[] = []

  for (const item of recurringItems) {
    if (!item.active || item.type !== 'expense' || item.last_logged_period === currentKey) {
      continue
    }
    const amount = Number(item.amount)
    const coveredByBudget = Boolean(item.category_id && budgetedCategoryIds.has(item.category_id))
    if (coveredByBudget && item.category_id) {
      dueByCategory.set(item.category_id, (dueByCategory.get(item.category_id) ?? 0) + amount)
    } else {
      unbudgetedDueBills += amount
    }
    dueBillItems.push({
      id: item.id,
      name: item.name,
      amount,
      dueDate: dueDateInPeriod(period, item.day_of_month),
      coveredByBudget,
    })
  }
  dueBillItems.sort((a, b) => a.dueDate.localeCompare(b.dueDate))

  const budgetTotal = periodBudgets.reduce((sum, budget) => sum + Number(budget.amount), 0)
  let actualBudgetCommitment = 0
  let dueBillBudgetExcess = 0

  for (const budget of periodBudgets) {
    const budgetAmount = Number(budget.amount)
    const spent = spentByCategory.get(budget.category_id ?? '') ?? 0
    const due = dueByCategory.get(budget.category_id ?? '') ?? 0
    const committedSpent = Math.max(budgetAmount, spent)
    const committedWithDue = Math.max(budgetAmount, spent + due)
    actualBudgetCommitment += committedSpent
    dueBillBudgetExcess += committedWithDue - committedSpent
  }

  const budgetOverspend = actualBudgetCommitment - budgetTotal
  const dueBills = unbudgetedDueBills + dueBillBudgetExcess
  const dueBillsTotal = dueBillItems.reduce((sum, item) => sum + item.amount, 0)
  const dueBillsCoveredByBudget = dueBillsTotal - dueBills

  const periodSavings = contributions
    .filter((contribution) => contribution.date >= period.start && contribution.date <= cutoff)
    .reduce((sum, contribution) => sum + Number(contribution.amount), 0)

  return {
    amount: income - actualBudgetCommitment - outsideBudgetExpense - dueBills - periodSavings,
    income,
    outsideBudgetExpense,
    budgetTotal,
    budgetOverspend,
    budgetedCommitment: actualBudgetCommitment,
    dueBills,
    dueBillsTotal,
    dueBillsCoveredByBudget,
    dueBillItems,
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
  const { data: recurringData } = useRecurringTransactions()
  const recurringItems = useMemo(
    () => (isReady ? (recurringData?.items ?? []) : []),
    [isReady, recurringData?.items],
  )

  return useMemo(
    () =>
      calculateMoneyLeftToSave(
        transactions,
        budgets,
        contributions,
        currentKey,
        period,
        cutoff,
        recurringItems,
      ),
    [transactions, budgets, contributions, currentKey, period, cutoff, recurringItems],
  )
}
