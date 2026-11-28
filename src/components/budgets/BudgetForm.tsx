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
import { useCategories } from '../../hooks/useCategories'
import { useSaveBudget } from '../../hooks/useBudgets'
import { formatAmountElement, formatNumber, parseAmount } from '../../lib/money'
import type { Budget } from '../../lib/types'

const schema = z.object({
  category_id: z.string().min(1, 'Choose a category'),
  amount: z.string().refine((value) => parseAmount(value) > 0, 'Enter a budget amount'),
  threshold: z
    .string()
    .refine((value) => {
      const parsed = Number(value)
      return Number.isInteger(parsed) && parsed >= 1 && parsed <= 100
    }, 'Use a number between 1 and 100'),
})

type FormValues = z.infer<typeof schema>

const EMPTY_VALUES: FormValues = {
  category_id: '',
  amount: '',
  threshold: '80',
}

interface BudgetFormProps {
  open: boolean
  onClose: () => void
  periodKey: string
  periodLabelText: string
  budgets: Budget[]
  budget?: Budget | null
}

export function BudgetForm({
  open,
  onClose,
  periodKey,
  periodLabelText,
  budgets,
  budget,
}: BudgetFormProps) {
  const { data: categories = [] } = useCategories()
  const save = useSaveBudget()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES })

  useEffect(() => {
    if (!open) return
    if (budget) {
      reset({
        category_id: budget.category_id ?? '',
        amount: formatNumber(Number(budget.amount)),
        threshold: String(budget.threshold),
      })
    } else {
      reset(EMPTY_VALUES)
    }
  }, [open, budget, reset])

  const expenseCategories = categories.filter((category) => category.type === 'expense')
  const amountField = register('amount')

  const onSubmit = handleSubmit((values) => {
    const categoryId = values.category_id
    const existing = budgets.find(
      (item) =>
        item.period === periodKey &&
        item.category_id === categoryId &&
        item.id !== budget?.id,
    )

    save.mutate(
      {
        id: budget?.id ?? existing?.id,
        category_id: categoryId,
        period: periodKey,
        amount: parseAmount(values.amount),
        threshold: Number(values.threshold),
      },
      {
        onSuccess: (result) => {
          if (result?.queued) {
            toast.info('Saved offline — will sync when online')
          } else {
            toast.success(
              budget ? 'Budget updated' : existing ? 'Budget updated' : 'Budget created',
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
      title={budget ? 'Edit budget' : 'Set category budget'}
      description={`Budget for ${periodLabelText}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="budget-form" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <form id="budget-form" onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="budget-category">Category</Label>
          <Select id="budget-category" {...register('category_id')}>
            <option value="">Select category…</option>
            {expenseCategories.map((category) => {
              const hasExisting = budgets.some(
                (item) =>
                  item.period === periodKey &&
                  item.category_id === category.id &&
                  item.id !== budget?.id,
              )
              return (
                <option key={category.id} value={category.id}>
                  {category.name}
                  {hasExisting ? ' (already set — will update)' : ''}
                </option>
              )
            })}
          </Select>
          {errors.category_id && (
            <p className="text-xs text-rose-500">{errors.category_id.message}</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="budget-amount">Amount</Label>
            <Input
              id="budget-amount"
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
            <Label htmlFor="budget-threshold">Alert at %</Label>
            <Input
              id="budget-threshold"
              inputMode="numeric"
              placeholder="80"
              {...register('threshold')}
            />
            {errors.threshold && (
              <p className="text-xs text-rose-500">{errors.threshold.message}</p>
            )}
          </div>
        </div>
        <p className="text-xs text-slate-400">
          Your total budget automatically sums all category budgets for the period.
        </p>
      </form>
    </Modal>
  )
}
