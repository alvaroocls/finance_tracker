import { useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Label } from '../ui/Label'
import { Modal } from '../ui/Modal'
import { Select } from '../ui/Select'
import { Textarea } from '../ui/Textarea'
import { useAccounts } from '../../hooks/useAccounts'
import { useCategories } from '../../hooks/useCategories'
import { useSaveRecurringTransaction } from '../../hooks/useRecurring'
import { looksLikeSalary } from '../../lib/dates'
import { formatAmountElement, formatNumber, parseAmount } from '../../lib/money'
import { cn } from '../../lib/cn'
import type { RecurringTransactionWithRelations, TransactionType } from '../../lib/types'

const schema = z
  .object({
    name: z.string().min(1, 'Enter a name (e.g. Internet bill)'),
    type: z.enum(['income', 'expense', 'transfer']),
    amount: z.string().refine((value) => parseAmount(value) > 0, 'Enter an amount greater than 0'),
    day_of_month: z.string().refine((value) => {
      const n = Number(value)
      return Number.isInteger(n) && n >= 1 && n <= 31
    }, 'Day must be between 1 and 31'),
    account_id: z.string().min(1, 'Select an account'),
    category_id: z.string(),
    transfer_account_id: z.string(),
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
  name: '',
  type: 'expense',
  amount: '',
  day_of_month: '1',
  account_id: '',
  category_id: '',
  transfer_account_id: '',
  note: '',
}

const TYPE_STYLES: Record<TransactionType, string> = {
  expense: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300',
  income: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300',
  transfer: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300',
}

interface RecurringFormProps {
  open: boolean
  onClose: () => void
  item?: RecurringTransactionWithRelations | null
}

export function RecurringForm({ open, onClose, item }: RecurringFormProps) {
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const save = useSaveRecurringTransaction()

  const activeAccounts = useMemo(
    () =>
      accounts.filter(
        (account) =>
          !account.archived ||
          account.id === item?.account_id ||
          account.id === item?.transfer_account_id,
      ),
    [accounts, item?.account_id, item?.transfer_account_id],
  )

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES })

  const type = watch('type')
  const accountId = watch('account_id')
  const categoryId = watch('category_id')
  const amountField = register('amount')

  useEffect(() => {
    if (!open) return
    if (item) {
      reset({
        name: item.name,
        type: item.type,
        amount: formatNumber(Number(item.amount)),
        day_of_month: String(item.day_of_month),
        account_id: item.account_id,
        category_id: item.category_id ?? '',
        transfer_account_id: item.transfer_account_id ?? '',
        note: item.note ?? '',
      })
    } else {
      reset(EMPTY_VALUES)
    }
  }, [open, item, reset])

  useEffect(() => {
    if (!open || item) return
    if (!accountId && activeAccounts.length > 0) {
      setValue('account_id', activeAccounts[0].id)
    }
  }, [open, item, activeAccounts, accountId, setValue])

  const filteredCategories = useMemo(() => {
    const matching = categories.filter((category) => category.type === type)
    if (type !== 'income') return matching
    return [...matching].sort((a, b) => {
      const aSalary = looksLikeSalary(a.name) ? 0 : 1
      const bSalary = looksLikeSalary(b.name) ? 0 : 1
      if (aSalary !== bSalary) return aSalary - bSalary
      return a.name.localeCompare(b.name)
    })
  }, [categories, type])

  const onSubmit = handleSubmit((values) => {
    save.mutate(
      {
        id: item?.id,
        name: values.name.trim(),
        type: values.type,
        amount: parseAmount(values.amount),
        day_of_month: Number(values.day_of_month),
        account_id: values.account_id,
        category_id: values.type === 'transfer' ? null : values.category_id || null,
        transfer_account_id:
          values.type === 'transfer' ? values.transfer_account_id || null : null,
        note: values.note.trim() || null,
        active: item?.active ?? true,
      },
      {
        onSuccess: () => {
          toast.success(item ? 'Recurring template updated' : 'Recurring template added')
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
      title={item ? 'Edit recurring template' : 'New recurring template'}
      description="Monthly bills, subscriptions, or regular income you can log in one tap."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="recurring-form" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <form id="recurring-form" onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {(['expense', 'income', 'transfer'] as TransactionType[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setValue('type', option)
                setValue('category_id', '')
                setValue('transfer_account_id', '')
              }}
              className={cn(
                'cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition-all active:scale-[0.98]',
                type === option
                  ? TYPE_STYLES[option]
                  : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/5',
              )}
            >
              {option}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="rec-name">Name</Label>
          <Input id="rec-name" placeholder="e.g. Internet bill, Salary" {...register('name')} />
          {errors.name && <p className="text-xs text-rose-500">{errors.name.message}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="rec-amount">Amount</Label>
            <Input
              id="rec-amount"
              inputMode="decimal"
              placeholder="0"
              {...amountField}
              onChange={(event) => {
                formatAmountElement(event.currentTarget)
                amountField.onChange(event)
              }}
            />
            {errors.amount && <p className="text-xs text-rose-500">{errors.amount.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rec-day">Day of month (1–31)</Label>
            <Input id="rec-day" inputMode="numeric" placeholder="1" {...register('day_of_month')} />
            {errors.day_of_month && (
              <p className="text-xs text-rose-500">{errors.day_of_month.message}</p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="rec-account">{type === 'transfer' ? 'From account' : 'Account'}</Label>
          <Select id="rec-account" {...register('account_id')}>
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

        {type === 'transfer' ? (
          <div className="space-y-1.5">
            <Label htmlFor="rec-transfer-account">To account</Label>
            <Select id="rec-transfer-account" {...register('transfer_account_id')}>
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
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="rec-category">Category</Label>
            <input id="rec-category" type="hidden" {...register('category_id')} />
            <div className="flex flex-wrap gap-1.5">
              {filteredCategories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() =>
                    setValue('category_id', category.id, { shouldValidate: true })
                  }
                  className={cn(
                    'flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                    categoryId === category.id
                      ? 'border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5',
                  )}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: category.color }}
                  />
                  {category.name}
                </button>
              ))}
            </div>
            {errors.category_id && (
              <p className="text-xs text-rose-500">{errors.category_id.message}</p>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="rec-note">Note</Label>
          <Textarea id="rec-note" placeholder="Optional note" rows={2} {...register('note')} />
        </div>
      </form>
    </Modal>
  )
}
