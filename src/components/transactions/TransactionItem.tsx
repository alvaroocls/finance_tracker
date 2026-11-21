import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Pencil, Trash2 } from 'lucide-react'
import { cn } from '../../lib/cn'
import { formatIDR } from '../../lib/money'
import { formatDate } from '../../lib/dates'
import type { TransactionWithRelations } from '../../lib/types'

interface TransactionItemProps {
  transaction: TransactionWithRelations
  hideAmount?: boolean
  onEdit?: (transaction: TransactionWithRelations) => void
  onDelete?: (transaction: TransactionWithRelations) => void
}

export function TransactionItem({
  transaction,
  hideAmount = false,
  onEdit,
  onDelete,
}: TransactionItemProps) {
  const isIncome = transaction.type === 'income'
  const isTransfer = transaction.type === 'transfer'

  const title = isTransfer
    ? `${transaction.account?.name ?? 'Account'} → ${transaction.transfer_account?.name ?? 'Account'}`
    : transaction.category?.name ?? (isIncome ? 'Income' : 'Expense')

  const subtitle = transaction.note || transaction.account?.name || ''

  const amountPrefix = isIncome ? '+' : isTransfer ? '' : '-'
  const amountTone = isIncome
    ? 'text-emerald-600 dark:text-emerald-400'
    : isTransfer
      ? 'text-sky-600 dark:text-sky-400'
      : 'text-rose-600 dark:text-rose-400'

  const iconTone = isIncome
    ? 'bg-emerald-50 text-emerald-600 ring-emerald-600/10 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-400/20'
    : isTransfer
      ? 'bg-sky-50 text-sky-600 ring-sky-600/10 dark:bg-sky-500/10 dark:text-sky-400 dark:ring-sky-400/20'
      : 'bg-rose-50 text-rose-600 ring-rose-600/10 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-400/20'

  return (
    <div className="group flex items-center gap-3 rounded-xl py-3 transition-colors">
      <div
        className={cn(
          'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
          iconTone,
        )}
      >
        {isIncome ? (
          <ArrowDownLeft className="h-4 w-4" />
        ) : isTransfer ? (
          <ArrowLeftRight className="h-4 w-4" />
        ) : (
          <ArrowUpRight className="h-4 w-4" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{title}</p>
        {subtitle && (
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
        )}
      </div>

      <div className="text-right">
        <p className={cn('num whitespace-nowrap text-sm font-semibold', amountTone)}>
          {hideAmount ? '••••••' : `${amountPrefix}${formatIDR(transaction.amount)}`}
        </p>
        <p className="text-xs text-slate-400 dark:text-slate-500">{formatDate(transaction.date)}</p>
      </div>

      {(onEdit || onDelete) && (
        <div className="flex shrink-0 items-center gap-0.5">
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(transaction)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
              aria-label="Edit transaction"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(transaction)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
              aria-label="Delete transaction"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
