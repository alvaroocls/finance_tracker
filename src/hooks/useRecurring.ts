import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { requireUserId } from '../lib/auth'
import { dueDateInPeriod, todayISO, type PaycheckPeriod } from '../lib/dates'
import type { RecurringTransactionWithRelations, TransactionType } from '../lib/types'

const RECURRING_SELECT =
  'id, name, type, amount, account_id, category_id, transfer_account_id, day_of_month, note, active, last_logged_period, account:accounts!recurring_transactions_account_id_fkey(id, name), category:categories(id, name, color), transfer_account:accounts!recurring_transactions_transfer_account_id_fkey(id, name)'

export interface RecurringTransactionInput {
  id?: string
  name: string
  type: TransactionType
  amount: number
  account_id: string
  category_id: string | null
  transfer_account_id: string | null
  day_of_month: number
  note: string | null
  active?: boolean
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /recurring_transactions/i.test(error.message ?? '')
  )
}

export function useRecurringTransactions() {
  return useQuery({
    queryKey: ['recurring_transactions'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recurring_transactions')
        .select(RECURRING_SELECT)
        .order('day_of_month', { ascending: true })
        .order('name', { ascending: true })

      if (error) {
        if (isMissingTableError(error)) {
          return { items: [] as RecurringTransactionWithRelations[], tableMissing: true }
        }
        throw error
      }
      return {
        items: (data ?? []) as unknown as RecurringTransactionWithRelations[],
        tableMissing: false,
      }
    },
  })
}

export function useSaveRecurringTransaction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: RecurringTransactionInput) => {
      const { id, ...fields } = payload
      const normalized = {
        ...fields,
        category_id: fields.type === 'transfer' ? null : fields.category_id,
        transfer_account_id: fields.type === 'transfer' ? fields.transfer_account_id : null,
      }

      if (id) {
        const { error } = await supabase
          .from('recurring_transactions')
          .update(normalized)
          .eq('id', id)
        if (error) throw error
        return
      }
      const userId = await requireUserId()
      const { error } = await supabase
        .from('recurring_transactions')
        .insert({ ...normalized, user_id: userId })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['recurring_transactions'] }),
  })
}

export function useToggleRecurringActive() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase
        .from('recurring_transactions')
        .update({ active })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['recurring_transactions'] }),
  })
}

export function useDeleteRecurringTransaction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('recurring_transactions').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['recurring_transactions'] }),
  })
}

export function useLogRecurringTransaction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      item,
      period,
      periodKey,
    }: {
      item: RecurringTransactionWithRelations
      period: PaycheckPeriod
      periodKey: string
    }) => {
      const userId = await requireUserId()
      const dueDate = dueDateInPeriod(period, item.day_of_month)
      const today = todayISO()
      const date = dueDate <= today ? dueDate : today

      const { error: txError } = await supabase.from('transactions').insert({
        user_id: userId,
        type: item.type,
        amount: Number(item.amount),
        date,
        account_id: item.account_id,
        category_id: item.type === 'transfer' ? null : item.category_id,
        transfer_account_id: item.type === 'transfer' ? item.transfer_account_id : null,
        note: item.note || item.name,
      })
      if (txError) throw txError

      const { error: recError } = await supabase
        .from('recurring_transactions')
        .update({ last_logged_period: periodKey })
        .eq('id', item.id)
      if (recError) throw recError
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring_transactions'] })
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['account_balances'] })
      queryClient.invalidateQueries({ queryKey: ['salary_dates'] })
    },
  })
}
