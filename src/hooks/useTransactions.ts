import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { requireUserId } from '../lib/auth'
import type { TransactionType, TransactionWithRelations } from '../lib/types'

const TRANSACTION_SELECT =
  'id, account_id, category_id, type, amount, date, note, transfer_account_id, account:accounts!transactions_account_id_fkey(id, name, color), category:categories(id, name, color), transfer_account:accounts!transactions_transfer_account_id_fkey(id, name, color)'

export interface TransactionFilters {
  from?: string
  to?: string
  accountId?: string
  categoryId?: string
  type?: TransactionType
  search?: string
  limit?: number
}

export interface UseTransactionsOptions {
  enabled?: boolean
  keepPrevious?: boolean
}

export interface TransactionInput {
  id?: string
  type: TransactionType
  amount: number
  date: string
  account_id: string
  category_id: string | null
  transfer_account_id: string | null
  note: string | null
}

export function useTransactions(
  filters: TransactionFilters = {},
  options: UseTransactionsOptions = {},
) {
  return useQuery({
    queryKey: ['transactions', filters],
    enabled: options.enabled ?? true,
    placeholderData: options.keepPrevious ? keepPreviousData : undefined,
    queryFn: async () => {
      let builder = supabase.from('transactions').select(TRANSACTION_SELECT)

      if (filters.from) builder = builder.gte('date', filters.from)
      if (filters.to) builder = builder.lte('date', filters.to)
      if (filters.accountId) builder = builder.eq('account_id', filters.accountId)
      if (filters.categoryId) builder = builder.eq('category_id', filters.categoryId)
      if (filters.type) builder = builder.eq('type', filters.type)
      if (filters.limit) builder = builder.limit(filters.limit)

      const { data, error } = await builder
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })

      if (error) throw error
      const rows = (data ?? []) as unknown as TransactionWithRelations[]

      if (!filters.search) return rows
      const query = filters.search.toLowerCase()
      return rows.filter((row) => {
        const haystack = [
          row.note ?? '',
          row.category?.name ?? '',
          row.account?.name ?? '',
          row.transfer_account?.name ?? '',
          String(row.amount),
        ]
          .join(' ')
          .toLowerCase()
        return haystack.includes(query)
      })
    },
  })
}

export function useSaveTransaction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: TransactionInput) => {
      const { id, ...fields } = payload
      const normalized = {
        ...fields,
        category_id: fields.type === 'transfer' ? null : fields.category_id,
        transfer_account_id: fields.type === 'transfer' ? fields.transfer_account_id : null,
      }

      if (id) {
        const { error } = await supabase.from('transactions').update(normalized).eq('id', id)
        if (error) throw error
        return
      }
      const userId = await requireUserId()
      const { error } = await supabase
        .from('transactions')
        .insert({ ...normalized, user_id: userId })
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['account_balances'] })
      queryClient.invalidateQueries({ queryKey: ['salary_dates'] })
    },
  })
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('transactions').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['account_balances'] })
      queryClient.invalidateQueries({ queryKey: ['salary_dates'] })
    },
  })
}
