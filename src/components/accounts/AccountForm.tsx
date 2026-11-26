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
import { useSaveAccount } from '../../hooks/useAccounts'
import { formatAmountElement, formatNumber, parseAmount } from '../../lib/money'
import type { Account } from '../../lib/types'

const schema = z.object({
  name: z.string().min(1, 'Enter an account name'),
  type: z.enum(['cash', 'bank', 'ewallet', 'credit_card']),
  opening_balance: z.string(),
  color: z.string(),
})

type FormValues = z.infer<typeof schema>

const EMPTY_VALUES: FormValues = {
  name: '',
  type: 'cash',
  opening_balance: '0',
  color: '#3b82f6',
}

interface AccountFormProps {
  open: boolean
  onClose: () => void
  account?: Account | null
}

export function AccountForm({ open, onClose, account }: AccountFormProps) {
  const save = useSaveAccount()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES })

  useEffect(() => {
    if (!open) return
    if (account) {
      reset({
        name: account.name,
        type: account.type,
        opening_balance: formatNumber(Number(account.opening_balance)),
        color: account.color,
      })
    } else {
      reset(EMPTY_VALUES)
    }
  }, [open, account, reset])

  const openingBalanceField = register('opening_balance')

  const onSubmit = handleSubmit((values) => {
    save.mutate(
      {
        id: account?.id,
        name: values.name.trim(),
        type: values.type,
        opening_balance: parseAmount(values.opening_balance),
        color: values.color,
        archived: account?.archived ?? false,
      },
      {
        onSuccess: () => {
          toast.success(account ? 'Account updated' : 'Account created')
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
      title={account ? 'Edit account' : 'Add account'}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="account-form" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <form id="account-form" onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="account-name">Name</Label>
          <Input id="account-name" placeholder="e.g. BCA Savings" {...register('name')} />
          {errors.name && <p className="text-xs text-rose-500">{errors.name.message}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="account-type">Type</Label>
            <Select id="account-type" {...register('type')}>
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
              <option value="ewallet">E-Wallet</option>
              <option value="credit_card">Credit Card</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="account-color">Color</Label>
            <input
              id="account-color"
              type="color"
              className="h-10 w-full cursor-pointer rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-white/5"
              {...register('color')}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="opening-balance">Opening balance</Label>
          <Input
            id="opening-balance"
            inputMode="decimal"
            placeholder="0"
            {...openingBalanceField}
            onChange={(event) => {
              formatAmountElement(event.currentTarget, { allowNegative: true })
              openingBalanceField.onChange(event)
            }}
          />
          <p className="text-xs text-slate-400">Current balance = opening balance + transactions.</p>
        </div>
      </form>
    </Modal>
  )
}
