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
  onEdit?: (transaction: TransactionWithRelations) => void
  onDelete?: (transaction: TransactionWithRelations) => void
}

function contrastTextColor(hex: string): string {
  const clean = hex.trim().replace(/^#/, '')
  const normalized =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean
  if (!/^[0-9a-f]{6}$/i.test(normalized)) return '#ffffff'
  const r = Number.parseInt(normalized.slice(0, 2), 16)
  const g = Number.parseInt(normalized.slice(2, 4), 16)
  const b = Number.parseInt(normalized.slice(4, 6), 16)
  const yiq = (r * 299 + g * 587 + b * 114) / 1000
  return yiq >= 160 ? '#0f172a' : '#ffffff'
}

function AccountBadge({ name, color }: { name: string; color?: string | null }) {
  const bg = color || '#6366f1'
  return (
    <span
      className="inline-flex max-w-full shrink-0 items-center truncate rounded-md px-1.5 py-0.5 text-[11px] font-semibold leading-tight"
      style={{ backgroundColor: bg, color: contrastTextColor(bg) }}
    >
      {name}
    </span>
  )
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
    ? 'Transfer'
    : transaction.category?.name ?? (isIncome ? 'Income' : 'Expense')

  const noteText = transaction.note?.trim() ?? ''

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

  const amountText = hideAmount ? '••••••' : `${amountPrefix}${formatIDR(transaction.amount)}`
  const formattedDate = formatDate(transaction.date)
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

  return (
    <div className="group flex items-start gap-2.5 rounded-xl py-3 transition-colors sm:items-center sm:gap-3">
      <div
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset sm:h-10 sm:w-10',
          useCategoryStyle ? 'ring-slate-900/5 dark:ring-white/10' : iconTone,
        )}
        style={
          useCategoryStyle
            ? { backgroundColor: `${categoryColor}1f`, color: categoryColor }
            : undefined
        }
      >
        <Icon className="h-4 w-4" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="line-clamp-2 text-sm font-medium leading-snug text-slate-900 dark:text-slate-100 sm:truncate">
            {title}
          </p>
          <p className={cn('num shrink-0 whitespace-nowrap text-sm font-semibold sm:hidden', amountTone)}>
            {amountText}
          </p>
        </div>
        <div className="mt-1 flex items-center justify-between gap-2 sm:mt-0.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <AccountBadge
                name={transaction.account?.name ?? 'Account'}
                color={transaction.account?.color}
              />
              {isTransfer && (
                <>
                  <span className="text-slate-400 dark:text-slate-500">→</span>
                  <AccountBadge
                    name={transaction.transfer_account?.name ?? 'Account'}
                    color={transaction.transfer_account?.color}
                  />
                </>
              )}
              {noteText && (
                <span className="min-w-0 break-words">
                  <span className="mr-1.5 text-slate-400 dark:text-slate-500">-</span>
                  {noteText}
                </span>
              )}
              {isPendingSync && (
                <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                  Pending sync
                </Badge>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 sm:hidden">
              {formattedDate}
            </p>
          </div>
          {(onEdit || onDelete) && (
            <div className="flex shrink-0 items-center gap-0.5 sm:hidden">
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
      </div>

      <div className="hidden shrink-0 text-right sm:block">
        <p className={cn('num whitespace-nowrap text-sm font-semibold', amountTone)}>
          {amountText}
        </p>
        <p className="text-xs text-slate-400 dark:text-slate-500">{formattedDate}</p>
      </div>

      {(onEdit || onDelete) && (
        <div className="hidden shrink-0 items-center gap-0.5 sm:flex">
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
