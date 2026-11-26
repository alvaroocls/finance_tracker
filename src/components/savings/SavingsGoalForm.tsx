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
import { useAccounts } from '../../hooks/useAccounts'
import { useSaveSavingsGoal } from '../../hooks/useSavings'
import { formatAmountElement, formatNumber, parseAmount } from '../../lib/money'
import type { SavingsGoal } from '../../lib/types'

const schema = z.object({
  name: z.string().min(1, 'Enter a goal name'),
  target_amount: z.string().refine((value) => parseAmount(value) > 0, 'Enter a target amount'),
  target_date: z.string(),
  account_id: z.string(),
  color: z.string(),
})

type FormValues = z.infer<typeof schema>

const EMPTY_VALUES: FormValues = {
  name: '',
  target_amount: '',
  target_date: '',
  account_id: '',
  color: '#14b8a6',
}

interface SavingsGoalFormProps {
  open: boolean
  onClose: () => void
  goal?: SavingsGoal | null
}

export function SavingsGoalForm({ open, onClose, goal }: SavingsGoalFormProps) {
  const { data: accounts = [] } = useAccounts()
  const activeAccounts = accounts.filter(
    (account) => !account.archived || account.id === goal?.account_id,
  )
  const save = useSaveSavingsGoal()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES })

  useEffect(() => {
    if (!open) return
    reset(
      goal
        ? {
            name: goal.name,
            target_amount: formatNumber(Number(goal.target_amount)),
            target_date: goal.target_date ?? '',
            account_id: goal.account_id ?? '',
            color: goal.color,
          }
        : EMPTY_VALUES,
    )
  }, [open, goal, reset])

  const targetAmountField = register('target_amount')

  const onSubmit = handleSubmit((values) => {
    save.mutate(
      {
        id: goal?.id,
        name: values.name.trim(),
        target_amount: parseAmount(values.target_amount),
        target_date: values.target_date || null,
        account_id: values.account_id || null,
        color: values.color,
        archived: goal?.archived ?? false,
      },
      {
        onSuccess: () => {
          toast.success(goal ? 'Savings goal updated' : 'Savings goal created')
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
      title={goal ? 'Edit savings goal' : 'New savings goal'}
      description="Track progress toward something you are saving for."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="savings-goal-form" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <form id="savings-goal-form" onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="goal-name">Goal name</Label>
          <Input id="goal-name" placeholder="e.g. Emergency fund" {...register('name')} />
          {errors.name && <p className="text-xs text-rose-500">{errors.name.message}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="goal-target">Target amount</Label>
            <Input
              id="goal-target"
              inputMode="decimal"
              placeholder="0"
              {...targetAmountField}
              onChange={(event) => {
                formatAmountElement(event.currentTarget)
                targetAmountField.onChange(event)
              }}
            />
            {errors.target_amount && (
              <p className="text-xs text-rose-500">{errors.target_amount.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="goal-date">Target date</Label>
            <Input id="goal-date" type="date" {...register('target_date')} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="goal-account">Savings account</Label>
            <Select id="goal-account" {...register('account_id')}>
              <option value="">No specific account</option>
              {activeAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="goal-color">Color</Label>
            <input
              id="goal-color"
              type="color"
              className="h-10 w-full cursor-pointer rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-white/5"
              {...register('color')}
            />
          </div>
        </div>
      </form>
    </Modal>
  )
}
