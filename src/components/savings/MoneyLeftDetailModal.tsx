import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import type { MoneyLeftToSaveResult } from '../../hooks/useMoneyLeftToSave'
import { cn } from '../../lib/cn'
import { formatDate, periodLabel } from '../../lib/dates'
import { formatIDR } from '../../lib/money'

interface MoneyLeftDetailModalProps {
  open: boolean
  onClose: () => void
  moneyLeft: MoneyLeftToSaveResult
  formatAmount?: (value: number) => string
}

export function MoneyLeftDetailModal({
  open,
  onClose,
  moneyLeft,
  formatAmount = formatIDR,
}: MoneyLeftDetailModalProps) {
  const hasBills = moneyLeft.dueBills > 0 || moneyLeft.dueBillItems.length > 0

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Buffer"
      description={periodLabel(moneyLeft.period)}
      footer={
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-3 text-sm">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-600 dark:text-slate-300">Income</span>
            <span className="num font-medium text-emerald-600 dark:text-emerald-400">
              + {formatAmount(moneyLeft.income)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-600 dark:text-slate-300">Category budgets</span>
            <span className="num font-medium text-slate-900 dark:text-slate-100">
              − {formatAmount(moneyLeft.budgetTotal)}
            </span>
          </div>

          {moneyLeft.budgetOverspend > 0 && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-600 dark:text-slate-300">Budget overspend</span>
              <span className="num font-medium text-rose-600 dark:text-rose-400">
                − {formatAmount(moneyLeft.budgetOverspend)}
              </span>
            </div>
          )}

          {moneyLeft.outsideBudgetExpense > 0 && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-600 dark:text-slate-300">Unbudgeted expenses</span>
              <span className="num font-medium text-rose-600 dark:text-rose-400">
                − {formatAmount(moneyLeft.outsideBudgetExpense)}
              </span>
            </div>
          )}

          {hasBills && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-600 dark:text-slate-300">Bills due</span>
                <span className="num font-medium text-amber-600 dark:text-amber-400">
                  − {formatAmount(moneyLeft.dueBills)}
                </span>
              </div>

              {moneyLeft.dueBillItems.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                  {moneyLeft.dueBillItems.map((item) => (
                    <div key={item.id} className="space-y-0.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-medium leading-snug text-slate-700 dark:text-slate-200">
                          {item.name}
                        </span>
                        <span className="num shrink-0 whitespace-nowrap font-medium text-slate-700 dark:text-slate-200">
                          {formatAmount(item.amount)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">
                          Due {formatDate(item.dueDate)}
                        </span>
                        {item.coveredByBudget && (
                          <Badge className="px-1.5 py-0 text-[10px]">In budget</Badge>
                        )}
                      </div>
                    </div>
                  ))}
                  {moneyLeft.dueBillsCoveredByBudget > 0 && (
                    <p className="border-t border-slate-200/70 pt-1.5 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                      {formatAmount(moneyLeft.dueBillsCoveredByBudget)} already included in category
                      budgets
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {moneyLeft.periodSavings > 0 && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-600 dark:text-slate-300">Saved this period</span>
              <span className="num font-medium text-sky-600 dark:text-sky-400">
                − {formatAmount(moneyLeft.periodSavings)}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 pt-3 dark:border-white/10">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Buffer
          </span>
          <span
            className={cn(
              'num text-base font-semibold',
              moneyLeft.amount < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400',
            )}
          >
            {formatAmount(moneyLeft.amount)}
          </span>
        </div>
      </div>
    </Modal>
  )
}
