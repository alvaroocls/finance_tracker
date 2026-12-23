import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { addDays } from 'date-fns'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  Mail,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Label } from '../ui/Label'
import { Modal } from '../ui/Modal'
import { Select } from '../ui/Select'
import { Spinner } from '../ui/Spinner'
import { Textarea } from '../ui/Textarea'
import { useAccounts } from '../../hooks/useAccounts'
import { useCategories } from '../../hooks/useCategories'
import { useIsMobile } from '../../hooks/useIsMobile'
import { usePendingClassification } from '../../hooks/usePendingTransactions'
import { useSaveTransaction } from '../../hooks/useTransactions'
import { getCategoryIcon } from '../../lib/categoryIcons'
import { cn } from '../../lib/cn'
import { isoDate, looksLikeSalary, todayISO } from '../../lib/dates'
import { resolveDefaultAccount } from '../../lib/defaultAccount'
import { matchPendingCategory, resolvePendingAccount } from '../../lib/geminiClassify'
import { formatAmountElement, formatIDR, formatNumber, parseAmount } from '../../lib/money'
import type {
  Category,
  PendingTransaction,
  TransactionType,
  TransactionWithRelations,
} from '../../lib/types'

const schema = z
  .object({
    type: z.enum(['income', 'expense', 'transfer']),
    amount: z.string().refine((value) => parseAmount(value) > 0, 'Enter an amount greater than 0'),
    date: z.string().min(1, 'Pick a date'),
    account_id: z.string().min(1, 'Select an account'),
    category_id: z.string(),
    transfer_account_id: z.string(),
    admin_fee: z.string(),
    admin_fee_category_id: z.string(),
    note: z.string(),
  })
  .superRefine((values, ctx) => {
    if (values.type === 'transfer') {
      if (!values.transfer_account_id) {
        ctx.addIssue({
          code: 'custom',
          path: ['transfer_account_id'],
          message: 'Choose a destination account',
        })
      } else if (values.transfer_account_id === values.account_id) {
        ctx.addIssue({
          code: 'custom',
          path: ['transfer_account_id'],
          message: 'Destination must differ from the source account',
        })
      }
    } else if (!values.category_id) {
      ctx.addIssue({ code: 'custom', path: ['category_id'], message: 'Choose a category' })
    }
  })

type FormValues = z.infer<typeof schema>

const EMPTY_VALUES: FormValues = {
  type: 'expense',
  amount: '',
  date: todayISO(),
  account_id: '',
  category_id: '',
  transfer_account_id: '',
  admin_fee: '',
  admin_fee_category_id: '',
  note: '',
}

interface TransactionFormProps {
  open: boolean
  onClose: () => void
  transaction?: TransactionWithRelations | null
  pendingTransaction?: PendingTransaction | null
  onPendingApproved?: (id: string) => void
  defaultType?: TransactionType
}

const TYPE_OPTIONS: Array<{
  value: TransactionType
  label: string
  icon: typeof ArrowUpRight
  activeClass: string
}> = [
  {
    value: 'expense',
    label: 'Expense',
    icon: ArrowUpRight,
    activeClass:
      'bg-white text-rose-600 shadow-xs ring-1 ring-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
  },
  {
    value: 'income',
    label: 'Income',
    icon: ArrowDownLeft,
    activeClass:
      'bg-white text-emerald-600 shadow-xs ring-1 ring-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  },
  {
    value: 'transfer',
    label: 'Transfer',
    icon: ArrowLeftRight,
    activeClass:
      'bg-white text-sky-600 shadow-xs ring-1 ring-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30',
  },
]

const EXPENSE_CATEGORY_PRIORITY = [
  /food|dining|makan/i,
  /transport|bensin|fuel|gojek|grab|ojol/i,
  /laundry|cuci/i,
  /bill|utilit|tagihan|listrik|internet/i,
  /entertain|hiburan|game|nonton/i,
  /grocer|mart|supermarket|pasar/i,
]

function expenseCategoryRank(name: string): number {
  const idx = EXPENSE_CATEGORY_PRIORITY.findIndex((pattern) => pattern.test(name))
  return idx === -1 ? EXPENSE_CATEGORY_PRIORITY.length : idx
}

const AMOUNT_PRESETS: Record<TransactionType, Array<{ label: string; value: number }>> = {
  expense: [
    { label: '10k', value: 10_000 },
    { label: '15k', value: 15_000 },
    { label: '20k', value: 20_000 },
    { label: '25k', value: 25_000 },
    { label: '50k', value: 50_000 },
    { label: '100k', value: 100_000 },
  ],
  income: [
    { label: '100k', value: 100_000 },
    { label: '250k', value: 250_000 },
    { label: '500k', value: 500_000 },
    { label: '1jt', value: 1_000_000 },
    { label: '5jt', value: 5_000_000 },
    { label: '10jt', value: 10_000_000 },
  ],
  transfer: [
    { label: '50k', value: 50_000 },
    { label: '100k', value: 100_000 },
    { label: '250k', value: 250_000 },
    { label: '500k', value: 500_000 },
    { label: '1jt', value: 1_000_000 },
    { label: '2jt', value: 2_000_000 },
  ],
}

const ADMIN_FEE_PRESETS = [
  { label: 'Free', value: 0 },
  { label: '1k', value: 1_000 },
  { label: '2,5k', value: 2_500 },
  { label: '6,5k', value: 6_500 },
]

const AMOUNT_STEPS: Record<TransactionType, Array<{ label: string; delta: number }>> = {
  expense: [
    { label: '-5k', delta: -5_000 },
    { label: '-1k', delta: -1_000 },
    { label: '+1k', delta: 1_000 },
    { label: '+5k', delta: 5_000 },
    { label: '+10k', delta: 10_000 },
  ],
  income: [
    { label: '-50k', delta: -50_000 },
    { label: '-10k', delta: -10_000 },
    { label: '+10k', delta: 10_000 },
    { label: '+50k', delta: 50_000 },
    { label: '+100k', delta: 100_000 },
  ],
  transfer: [
    { label: '-50k', delta: -50_000 },
    { label: '-10k', delta: -10_000 },
    { label: '+10k', delta: 10_000 },
    { label: '+50k', delta: 50_000 },
    { label: '+100k', delta: 100_000 },
  ],
}

const CategoryTile = memo(function CategoryTile({
  category,
  active,
  onSelect,
}: {
  category: Category
  active: boolean
  onSelect: (categoryId: string) => void
}) {
  const Icon = getCategoryIcon(category.name, category.type)
  return (
    <button
      type="button"
      onClick={() => onSelect(category.id)}
      className={cn(
        'relative flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border p-2.5 text-center transition-[color,background-color,border-color,transform] active:scale-95',
        active
          ? 'border-blue-400 bg-blue-50/90 text-blue-700 ring-2 ring-blue-500/20 dark:border-blue-400/60 dark:bg-blue-500/15 dark:text-blue-200'
          : 'border-slate-200/80 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-white/[0.07]',
      )}
    >
      {active && (
        <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white">
          <Check className="h-2.5 w-2.5" />
        </span>
      )}
      <span
        className="flex h-9 w-9 items-center justify-center rounded-xl ring-1 ring-inset ring-slate-900/5 dark:ring-white/10"
        style={{ backgroundColor: `${category.color}1f`, color: category.color }}
      >
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="line-clamp-2 w-full text-[11px] font-semibold leading-tight">
        {category.name}
      </span>
    </button>
  )
})

export function TransactionForm({
  open,
  onClose,
  transaction,
  pendingTransaction,
  onPendingApproved,
  defaultType,
}: TransactionFormProps) {
  const isMobile = useIsMobile()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const save = useSaveTransaction()
  const carouselRef = useRef<HTMLDivElement>(null)
  const scrollRafRef = useRef<number | null>(null)
  const [activeSlide, setActiveSlide] = useState(0)
  const appliedAiRef = useRef<{ id: string; updatedAt: number } | null>(null)
  const manualClassifyRef = useRef(false)

  const activeAccounts = useMemo(
    () =>
      accounts.filter(
        (account) =>
          !account.archived ||
          account.id === transaction?.account_id ||
          account.id === transaction?.transfer_account_id,
      ),
    [accounts, transaction?.account_id, transaction?.transfer_account_id],
  )

  const {
    register,
    handleSubmit,
    reset,
    watch,
    getValues,
    setValue,
    formState: { errors, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY_VALUES,
  })
  const isDirtyRef = useRef(isDirty)
  isDirtyRef.current = isDirty

  const type = watch('type')
  const rawAmount = watch('amount')
  const dateValue = watch('date')
  const accountId = watch('account_id')
  const categoryId = watch('category_id')
  const transferAccountId = watch('transfer_account_id')
  const rawAdminFee = watch('admin_fee')
  const numericAmount = parseAmount(rawAmount)
  const numericAdminFee = parseAmount(rawAdminFee)

  const expenseCategories = useMemo(
    () => categories.filter((category) => category.type === 'expense'),
    [categories],
  )
  const defaultAdminFeeCategoryId = useMemo(
    () =>
      expenseCategories.find((c) => /admin|fee|biaya|bank/i.test(c.name))?.id ??
      expenseCategories.find((c) => /other/i.test(c.name))?.id ??
      expenseCategories.find((c) => /bill|utilit/i.test(c.name))?.id ??
      expenseCategories[0]?.id ??
      '',
    [expenseCategories],
  )

  const today = todayISO()
  const yesterday = isoDate(addDays(new Date(), -1))

  const isReviewingPending = Boolean(pendingTransaction && !transaction)
  const aiQuery = usePendingClassification(
    open && isReviewingPending ? pendingTransaction : null,
    activeAccounts,
    categories,
  )

  useEffect(() => {
    if (!open) {
      appliedAiRef.current = null
      manualClassifyRef.current = false
      return
    }
    appliedAiRef.current = null
    manualClassifyRef.current = false
    isDirtyRef.current = false
    if (transaction) {
      reset({
        type: transaction.type,
        amount: formatNumber(Number(transaction.amount)),
        date: transaction.date,
        account_id: transaction.account_id,
        category_id: transaction.category_id ?? '',
        transfer_account_id: transaction.transfer_account_id ?? '',
        admin_fee: '',
        admin_fee_category_id: '',
        note: transaction.note ?? '',
      })
    } else if (pendingTransaction) {
      const { resolvedAccount } = resolvePendingAccount({
        pending: pendingTransaction,
        accounts: activeAccounts,
      })
      const matchedCategoryId = matchPendingCategory(pendingTransaction, categories)
      const parsedAmount =
        pendingTransaction.amount !== null && Number(pendingTransaction.amount) > 0
          ? formatNumber(Number(pendingTransaction.amount))
          : ''
      reset({
        ...EMPTY_VALUES,
        type: pendingTransaction.type,
        amount: parsedAmount,
        date: pendingTransaction.date || todayISO(),
        account_id: resolvedAccount?.id ?? '',
        category_id: matchedCategoryId,
        admin_fee_category_id: defaultAdminFeeCategoryId,
        note:
          pendingTransaction.note?.trim() ||
          pendingTransaction.merchant?.trim() ||
          pendingTransaction.raw_subject?.trim() ||
          '',
      })
    } else {
      reset({
        ...EMPTY_VALUES,
        type: defaultType ?? 'expense',
        date: todayISO(),
        account_id: resolveDefaultAccount(activeAccounts)?.id ?? '',
        admin_fee_category_id: defaultAdminFeeCategoryId,
      })
    }
    // Intentionally omit activeAccounts/categories so background refetches don't reset edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, transaction, pendingTransaction, defaultType, defaultAdminFeeCategoryId, reset])

  useEffect(() => {
    if (!open || !isReviewingPending || !pendingTransaction || !aiQuery.data) return
    if (
      appliedAiRef.current?.id === pendingTransaction.id &&
      appliedAiRef.current.updatedAt === aiQuery.dataUpdatedAt
    ) {
      return
    }

    appliedAiRef.current = { id: pendingTransaction.id, updatedAt: aiQuery.dataUpdatedAt }
    const shouldApply = manualClassifyRef.current || !isDirtyRef.current
    manualClassifyRef.current = false
    if (!shouldApply) return

    const result = aiQuery.data
    setValue('type', result.type, { shouldValidate: true })
    if (result.amount !== null) {
      setValue('amount', formatNumber(result.amount), { shouldValidate: true })
    }
    if (result.date) {
      setValue('date', result.date, { shouldValidate: true })
    }
    if (
      result.account_id &&
      result.confidence !== 'low' &&
      activeAccounts.some((acc) => acc.id === result.account_id)
    ) {
      setValue('account_id', result.account_id, { shouldValidate: true })
    }
    if (result.type === 'transfer') {
      setValue('category_id', '')
      if (result.transfer_account_id) {
        setValue('transfer_account_id', result.transfer_account_id, { shouldValidate: true })
      }
    } else {
      setValue('transfer_account_id', '')
      if (result.category_id) {
        setValue('category_id', result.category_id, { shouldValidate: true })
      }
    }
    if (result.note) {
      setValue('note', result.note)
    }
  }, [
    open,
    isReviewingPending,
    pendingTransaction,
    aiQuery.data,
    aiQuery.dataUpdatedAt,
    activeAccounts,
    setValue,
  ])

  useEffect(() => {
    if (!open || transaction) return
    if (!getValues('account_id') && activeAccounts.length > 0) {
      const nextAccount = pendingTransaction
        ? resolvePendingAccount({
            pending: pendingTransaction,
            ai: aiQuery.data,
            accounts: activeAccounts,
          }).resolvedAccount
        : resolveDefaultAccount(activeAccounts)
      if (nextAccount) {
        setValue('account_id', nextAccount.id)
      }
    }
    if (!getValues('admin_fee_category_id') && defaultAdminFeeCategoryId) {
      setValue('admin_fee_category_id', defaultAdminFeeCategoryId)
    }
  }, [
    open,
    transaction,
    pendingTransaction,
    aiQuery.data,
    activeAccounts,
    defaultAdminFeeCategoryId,
    getValues,
    setValue,
  ])

  const filteredCategories = useMemo(() => {
    const matching = categories.filter((category) => category.type === type)
    if (type === 'income') {
      return [...matching].sort((a, b) => {
        const aSalary = looksLikeSalary(a.name) ? 0 : 1
        const bSalary = looksLikeSalary(b.name) ? 0 : 1
        if (aSalary !== bSalary) return aSalary - bSalary
        return a.name.localeCompare(b.name)
      })
    }
    if (type === 'expense') {
      return [...matching].sort((a, b) => {
        const diff = expenseCategoryRank(a.name) - expenseCategoryRank(b.name)
        return diff !== 0 ? diff : a.name.localeCompare(b.name)
      })
    }
    return matching
  }, [categories, type])

  const categorySlides = useMemo(() => {
    const slides: Category[][] = []
    for (let index = 0; index < filteredCategories.length; index += 3) {
      slides.push(filteredCategories.slice(index, index + 3))
    }
    return slides
  }, [filteredCategories])

  useEffect(() => {
    if (!open) return
    const targetCategoryId =
      categoryId ||
      (transaction && type === transaction.type
        ? transaction.category_id
        : pendingTransaction && type === pendingTransaction.type
          ? matchPendingCategory(pendingTransaction, categories)
          : null)
    const selectedIndex = targetCategoryId
      ? filteredCategories.findIndex((category) => category.id === targetCategoryId)
      : -1
    const targetSlide = selectedIndex >= 0 ? Math.floor(selectedIndex / 3) : 0
    const frame = requestAnimationFrame(() => {
      const el = carouselRef.current
      if (el) {
        el.scrollTo({ left: targetSlide * el.clientWidth, behavior: 'auto' })
      }
      setActiveSlide(targetSlide)
    })
    return () => cancelAnimationFrame(frame)
  }, [open, type, categoryId, transaction, pendingTransaction, categories, filteredCategories])

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current)
      }
    }
  }, [])

  const handleCarouselScroll = () => {
    if (scrollRafRef.current !== null) return
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null
      const el = carouselRef.current
      if (!el || el.clientWidth === 0) return
      const next = Math.round(el.scrollLeft / el.clientWidth)
      setActiveSlide((prev) => (prev === next ? prev : next))
    })
  }

  const handleSelectCategory = useCallback(
    (id: string) => {
      setValue('category_id', id, { shouldValidate: true })
    },
    [setValue],
  )

  const scrollToSlide = (index: number) => {
    const el = carouselRef.current
    if (!el) return
    el.scrollTo({ left: index * el.clientWidth, behavior: 'smooth' })
    setActiveSlide(index)
  }

  const setFormattedAmount = (value: number) => {
    setValue('amount', value <= 0 ? '' : formatNumber(value), {
      shouldValidate: true,
      shouldDirty: true,
    })
  }

  const adjustAmount = (delta: number) => {
    const next = Math.max(0, numericAmount + delta)
    setFormattedAmount(next)
  }

  const amountField = register('amount')
  const adminFeeField = register('admin_fee')

  const setFormattedAdminFee = (value: number) => {
    setValue('admin_fee', value <= 0 ? '' : formatNumber(value), {
      shouldValidate: true,
      shouldDirty: true,
    })
  }

  const fromAccountName =
    activeAccounts.find((account) => account.id === accountId)?.name ?? 'source account'

  const onSubmit = handleSubmit((values) => {
    const adminFeeValue =
      values.type === 'transfer' && !transaction ? parseAmount(values.admin_fee) : 0
    const hasAdminFee = adminFeeValue > 0
    const fromAccount = activeAccounts.find((account) => account.id === values.account_id)
    const toAccount = activeAccounts.find((account) => account.id === values.transfer_account_id)

    save.mutate(
      {
        id: transaction?.id,
        type: values.type,
        amount: parseAmount(values.amount),
        date: values.date,
        account_id: values.account_id,
        category_id: values.type === 'transfer' ? null : values.category_id || null,
        transfer_account_id:
          values.type === 'transfer' ? values.transfer_account_id || null : null,
        note: values.note.trim() || null,
        admin_fee: hasAdminFee ? adminFeeValue : undefined,
        admin_fee_category_id: hasAdminFee ? values.admin_fee_category_id || null : undefined,
        admin_fee_note: hasAdminFee
          ? fromAccount && toAccount
            ? `Admin fee: ${fromAccount.name} → ${toAccount.name}`
            : 'Transfer admin fee'
          : undefined,
      },
      {
        onSuccess: (result) => {
          if (isReviewingPending && pendingTransaction) {
            onPendingApproved?.(pendingTransaction.id)
          }
          if (result?.queued) {
            toast.info('Saved offline — will sync when online')
          } else {
            toast.success(
              transaction
                ? 'Transaction updated'
                : isReviewingPending
                  ? 'Transaction approved & logged'
                  : hasAdminFee
                    ? 'Transfer & admin fee added'
                    : 'Transaction added',
            )
          }
          onClose()
        },
        onError: (error) => toast.error(error.message),
      },
    )
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        transaction
          ? 'Edit transaction'
          : isReviewingPending
            ? 'Review transaction'
            : 'Add transaction'
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="transaction-form" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : isReviewingPending ? 'Approve & save' : 'Save'}
          </Button>
        </>
      }
    >
      <form id="transaction-form" onSubmit={onSubmit} className="space-y-4">
        {isReviewingPending && pendingTransaction && (
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/75 p-3 text-xs dark:border-amber-500/25 dark:bg-amber-500/10">
            <div className="flex items-start gap-2">
              <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="truncate font-semibold text-amber-950 dark:text-amber-100">
                  {pendingTransaction.raw_subject || pendingTransaction.merchant || 'Detected email'}
                </p>
                {pendingTransaction.raw_sender && (
                  <p className="truncate text-[11px] text-amber-800/80 dark:text-amber-200/80">
                    From: {pendingTransaction.raw_sender}
                  </p>
                )}
                {pendingTransaction.raw_snippet && (
                  <p className="line-clamp-2 pt-0.5 text-[11px] text-amber-900/75 dark:text-amber-200/70">
                    {pendingTransaction.raw_snippet}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/60 pt-2 dark:border-amber-500/20">
              {aiQuery.isFetching ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                  <Spinner className="h-3 w-3" /> Classifying with Gemini…
                </span>
              ) : aiQuery.data ? (
                <>
                  <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      Auto-classified by Gemini
                      {aiQuery.data.reason ? ` — ${aiQuery.data.reason}` : ''}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      manualClassifyRef.current = true
                      void aiQuery.refetch()
                    }}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-200/60 dark:text-amber-200 dark:hover:bg-amber-500/20"
                  >
                    <RefreshCw className="h-3 w-3" /> Re-run
                  </button>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate text-[11px] text-rose-600 dark:text-rose-300">
                    {aiQuery.error instanceof Error ? aiQuery.error.message : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      manualClassifyRef.current = true
                      void aiQuery.refetch()
                    }}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-amber-900/10 px-2.5 py-1 text-[11px] font-semibold text-amber-950 transition-colors hover:bg-amber-900/15 dark:bg-amber-400/15 dark:text-amber-100 dark:hover:bg-amber-400/25"
                  >
                    <Sparkles className="h-3 w-3" />{' '}
                    {aiQuery.isError ? 'Retry AI' : 'Auto-classify with AI'}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100/90 p-1 dark:bg-white/5">
          {TYPE_OPTIONS.map((option) => {
            const active = type === option.value
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  setValue('type', option.value)
                  setValue('category_id', '')
                  setValue('transfer_account_id', '')
                  if (option.value !== 'transfer') {
                    setValue('admin_fee', '')
                  }
                }}
                className={cn(
                  'flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-[color,background-color,border-color,transform] active:scale-[0.98]',
                  active
                    ? option.activeClass
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200',
                )}
              >
                <option.icon className="h-3.5 w-3.5" />
                {option.label}
              </button>
            )
          })}
        </div>

        <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex items-center justify-between">
            <Label htmlFor="amount" className="mb-0">
              Amount
            </Label>
            {rawAmount && (
              <button
                type="button"
                onClick={() => setFormattedAmount(0)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
              >
                <X className="h-3 w-3" /> Clear
              </button>
            )}
          </div>

          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-3.5 font-display text-base font-semibold text-slate-400 dark:text-slate-500">
              Rp
            </span>
            <Input
              id="amount"
              inputMode="numeric"
              placeholder="0"
              className="num h-12 rounded-xl pl-11 pr-3 font-display text-2xl font-bold tracking-tight"
              {...amountField}
              onChange={(event) => {
                formatAmountElement(event.currentTarget)
                amountField.onChange(event)
              }}
            />
          </div>
          {errors.amount && <p className="text-xs text-rose-500">{errors.amount.message}</p>}

          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {AMOUNT_PRESETS[type].map((preset) => {
              const active = numericAmount === preset.value
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setFormattedAmount(preset.value)}
                  className={cn(
                    'num cursor-pointer rounded-xl border px-2 py-2 text-xs font-semibold transition-[color,background-color,border-color,transform] active:scale-95',
                    active
                      ? 'border-blue-400 bg-blue-50 text-blue-700 ring-2 ring-blue-500/15 dark:border-blue-400/60 dark:bg-blue-500/15 dark:text-blue-300'
                      : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10',
                  )}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {AMOUNT_STEPS[type].map((step) => {
              const isNegative = step.delta < 0
              const disabled = isNegative && numericAmount === 0
              return (
                <button
                  key={step.label}
                  type="button"
                  disabled={disabled}
                  onClick={() => adjustAmount(step.delta)}
                  className={cn(
                    'num cursor-pointer rounded-xl border px-1.5 py-1.5 text-[11px] font-semibold transition-[color,background-color,border-color,transform] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40',
                    isNegative
                      ? 'border-rose-200/80 bg-rose-50/70 text-rose-600 hover:bg-rose-100/70 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20'
                      : 'border-emerald-200/80 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100/70 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20',
                  )}
                >
                  {step.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <Label htmlFor="date">Date</Label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setValue('date', yesterday, { shouldValidate: true })}
                  className={cn(
                    'cursor-pointer rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition-colors',
                    dateValue === yesterday
                      ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-400',
                  )}
                >
                  Yesterday
                </button>
                <button
                  type="button"
                  onClick={() => setValue('date', today, { shouldValidate: true })}
                  className={cn(
                    'cursor-pointer rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition-colors',
                    dateValue === today
                      ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-400',
                  )}
                >
                  Today
                </button>
              </div>
            </div>
            <Input id="date" type="date" {...register('date')} />
            {errors.date && <p className="text-xs text-rose-500">{errors.date.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="account_id">{type === 'transfer' ? 'From account' : 'Account'}</Label>
            <Select id="account_id" {...register('account_id')}>
              <option value="">Select…</option>
              {activeAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </Select>
            {errors.account_id && (
              <p className="text-xs text-rose-500">{errors.account_id.message}</p>
            )}
          </div>
        </div>

        {type === 'transfer' ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="transfer_account_id">To account</Label>
              <Select id="transfer_account_id" {...register('transfer_account_id')}>
                <option value="">Select…</option>
                {activeAccounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </Select>
              {errors.transfer_account_id && (
                <p className="text-xs text-rose-500">{errors.transfer_account_id.message}</p>
              )}
            </div>

            {!transaction && (
              <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="admin_fee" className="mb-0">
                    Admin fee
                  </Label>
                  <div className="flex flex-wrap items-center gap-1">
                    {ADMIN_FEE_PRESETS.map((preset) => {
                      const active = numericAdminFee === preset.value
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          onClick={() => setFormattedAdminFee(preset.value)}
                          className={cn(
                            'num cursor-pointer rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-[color,background-color,border-color,transform] active:scale-95',
                            active
                              ? 'border-blue-400 bg-blue-50 text-blue-700 ring-1 ring-blue-500/20 dark:border-blue-400/60 dark:bg-blue-500/15 dark:text-blue-300'
                              : 'border-slate-200/90 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10',
                          )}
                        >
                          {preset.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3 text-xs font-semibold text-slate-400 dark:text-slate-500">
                    Rp
                  </span>
                  <Input
                    id="admin_fee"
                    inputMode="numeric"
                    placeholder="0 (optional)"
                    className="num pl-9 pr-3"
                    {...adminFeeField}
                    onChange={(event) => {
                      formatAmountElement(event.currentTarget)
                      adminFeeField.onChange(event)
                    }}
                  />
                </div>

                {numericAdminFee > 0 && (
                  <div className="space-y-2 pt-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="admin_fee_category_id" className="mb-0 shrink-0 text-xs">
                        Fee category
                      </Label>
                      <Select
                        id="admin_fee_category_id"
                        className="h-8 max-w-52 text-xs"
                        {...register('admin_fee_category_id')}
                      >
                        <option value="">Uncategorized</option>
                        {expenseCategories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Total deducted from{' '}
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {fromAccountName}
                      </span>
                      :{' '}
                      <span className="num font-semibold text-slate-700 dark:text-slate-200">
                        {formatIDR(numericAmount + numericAdminFee)}
                      </span>{' '}
                      (fee logged as an expense
                      {transferAccountId ? '' : ' once destination is set'}).
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="category_id">Category</Label>
              <span className="text-[11px] text-slate-400">
                <span className="sm:hidden">
                  {categorySlides.length > 1 ? 'Swipe for more →' : 'Tap to choose'}
                </span>
                <span className="hidden sm:inline">
                  {type === 'income' ? 'Tap to choose income source' : 'Tap to choose category'}
                </span>
              </span>
            </div>
            <input id="category_id" type="hidden" {...register('category_id')} />

            {isMobile ? (
              <div>
                <div
                  ref={carouselRef}
                  onScroll={handleCarouselScroll}
                  className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
                >
                  {categorySlides.map((slide, slideIndex) => (
                    <div
                      key={slideIndex}
                      className="grid w-full shrink-0 snap-start grid-cols-3 gap-2 p-0.5"
                    >
                      {slide.map((category) => (
                        <CategoryTile
                          key={category.id}
                          category={category}
                          active={categoryId === category.id}
                          onSelect={handleSelectCategory}
                        />
                      ))}
                    </div>
                  ))}
                </div>
                {categorySlides.length > 1 && (
                  <div className="mt-2 flex items-center justify-center gap-1.5">
                    {categorySlides.map((_, index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={() => scrollToSlide(index)}
                        aria-label={`Category page ${index + 1}`}
                        className={cn(
                          'h-1.5 cursor-pointer rounded-full transition-[width,background-color]',
                          activeSlide === index
                            ? 'w-5 bg-blue-600 dark:bg-blue-400'
                            : 'w-1.5 bg-slate-300 dark:bg-white/20',
                        )}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid max-h-56 grid-cols-4 gap-2 overflow-y-auto p-0.5">
                {filteredCategories.map((category) => (
                  <CategoryTile
                    key={category.id}
                    category={category}
                    active={categoryId === category.id}
                    onSelect={handleSelectCategory}
                  />
                ))}
              </div>
            )}

            {filteredCategories.length === 0 && (
              <p className="text-xs text-slate-400">Add {type} categories in Settings.</p>
            )}
            {errors.category_id && (
              <p className="text-xs text-rose-500">{errors.category_id.message}</p>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="note">Note</Label>
          <Textarea id="note" placeholder="Optional note" rows={2} {...register('note')} />
        </div>
      </form>
    </Modal>
  )
}
