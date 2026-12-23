import { memo } from 'react'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Pencil, Trash2 } from 'lucide-react'
import { Badge } from '../ui/Badge'
import { getCategoryIcon } from '../../lib/categoryIcons'
import { cn } from '../../lib/cn'
import { formatIDR } from '../../lib/money'
import { formatDate } from '../../lib/dates'
import type { TransactionWithRelations } from '../../lib/types'

interface TransactionItemProps {
  transaction: TransactionWithRelations
  hideAmount?: boolean
  hideDate?: boolean
  onEdit?: (transaction: TransactionWithRelations) => void
  onDelete?: (transaction: TransactionWithRelations) => void
}

export const TransactionItem = memo(function TransactionItem({
  transaction,
  hideAmount = false,
  hideDate = false,
  onEdit,
  onDelete,
}: TransactionItemProps) {
  const isIncome = transaction.type === 'income'
  const isTransfer = transaction.type === 'transfer'

  const categoryTitle = isTransfer
    ? 'Transfer'
    : transaction.category?.name ?? (isIncome ? 'Income' : 'Expense')

  const noteText = transaction.note?.trim() ?? ''
  const primaryTitle = !isTransfer && noteText ? noteText : categoryTitle

  const amountPrefix = isIncome ? '+' : isTransfer ? '' : '-'
  const amountTone = isIncome
    ? 'text-blue-600 dark:text-blue-400'
    : isTransfer
      ? 'text-slate-700 dark:text-slate-200'
      : 'text-rose-500 dark:text-rose-400'

  const iconTone = isIncome
    ? 'bg-blue-500/12 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
    : isTransfer
      ? 'bg-slate-900/[0.06] text-slate-600 dark:bg-white/10 dark:text-slate-300'
      : 'bg-rose-500/12 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'

  const amountText = hideAmount ? '••••••' : `${amountPrefix}${formatIDR(transaction.amount)}`
  const formattedDate = hideDate ? '' : formatDate(transaction.date)
  const isPendingSync = transaction.id.startsWith('offline-')
  const useCategoryStyle = !isTransfer && Boolean(transaction.category)
  const categoryColor = transaction.category?.color || '#94a3b8'
  const Icon = isTransfer
    ? ArrowLeftRight
    : transaction.category
      ? getCategoryIcon(transaction.category.name, isIncome ? 'income' : 'expense')
      : isIncome
        ? ArrowDownLeft
        : ArrowUpRight

  const accountName = transaction.account?.name ?? 'Account'
  const accountColor = transaction.account?.color || '#6366f1'

  return (
    <div className="group flex min-w-0 items-center gap-3 py-3 transition-colors">
      <div
        className={cn(
          'flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl',
          !useCategoryStyle && iconTone,
        )}
        style={
          useCategoryStyle
            ? { backgroundColor: `${categoryColor}1c`, color: categoryColor }
            : undefined
        }
      >
        <Icon className="h-[18px] w-[18px]" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <p
            title={primaryTitle}
            className="min-w-0 flex-1 truncate text-[14px] font-semibold leading-snug text-slate-950 dark:text-slate-100"
          >
            {primaryTitle}
          </p>
          <p className={cn('num shrink-0 whitespace-nowrap text-[14px] font-semibold sm:hidden', amountTone)}>
            {amountText}
          </p>
        </div>

        <div className="mt-0.5 flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: accountColor }}
              />
              <span className="truncate">{accountName}</span>
            </span>
            {isTransfer && (
              <>
                <span className="text-slate-400 dark:text-slate-500">→</span>
                <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: transaction.transfer_account?.color || '#6366f1' }}
                  />
                  <span className="truncate">
                    {transaction.transfer_account?.name ?? 'Account'}
                  </span>
                </span>
              </>
            )}
            {!isTransfer && noteText && (
              <span className="min-w-0 max-w-full truncate text-slate-400 dark:text-slate-500">
                · {categoryTitle}
              </span>
            )}
            {isTransfer && noteText && (
              <span
                title={noteText}
                className="min-w-0 max-w-full truncate text-slate-400 dark:text-slate-500"
              >
                · {noteText}
              </span>
            )}
            {isPendingSync && (
              <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                Pending sync
              </Badge>
            )}
            {!hideDate && (
              <span className="text-[11px] text-slate-400 dark:text-slate-500 sm:hidden">
                · {formattedDate}
              </span>
            )}
          </div>

          {(onEdit || onDelete) && (
            <div className="flex shrink-0 items-center gap-0.5 sm:hidden">
              {onEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(transaction)}
                  className="cursor-pointer rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                  aria-label="Edit transaction"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(transaction)}
                  className="cursor-pointer rounded-full p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                  aria-label="Delete transaction"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="hidden shrink-0 text-right sm:block">
        <p className={cn('num whitespace-nowrap text-[14px] font-semibold', amountTone)}>
          {amountText}
        </p>
        {!hideDate && (
          <p className="text-xs text-slate-400 dark:text-slate-500">{formattedDate}</p>
        )}
      </div>

      {(onEdit || onDelete) && (
        <div className="hidden shrink-0 items-center gap-0.5 sm:flex">
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(transaction)}
              className="cursor-pointer rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
              aria-label="Edit transaction"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(transaction)}
              className="cursor-pointer rounded-full p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
              aria-label="Delete transaction"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  )
})
