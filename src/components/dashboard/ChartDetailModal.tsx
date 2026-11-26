import { ArrowRight } from 'lucide-react'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { TransactionItem } from '../transactions/TransactionItem'
import { getCategoryIcon } from '../../lib/categoryIcons'
import { cn } from '../../lib/cn'
import { formatDate, periodLabel, type PaycheckPeriod } from '../../lib/dates'
import type { TransactionWithRelations } from '../../lib/types'

export type ChartDetailSelection =
  | { kind: 'day'; date: string }
  | { kind: 'category'; id: string; name: string; color: string }
  | { kind: 'income' }
  | { kind: 'expense' }

interface ChartDetailModalProps {
  open: boolean
  onClose: () => void
  selection: ChartDetailSelection | null
  transactions: TransactionWithRelations[]
  period: PaycheckPeriod
  totalPeriodExpense?: number
  excludedCount?: number
  hideAmount?: boolean
  money: (value: number) => string
  onOpenTransactions?: () => void
}

export function ChartDetailModal({
  open,
  onClose,
  selection,
  transactions,
  period,
  totalPeriodExpense = 0,
  excludedCount = 0,
  hideAmount = false,
  money,
  onOpenTransactions,
}: ChartDetailModalProps) {
  if (!selection) return null

  const total = transactions.reduce((sum, tx) => sum + Number(tx.amount), 0)
  const sharePercent =
    selection.kind === 'category' && totalPeriodExpense > 0
      ? Math.round((total / totalPeriodExpense) * 100)
      : null

  const breakdownCategoryType = selection.kind === 'income' ? 'income' : 'expense'
  const categoryBreakdown = (() => {
    if (selection.kind === 'category') return []
    const map = new Map<string, { name: string; color: string; amount: number }>()
    for (const tx of transactions) {
      const key = tx.category?.id ?? 'uncategorized'
      const entry = map.get(key) ?? {
        name: tx.category?.name ?? 'Uncategorized',
        color: tx.category?.color ?? '#94a3b8',
        amount: 0,
      }
      entry.amount += Number(tx.amount)
      map.set(key, entry)
    }
    return [...map.values()].sort((a, b) => b.amount - a.amount)
  })()

  const showCategoryChips =
    selection.kind === 'day'
      ? categoryBreakdown.length > 1
      : selection.kind !== 'category' && categoryBreakdown.length > 0

  const title =
    selection.kind === 'day'
      ? formatDate(selection.date)
      : selection.kind === 'income'
        ? 'Income'
        : selection.kind === 'expense'
          ? 'Expenses'
          : selection.name

  const description =
    selection.kind === 'day'
      ? `Daily spending${excludedCount > 0 ? ` · excl. ${excludedCount} ${excludedCount === 1 ? 'category' : 'categories'}` : ''}`
      : periodLabel(period)

  const SelectionCategoryIcon =
    selection.kind === 'category' ? getCategoryIcon(selection.name, 'expense') : null

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        onOpenTransactions ? (
          <div className="flex w-full items-center justify-between gap-2">
            <Button variant="outline" onClick={onOpenTransactions}>
              Go to transactions <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            <Button onClick={onClose}>Close</Button>
          </div>
        ) : (
          <Button onClick={onClose}>Close</Button>
        )
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              {selection.kind === 'category' && SelectionCategoryIcon && (
                <SelectionCategoryIcon
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: selection.color || '#94a3b8' }}
                />
              )}
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {transactions.length} transaction{transactions.length === 1 ? '' : 's'}
                {sharePercent !== null ? ` · ${sharePercent}% of period` : ''}
              </span>
            </div>
            <span
              className={cn(
                'num shrink-0 text-base font-semibold',
                selection.kind === 'income'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400',
              )}
            >
              {money(total)}
            </span>
          </div>

          {showCategoryChips && (
            <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-2.5 dark:border-white/10">
              {categoryBreakdown.map((cat) => {
                const CatIcon = getCategoryIcon(cat.name, breakdownCategoryType)
                return (
                  <span
                    key={cat.name}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                  >
                    <CatIcon
                      className="h-3 w-3 shrink-0"
                      style={{ color: cat.color || '#94a3b8' }}
                    />
                    <span>{cat.name}</span>
                    <span className="num text-slate-500 dark:text-slate-400">
                      {money(cat.amount)}
                    </span>
                  </span>
                )
              })}
            </div>
          )}
        </div>

        {transactions.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            No {selection.kind === 'income' ? 'income' : 'expense'} transactions in this period.
          </p>
        ) : (
          <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto pr-1 dark:divide-white/10">
            {transactions.map((tx) => (
              <TransactionItem key={tx.id} transaction={tx} hideAmount={hideAmount} />
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
