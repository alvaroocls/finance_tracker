import { useEffect } from 'react'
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
import { useCategories, useSaveCategory } from '../../hooks/useCategories'
import { useSaveTransaction } from '../../hooks/useTransactions'
import { parseAmount } from '../../lib/money'
import { todayISO } from '../../lib/dates'
import { cn } from '../../lib/cn'
import type { TransactionType, TransactionWithRelations } from '../../lib/types'

const schema = z
  .object({
    type: z.enum(['income', 'expense', 'transfer']),
    amount: z.string().refine((value) => parseAmount(value) > 0, 'Enter an amount greater than 0'),
    date: z.string().min(1, 'Pick a date'),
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
  type: 'expense',
  amount: '',
  date: todayISO(),
  account_id: '',
  category_id: '',
  transfer_account_id: '',
  note: '',
}

interface TransactionFormProps {
  open: boolean
  onClose: () => void
  transaction?: TransactionWithRelations | null
  defaultType?: TransactionType
}

const TYPE_STYLES: Record<TransactionType, string> = {
  expense: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300',
  income: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300',
  transfer: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300',
}

const INCOME_QUICK_CATEGORIES = [
  {
    name: 'Salary',
    color: '#10b981',
    matches: (name: string) => /salary|gaji|payroll|paycheck|upah/i.test(name),
  },
  {
    name: 'Others',
    color: '#84cc16',
    matches: (name: string) => name.startsWith('other'),
  },
]

export function TransactionForm({ open, onClose, transaction, defaultType }: TransactionFormProps) {
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const save = useSaveTransaction()
  const saveCategory = useSaveCategory()

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY_VALUES,
  })

  const type = watch('type')
  const accountId = watch('account_id')
  const categoryId = watch('category_id')

  useEffect(() => {
    if (!open) return
    if (transaction) {
      reset({
        type: transaction.type,
        amount: String(transaction.amount),
        date: transaction.date,
        account_id: transaction.account_id,
        category_id: transaction.category_id ?? '',
        transfer_account_id: transaction.transfer_account_id ?? '',
        note: transaction.note ?? '',
      })
    } else {
      reset({ ...EMPTY_VALUES, type: defaultType ?? 'expense', date: todayISO() })
    }
  }, [open, transaction, defaultType, reset])

  useEffect(() => {
    if (!open || transaction) return
    if (!accountId && accounts.length > 0) {
      setValue('account_id', accounts[0].id)
    }
  }, [open, transaction, accounts, accountId, setValue])

  const filteredCategories = categories.filter((category) => category.type === type)

  const findIncomeCategory = (matches: (name: string) => boolean) =>
    filteredCategories.find((category) => matches(category.name.trim().toLowerCase()))

  const selectIncomeCategory = async (item: (typeof INCOME_QUICK_CATEGORIES)[number]) => {
    const existing = findIncomeCategory(item.matches)
    if (existing) {
      setValue('category_id', existing.id, { shouldValidate: true })
      return
    }
    try {
      const id = await saveCategory.mutateAsync({
        name: item.name,
        type: 'income',
        color: item.color,
      })
      setValue('category_id', id, { shouldValidate: true })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create category')
    }
  }

  const onSubmit = handleSubmit((values) => {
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
      },
      {
        onSuccess: () => {
          toast.success(transaction ? 'Transaction updated' : 'Transaction added')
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
      title={transaction ? 'Edit transaction' : 'Add transaction'}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="transaction-form" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <form id="transaction-form" onSubmit={onSubmit} className="space-y-4">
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
          <Label htmlFor="amount">Amount</Label>
          <Input
            id="amount"
            inputMode="decimal"
            placeholder="0"
            autoFocus
            {...register('amount')}
          />
          {errors.amount && <p className="text-xs text-rose-500">{errors.amount.message}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="date">Date</Label>
            <Input id="date" type="date" {...register('date')} />
            {errors.date && <p className="text-xs text-rose-500">{errors.date.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="account_id">{type === 'transfer' ? 'From account' : 'Account'}</Label>
            <Select id="account_id" {...register('account_id')}>
              <option value="">Select…</option>
              {accounts.map((account) => (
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
          <div className="space-y-1.5">
            <Label htmlFor="transfer_account_id">To account</Label>
            <Select id="transfer_account_id" {...register('transfer_account_id')}>
              <option value="">Select…</option>
              {accounts.map((account) => (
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
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="category_id">Category</Label>
              <span className="text-[11px] text-slate-400">
                {type === 'income' ? 'Quick pick' : 'All categories'}
              </span>
            </div>
            <input id="category_id" type="hidden" {...register('category_id')} />
            <div className="flex flex-wrap gap-1.5">
              {type === 'income'
                ? INCOME_QUICK_CATEGORIES.map((item) => {
                    const matched = findIncomeCategory(item.matches)
                    const active = !!matched && categoryId === matched.id
                    return (
                      <button
                        key={item.name}
                        type="button"
                        disabled={saveCategory.isPending}
                        onClick={() => void selectIncomeCategory(item)}
                        className={cn(
                          'flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                          active
                            ? 'border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5',
                        )}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: matched?.color ?? item.color }}
                        />
                        {item.name}
                      </button>
                    )
                  })
                : filteredCategories.map((category) => (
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
            {type === 'expense' && filteredCategories.length === 0 && (
              <p className="text-xs text-slate-400">Add expense categories in Settings.</p>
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
