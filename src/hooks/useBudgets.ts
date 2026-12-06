import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  demoCopyBudgets,
  demoDeleteBudget,
  demoGetBudgets,
  demoSaveBudget,
  isDemoMode,
} from '../lib/demoStore'
import { supabase } from '../lib/supabase'
import { requireUserId } from '../lib/auth'
import {
  applyOptimisticBudgetDelete,
  applyOptimisticBudgetSave,
  createOfflineTempId,
  enqueueOfflineMutation,
  executeDeleteBudget,
  executeSaveBudget,
  isNetworkError,
  isOffline,
  isOfflineTempId,
  removePendingByTempId,
  updatePendingByTempId,
  type BudgetInput,
} from '../lib/offlineQueue'
import type { Budget } from '../lib/types'

export type { BudgetInput }

export interface CopyBudgetsInput {
  targetPeriod: string
  items: Array<{ category_id: string; amount: number; threshold: number }>
}

export function useBudgets() {
  return useQuery({
    queryKey: ['budgets'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (isDemoMode()) return demoGetBudgets()
      const { data, error } = await supabase
        .from('budgets')
        .select('*')
        .order('period', { ascending: false })
      if (error) throw error
      return (data ?? []) as Budget[]
    },
  })
}

export function useSaveBudget() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: BudgetInput) => {
      if (isDemoMode()) {
        demoSaveBudget(payload)
        return { queued: false as const }
      }
      const queueSave = () => {
        if (payload.id && isOfflineTempId(payload.id)) {
          const updated = updatePendingByTempId(payload.id, (item) =>
            item.kind === 'save_budget' ? { ...item, payload } : item,
          )
          if (updated) {
            applyOptimisticBudgetSave(queryClient, payload, payload.id)
            return { queued: true as const }
          }
        }
        const tempId = payload.id ?? createOfflineTempId()
        enqueueOfflineMutation({ kind: 'save_budget', tempId, payload })
        applyOptimisticBudgetSave(queryClient, payload, tempId)
        return { queued: true as const }
      }

      if (isOffline()) {
        return queueSave()
      }

      try {
        await executeSaveBudget(payload)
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
        queryClient.invalidateQueries({ queryKey: ['budgets'] })
      }
    },
  })
}

export function useCopyBudgets() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ targetPeriod, items }: CopyBudgetsInput) => {
      if (items.length === 0) return
      if (isDemoMode()) {
        demoCopyBudgets({ targetPeriod, items })
        return
      }
      const userId = await requireUserId()
      const rows = items.map((item) => ({
        user_id: userId,
        period: targetPeriod,
        category_id: item.category_id,
        amount: item.amount,
        threshold: item.threshold,
      }))
      const { error } = await supabase.from('budgets').insert(rows)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['budgets'] }),
  })
}

export function useDeleteBudget() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      if (isDemoMode()) {
        demoDeleteBudget(id)
        return { queued: false as const }
      }
      if (isOfflineTempId(id)) {
        removePendingByTempId(id)
        applyOptimisticBudgetDelete(queryClient, id)
        return { queued: false as const }
      }

      const queueDelete = () => {
        enqueueOfflineMutation({ kind: 'delete_budget', payload: { id } })
        applyOptimisticBudgetDelete(queryClient, id)
        return { queued: true as const }
      }

      if (isOffline()) {
        return queueDelete()
      }

      try {
        await executeDeleteBudget(id)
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
        queryClient.invalidateQueries({ queryKey: ['budgets'] })
      }
    },
  })
}
