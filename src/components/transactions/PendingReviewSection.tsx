import { useMemo, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Mail,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { useAccounts } from '../../hooks/useAccounts'
import { useCategories } from '../../hooks/useCategories'
import {
  useBulkApprovePending,
  useBulkDismissPending,
  usePendingClassifications,
  type BulkApproveItem,
} from '../../hooks/usePendingTransactions'
import { getCategoryIcon } from '../../lib/categoryIcons'
import { cn } from '../../lib/cn'
import { formatDate, todayISO } from '../../lib/dates'
import { getDefaultAccountId } from '../../lib/defaultAccount'
import { matchPendingAccount, matchPendingCategory } from '../../lib/geminiClassify'
import { formatIDR } from '../../lib/money'
import type { PendingTransaction } from '../../lib/types'

interface PendingReviewSectionProps {
  items: PendingTransaction[]
  onReview: (item: PendingTransaction) => void
  onDismiss: (item: PendingTransaction) => void
  dismissingId?: string | null
  hideAmount?: boolean
}

const COLLAPSED_VISIBLE_LIMIT = 5

const SOURCE_LABELS: Record<string, string> = {
  gmail: 'Gmail',
}

export function PendingReviewSection({
  items,
  onReview,
  onDismiss,
  dismissingId,
  hideAmount = false,
}: PendingReviewSectionProps) {
  const [expanded, setExpanded] = useState(true)
  const [showAll, setShowAll] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const bulkApprove = useBulkApprovePending()
  const bulkDismiss = useBulkDismissPending()
  const activeAccounts = useMemo(() => accounts.filter((acc) => !acc.archived), [accounts])

  const visibleItems = useMemo(
    () => (showAll ? items : items.slice(0, COLLAPSED_VISIBLE_LIMIT)),
    [items, showAll],
  )
  const hiddenCount = items.length - visibleItems.length
  const aiMap = usePendingClassifications(visibleItems, activeAccounts, categories)

  const defaultAccount = useMemo(() => {
    const savedDefaultId = getDefaultAccountId()
    return (
      (savedDefaultId ? activeAccounts.find((acc) => acc.id === savedDefaultId) : undefined) ??
      activeAccounts[0]
    )
  }, [activeAccounts])

  const resolvedEntries = useMemo(
    () =>
      visibleItems.map((item) => {
        const aiEntry = aiMap.get(item.id)
        const ai = aiEntry?.data
        const aiLoading = Boolean(aiEntry?.isLoading)
        const displayType = ai?.type ?? item.type
        const displayAmount =
          item.amount !== null && Number(item.amount) > 0
            ? Number(item.amount)
            : (ai?.amount ?? null)
        const matchedAccount =
          (ai?.account_id
            ? activeAccounts.find((acc) => acc.id === ai.account_id)
            : undefined) ??
          (item.account_hint
            ? activeAccounts.find(
                (acc) => acc.id === matchPendingAccount(item.account_hint, activeAccounts),
              )
            : undefined)
        const resolvedAccount = matchedAccount ?? defaultAccount
        const matchedCategory =
          displayType === 'transfer'
            ? undefined
            : ((ai?.category_id
                ? categories.find((cat) => cat.id === ai.category_id && cat.type === displayType)
                : undefined) ??
              categories.find((cat) => cat.id === matchPendingCategory(item, categories)))
        const resolvedTransferAccountId =
          displayType === 'transfer' &&
          ai?.transfer_account_id &&
          ai.transfer_account_id !== resolvedAccount?.id
            ? ai.transfer_account_id
            : null
        const resolvedDate = ai?.date ?? (item.date || todayISO())
        const resolvedNote =
          ai?.note?.trim() ||
          item.note?.trim() ||
          item.merchant?.trim() ||
          item.raw_subject?.trim() ||
          null

        return {
          item,
          ai,
          aiLoading,
          displayType,
          displayAmount,
          matchedAccount,
          resolvedAccount,
          matchedCategory,
          resolvedTransferAccountId,
          resolvedDate,
          resolvedNote,
        }
      }),
    [visibleItems, aiMap, activeAccounts, defaultAccount, categories],
  )

  const visibleIdSet = useMemo(
    () => new Set(visibleItems.map((item) => item.id)),
    [visibleItems],
  )
  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => visibleIdSet.has(id)),
    [selectedIds, visibleIdSet],
  )
  const activeSelectedSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds])

  if (items.length === 0) return null

  const selectedCount = activeSelectedIds.length
  const allVisibleSelected =
    visibleItems.length > 0 && visibleItems.every((item) => activeSelectedSet.has(item.id))
  const isBulkBusy = bulkApprove.isPending || bulkDismiss.isPending

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds([])
    } else {
      setSelectedIds(visibleItems.map((item) => item.id))
    }
  }

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const handleBulkDismiss = () => {
    if (activeSelectedIds.length === 0) return
    const targetIds = [...activeSelectedIds]
    bulkDismiss.mutate(targetIds, {
      onSuccess: () => {
        setSelectedIds([])
        toast.success(
          `Dismissed ${targetIds.length} pending ${targetIds.length === 1 ? 'item' : 'items'}`,
        )
      },
      onError: (error) => toast.error(error.message),
    })
  }

  const handleBulkApprove = () => {
    if (activeSelectedIds.length === 0) return
    const approvable: BulkApproveItem[] = []
    const skippedIds: string[] = []

    for (const entry of resolvedEntries) {
      if (!activeSelectedSet.has(entry.item.id)) continue
      const amount = entry.displayAmount
      const accountId = entry.resolvedAccount?.id
      const transferOk =
        entry.displayType !== 'transfer' ||
        (Boolean(entry.resolvedTransferAccountId) && entry.resolvedTransferAccountId !== accountId)

      if (!amount || amount <= 0 || !accountId || !transferOk) {
        skippedIds.push(entry.item.id)
        continue
      }

      approvable.push({
        pendingId: entry.item.id,
        type: entry.displayType,
        amount,
        date: entry.resolvedDate,
        account_id: accountId,
        category_id: entry.displayType === 'transfer' ? null : (entry.matchedCategory?.id ?? null),
        transfer_account_id:
          entry.displayType === 'transfer' ? entry.resolvedTransferAccountId : null,
        note: entry.resolvedNote,
      })
    }

    if (approvable.length === 0) {
      toast.warning(
        activeAccounts.length === 0
          ? 'Add an active account first before approving transactions'
          : 'Selected items need an amount or transfer destination — click Review',
      )
      return
    }

    bulkApprove.mutate(approvable, {
      onSuccess: () => {
        setSelectedIds(skippedIds)
        if (skippedIds.length > 0) {
          toast.success(
            `Approved ${approvable.length} ${approvable.length === 1 ? 'transaction' : 'transactions'} (${skippedIds.length} skipped — click Review to complete)`,
          )
        } else {
          toast.success(
            `Approved & logged ${approvable.length} ${approvable.length === 1 ? 'transaction' : 'transactions'}`,
          )
        }
      },
      onError: (error) => toast.error(error.message),
    })
  }

  return (
    <section
      aria-label="Pending transactions for review"
      className="mb-4 overflow-hidden rounded-[20px] border border-amber-200/80 bg-white shadow-soft dark:border-amber-500/25 dark:bg-[#141720]"
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-amber-50/40 dark:hover:bg-amber-500/[0.05]"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
            <Mail className="h-4 w-4" />
          </span>
          <span className="truncate text-sm font-semibold text-slate-950 dark:text-slate-100">
            Pending review
          </span>
          <Badge variant="warning">{items.length}</Badge>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
          {expanded ? (
            <>
              Hide <ChevronUp className="h-4 w-4" />
            </>
          ) : (
            <>
              Show <ChevronDown className="h-4 w-4" />
            </>
          )}
        </span>
      </button>

      {expanded && (
        <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-white/[0.08] dark:border-white/[0.08]">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 px-4 py-2 dark:bg-white/[0.02]">
            <label className="inline-flex cursor-pointer select-none items-center gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAll}
                disabled={isBulkBusy}
                className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-slate-950 dark:border-white/25 dark:accent-white"
              />
              <span>
                {selectedCount > 0 ? `${selectedCount} selected` : 'Select all'}
              </span>
            </label>

            {selectedCount > 0 && (
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleBulkDismiss}
                  disabled={isBulkBusy}
                >
                  {bulkDismiss.isPending ? 'Dismissing…' : `Dismiss (${selectedCount})`}
                </Button>
                <Button size="sm" onClick={handleBulkApprove} disabled={isBulkBusy}>
                  <Check className="h-3.5 w-3.5" />
                  {bulkApprove.isPending ? 'Approving…' : `Approve (${selectedCount})`}
                </Button>
              </div>
            )}
          </div>

          {resolvedEntries.map((entry) => {
            const {
              item,
              ai,
              aiLoading,
              displayType,
              displayAmount,
              matchedAccount,
              matchedCategory,
            } = entry
            const hasAmount = displayAmount !== null && displayAmount > 0
            const title = item.merchant || item.raw_subject || item.note || 'Detected transaction'
            const sourceLabel = SOURCE_LABELS[item.source] ?? item.source
            const isDismissing = dismissingId === item.id || isBulkBusy
            const isSelected = activeSelectedSet.has(item.id)

            const accountLabel = matchedAccount?.name ?? item.account_hint ?? sourceLabel
            const accountColor = matchedAccount?.color || '#6366f1'
            const isIncome = displayType === 'income'
            const isTransfer = displayType === 'transfer'
            const useCategoryStyle = !isTransfer && Boolean(matchedCategory)
            const categoryColor = matchedCategory?.color || '#94a3b8'
            const Icon = isTransfer
              ? ArrowLeftRight
              : matchedCategory
                ? getCategoryIcon(matchedCategory.name, isIncome ? 'income' : 'expense')
                : aiLoading
                  ? Sparkles
                  : isIncome
                    ? ArrowDownLeft
                    : ArrowUpRight

            const iconTone = isIncome
              ? 'bg-blue-500/12 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
              : isTransfer
                ? 'bg-slate-900/[0.06] text-slate-600 dark:bg-white/10 dark:text-slate-300'
                : aiLoading
                  ? 'bg-amber-500/12 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300'
                  : 'bg-rose-500/12 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'

            const amountTone = isIncome
              ? 'text-blue-600 dark:text-blue-400'
              : isTransfer
                ? 'text-slate-700 dark:text-slate-200'
                : 'text-rose-500 dark:text-rose-400'

            return (
              <div
                key={item.id}
                className={cn(
                  'flex flex-col gap-2.5 px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between',
                  isSelected && 'bg-amber-50/45 dark:bg-amber-500/[0.06]',
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelectItem(item.id)}
                    disabled={isBulkBusy}
                    aria-label={`Select ${title}`}
                    className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 accent-slate-950 dark:border-white/25 dark:accent-white"
                  />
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
                    title={matchedCategory?.name ?? (isTransfer ? 'Transfer' : displayType)}
                  >
                    <Icon
                      className={cn(
                        'h-[18px] w-[18px]',
                        aiLoading && !matchedCategory && !isTransfer && 'animate-pulse',
                      )}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-[14px] font-semibold leading-snug text-slate-950 dark:text-slate-100">
                        {title}
                      </p>
                      {hasAmount ? (
                        <span className={cn('num text-[14px] font-semibold', amountTone)}>
                          {hideAmount
                            ? '••••••'
                            : `${isIncome ? '+' : isTransfer ? '' : '-'}${formatIDR(displayAmount)}`}
                        </span>
                      ) : (
                        <Badge variant="warning">Needs amount</Badge>
                      )}
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: accountColor }}
                        />
                        <span className="truncate">{accountLabel}</span>
                      </span>
                      {!isTransfer && (
                        <span className="truncate text-slate-400 dark:text-slate-500">
                          ·{' '}
                          {aiLoading && !matchedCategory
                            ? 'Classifying…'
                            : matchedCategory?.name ?? 'Uncategorized'}
                        </span>
                      )}
                      {isTransfer && (
                        <span className="truncate text-slate-400 dark:text-slate-500">
                          · Transfer
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        · {formatDate(ai?.date ?? item.date)}
                      </span>
                    </div>

                    {(item.raw_snippet || item.raw_subject) && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-400 dark:text-slate-500">
                        {item.raw_snippet || item.raw_subject}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-end gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onDismiss(item)}
                    disabled={isDismissing}
                  >
                    {isDismissing ? 'Dismissing…' : 'Dismiss'}
                  </Button>
                  <Button size="sm" onClick={() => onReview(item)} disabled={isDismissing}>
                    Review
                  </Button>
                </div>
              </div>
            )
          })}

          {hiddenCount > 0 && (
            <div className="px-4 py-2 text-center">
              <Button variant="ghost" size="sm" onClick={() => setShowAll(true)}>
                Show {hiddenCount} more
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
