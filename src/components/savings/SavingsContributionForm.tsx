import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Label } from '../ui/Label'
import { Modal } from '../ui/Modal'
import { Textarea } from '../ui/Textarea'
import { useSaveSavingsContribution } from '../../hooks/useSavings'
import { parseAmount } from '../../lib/money'
import { todayISO } from '../../lib/dates'
import { cn } from '../../lib/cn'
import type { SavingsContribution, SavingsGoal } from '../../lib/types'

const schema = z.object({
  amount: z.string().refine((value) => parseAmount(value) > 0, 'Enter an amount greater than 0'),
  date: z.string().min(1, 'Pick a date'),
  note: z.string(),
})

type FormValues = z.infer<typeof schema>

const EMPTY_VALUES: FormValues = {
  amount: '',
  date: todayISO(),
  note: '',
}

type Direction = 'deposit' | 'withdraw'

interface SavingsContributionFormProps {
  open: boolean
  onClose: () => void
  goal: SavingsGoal
  contribution?: SavingsContribution | null
}

export function SavingsContributionForm({
  open,
  onClose,
  goal,
  contribution,
}: SavingsContributionFormProps) {
  const save = useSaveSavingsContribution()
  const [direction, setDirection] = useState<Direction>('deposit')
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES })

  useEffect(() => {
    if (!open) return
    const isWithdrawal = (contribution ? Number(contribution.amount) : 0) < 0
    setDirection(isWithdrawal ? 'withdraw' : 'deposit')
    reset(
      contribution
        ? {
            amount: String(Math.abs(Number(contribution.amount))),
            date: contribution.date,
            note: contribution.note ?? '',
          }
        : { ...EMPTY_VALUES, date: todayISO() },
    )
  }, [open, contribution, reset])

  const onSubmit = handleSubmit((values) => {
    const amount = parseAmount(values.amount) * (direction === 'withdraw' ? -1 : 1)
    save.mutate(
      {
        id: contribution?.id,
        goal_id: goal.id,
        amount,
        date: values.date,
        note: values.note.trim() || null,
      },
      {
        onSuccess: () => {
          toast.success(contribution ? 'Contribution updated' : 'Savings updated')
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
      title={contribution ? 'Edit contribution' : `Update ${goal.name}`}
      description="Record money added to or taken out of this goal."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="savings-contribution-form" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <form id="savings-contribution-form" onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {(['deposit', 'withdraw'] as Direction[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setDirection(option)}
              className={cn(
                'flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition-colors',
                direction === option
                  ? option === 'deposit'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300'
                    : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300'
                  : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/5',
              )}
            >
              {option === 'deposit' ? (
                <ArrowDownLeft className="h-4 w-4" />
              ) : (
                <ArrowUpRight className="h-4 w-4" />
              )}
              {option}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="contribution-amount">Amount</Label>
            <Input
              id="contribution-amount"
              inputMode="decimal"
              placeholder="0"
              autoFocus
              {...register('amount')}
            />
            {errors.amount && <p className="text-xs text-rose-500">{errors.amount.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="contribution-date">Date</Label>
            <Input id="contribution-date" type="date" {...register('date')} />
            {errors.date && <p className="text-xs text-rose-500">{errors.date.message}</p>}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="contribution-note">Note</Label>
          <Textarea id="contribution-note" placeholder="Optional note" rows={2} {...register('note')} />
        </div>
      </form>
    </Modal>
  )
}
