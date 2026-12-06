import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  demoDeleteTransaction,
  demoGetTransactions,
  demoSaveTransaction,
  isDemoMode,
} from '../lib/demoStore'
import { supabase } from '../lib/supabase'
import {
  applyOptimisticTransactionDelete,
  applyOptimisticTransactionSave,
  createOfflineTempId,
  enqueueOfflineMutation,
  executeDeleteTransaction,
  executeSaveTransaction,
  isNetworkError,
  isOffline,
  isOfflineTempId,
  removePendingByTempId,
  updatePendingByTempId,
  type TransactionInput,
} from '../lib/offlineQueue'
import type { TransactionType, TransactionWithRelations } from '../lib/types'

export type { TransactionInput }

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

export function useTransactions(
  filters: TransactionFilters = {},
  options: UseTransactionsOptions = {},
) {
  return useQuery({
    queryKey: ['transactions', filters],
    enabled: options.enabled ?? true,
    placeholderData: options.keepPrevious ? keepPreviousData : undefined,
    queryFn: async () => {
      if (isDemoMode()) return demoGetTransactions(filters)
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
      if (isDemoMode()) {
        demoSaveTransaction(payload)
        return { queued: false as const }
      }
      const queueSave = () => {
        if (payload.id && isOfflineTempId(payload.id)) {
          const updated = updatePendingByTempId(payload.id, (item) =>
            item.kind === 'save_transaction' ? { ...item, payload } : item,
          )
          if (updated) {
            applyOptimisticTransactionSave(queryClient, payload, payload.id)
            return { queued: true as const }
          }
        }
        const tempId = payload.id ?? createOfflineTempId()
        enqueueOfflineMutation({ kind: 'save_transaction', tempId, payload })
        applyOptimisticTransactionSave(queryClient, payload, tempId)
        return { queued: true as const }
      }

      if (isOffline()) {
        return queueSave()
      }

      try {
        await executeSaveTransaction(payload)
        return { queued: false as const }
      } catch (error) {
        if (isNetworkError(error)) {
          return queueSave()
        }
        throw error
      }
    },
    onSuccess: (result) => {
      if (!result?.queued) {
        queryClient.invalidateQueries({ queryKey: ['transactions'] })
        queryClient.invalidateQueries({ queryKey: ['account_balances'] })
        queryClient.invalidateQueries({ queryKey: ['salary_dates'] })
      }
    },
  })
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      if (isDemoMode()) {
        demoDeleteTransaction(id)
        return { queued: false as const }
      }
      if (isOfflineTempId(id)) {
        removePendingByTempId(id)
        applyOptimisticTransactionDelete(queryClient, id)
        return { queued: false as const }
      }

      const queueDelete = () => {
        enqueueOfflineMutation({ kind: 'delete_transaction', payload: { id } })
        applyOptimisticTransactionDelete(queryClient, id)
        return { queued: true as const }
      }

      if (isOffline()) {
        return queueDelete()
      }

      try {
        await executeDeleteTransaction(id)
        return { queued: false as const }
      } catch (error) {
        if (isNetworkError(error)) {
          return queueDelete()
        }
        throw error
      }
    },
    onSuccess: (result) => {
      if (!result?.queued) {
        queryClient.invalidateQueries({ queryKey: ['transactions'] })
        queryClient.invalidateQueries({ queryKey: ['account_balances'] })
        queryClient.invalidateQueries({ queryKey: ['salary_dates'] })
      }
    },
  })
}
