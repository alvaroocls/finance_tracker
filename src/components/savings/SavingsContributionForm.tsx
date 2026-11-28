import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Label } from '../ui/Label'
import { Modal } from '../ui/Modal'
import { Select } from '../ui/Select'
import { Textarea } from '../ui/Textarea'
import { useAccounts } from '../../hooks/useAccounts'
import { useSaveSavingsContribution } from '../../hooks/useSavings'
import { formatAmountElement, formatNumber, parseAmount } from '../../lib/money'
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
  const { data: accounts = [] } = useAccounts()
  const save = useSaveSavingsContribution()
  const [direction, setDirection] = useState<Direction>('deposit')
  const [syncTransfer, setSyncTransfer] = useState(false)
  const [counterpartyAccountId, setCounterpartyAccountId] = useState('')

  const activeAccounts = useMemo(
    () => accounts.filter((account) => !account.archived || account.id === goal.account_id),
    [accounts, goal.account_id],
  )
  const goalAccount = activeAccounts.find((account) => account.id === goal.account_id)
  const counterpartyAccounts = useMemo(
    () => activeAccounts.filter((account) => account.id !== goal.account_id),
    [activeAccounts, goal.account_id],
  )
  const canSyncTransfer = Boolean(goalAccount && counterpartyAccounts.length > 0)
  const resolvedCounterpartyId = counterpartyAccounts.some(
    (account) => account.id === counterpartyAccountId,
  )
    ? counterpartyAccountId
    : (counterpartyAccounts[0]?.id ?? '')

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
    setSyncTransfer(
      contribution ? Boolean(contribution.transaction_id) && canSyncTransfer : canSyncTransfer,
    )
    reset(
      contribution
        ? {
            amount: formatNumber(Math.abs(Number(contribution.amount))),
            date: contribution.date,
            note: contribution.note ?? '',
          }
        : { ...EMPTY_VALUES, date: todayISO() },
    )
  }, [open, contribution, canSyncTransfer, reset])

  const amountField = register('amount')

  const onSubmit = handleSubmit((values) => {
    const amount = parseAmount(values.amount) * (direction === 'withdraw' ? -1 : 1)
    save.mutate(
      {
        id: contribution?.id,
        goal_id: goal.id,
        amount,
        date: values.date,
        note: values.note.trim() || null,
        syncTransfer:
          canSyncTransfer && goal.account_id
            ? {
                enabled: syncTransfer && Boolean(resolvedCounterpartyId),
                counterpartyAccountId: resolvedCounterpartyId,
                goalAccountId: goal.account_id,
                goalName: goal.name,
                existingTransactionId: contribution?.transaction_id ?? null,
              }
            : undefined,
      },
      {
        onSuccess: (result) => {
          if (result?.queued) {
            toast.info('Saved offline — will sync when online')
          } else {
            toast.success(contribution ? 'Contribution updated' : 'Savings updated')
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
              {...amountField}
              onChange={(event) => {
                formatAmountElement(event.currentTarget)
                amountField.onChange(event)
              }}
            />
            {errors.amount && <p className="text-xs text-rose-500">{errors.amount.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="contribution-date">Date</Label>
            <Input id="contribution-date" type="date" {...register('date')} />
            {errors.date && <p className="text-xs text-rose-500">{errors.date.message}</p>}
          </div>
        </div>

        {canSyncTransfer && goalAccount && (
          <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={syncTransfer}
                onChange={(event) => setSyncTransfer(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-blue-600"
              />
              <div>
                <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                  Also record account transfer
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {direction === 'deposit'
                    ? `Moves money into ${goalAccount.name}`
                    : `Moves money out of ${goalAccount.name}`}
                </p>
              </div>
            </label>
            {syncTransfer && (
              <div className="space-y-1.5">
                <Label htmlFor="counterparty-account">
                  {direction === 'deposit' ? 'From account' : 'To account'}
                </Label>
                <Select
                  id="counterparty-account"
                  value={resolvedCounterpartyId}
                  onChange={(event) => setCounterpartyAccountId(event.target.value)}
                >
                  {counterpartyAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="contribution-note">Note</Label>
          <Textarea id="contribution-note" placeholder="Optional note" rows={2} {...register('note')} />
        </div>
      </form>
    </Modal>
  )
}
