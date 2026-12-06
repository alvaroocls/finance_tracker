import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  demoDeleteSavingsContribution,
  demoDeleteSavingsGoal,
  demoGetSavingsContributions,
  demoGetSavingsGoals,
  demoSaveSavingsContribution,
  demoSaveSavingsGoal,
  isDemoMode,
} from '../lib/demoStore'
import { supabase } from '../lib/supabase'
import { requireUserId } from '../lib/auth'
import {
  applyOptimisticSavingsContributionDelete,
  applyOptimisticSavingsContributionSave,
  createOfflineTempId,
  enqueueOfflineMutation,
  executeDeleteSavingsContribution,
  executeSaveSavingsContribution,
  isNetworkError,
  isOffline,
  isOfflineTempId,
  removePendingByTempId,
  updatePendingByTempId,
  type DeleteSavingsContributionInput,
  type SavingsContributionInput,
  type SavingsContributionSyncInput,
} from '../lib/offlineQueue'
import type { SavingsContribution, SavingsGoal } from '../lib/types'

export type { SavingsContributionInput, SavingsContributionSyncInput }

export interface SavingsGoalInput {
  id?: string
  name: string
  target_amount: number
  target_date: string | null
  account_id: string | null
  color: string
  archived?: boolean
}

export function useSavingsGoals() {
  return useQuery({
    queryKey: ['savings_goals'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (isDemoMode()) return demoGetSavingsGoals()
      const { data, error } = await supabase
        .from('savings_goals')
        .select('*')
        .eq('archived', false)
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as SavingsGoal[]
    },
  })
}

export function useSaveSavingsGoal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: SavingsGoalInput) => {
      if (isDemoMode()) {
        demoSaveSavingsGoal(payload)
        return
      }
      const userId = await requireUserId()
      const { id, ...fields } = payload
      const { error } = id
        ? await supabase
            .from('savings_goals')
            .update(fields)
            .eq('id', id)
            .eq('user_id', userId)
        : await supabase.from('savings_goals').insert({ ...fields, user_id: userId })
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['savings_goals'] })
      queryClient.invalidateQueries({ queryKey: ['savings_contributions'] })
    },
  })
}

export function useDeleteSavingsGoal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      if (isDemoMode()) {
        demoDeleteSavingsGoal(id)
        return
      }
      const { error } = await supabase.from('savings_goals').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['savings_goals'] })
      queryClient.invalidateQueries({ queryKey: ['savings_contributions'] })
    },
  })
}

export function useSavingsContributions() {
  return useQuery({
    queryKey: ['savings_contributions'],
    queryFn: async () => {
      if (isDemoMode()) return demoGetSavingsContributions()
      const { data, error } = await supabase
        .from('savings_contributions')
        .select('*')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as SavingsContribution[]
    },
  })
}

export function useSaveSavingsContribution() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: SavingsContributionInput) => {
      if (isDemoMode()) {
        demoSaveSavingsContribution(payload)
        return { queued: false as const }
      }
      const queueSave = () => {
        if (payload.id && isOfflineTempId(payload.id)) {
          const updated = updatePendingByTempId(payload.id, (item) =>
            item.kind === 'save_savings_contribution' ? { ...item, payload } : item,
          )
          if (updated) {
            applyOptimisticSavingsContributionSave(queryClient, payload, payload.id)
            return { queued: true as const }
          }
        }
        const tempId = payload.id ?? createOfflineTempId()
        enqueueOfflineMutation({ kind: 'save_savings_contribution', tempId, payload })
        applyOptimisticSavingsContributionSave(queryClient, payload, tempId)
        return { queued: true as const }
      }

      if (isOffline()) {
        return queueSave()
      }

      try {
        await executeSaveSavingsContribution(payload)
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
        queryClient.invalidateQueries({ queryKey: ['savings_contributions'] })
        queryClient.invalidateQueries({ queryKey: ['transactions'] })
        queryClient.invalidateQueries({ queryKey: ['account_balances'] })
      }
    },
  })
}

export function useDeleteSavingsContribution() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: DeleteSavingsContributionInput) => {
      if (isDemoMode()) {
        demoDeleteSavingsContribution(payload)
        return { queued: false as const }
      }
      if (isOfflineTempId(payload.id)) {
        removePendingByTempId(payload.id)
        applyOptimisticSavingsContributionDelete(queryClient, payload)
        return { queued: false as const }
      }

      const queueDelete = () => {
        enqueueOfflineMutation({ kind: 'delete_savings_contribution', payload })
        applyOptimisticSavingsContributionDelete(queryClient, payload)
        return { queued: true as const }
      }

      if (isOffline()) {
        return queueDelete()
      }

      try {
        await executeDeleteSavingsContribution(payload)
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
        queryClient.invalidateQueries({ queryKey: ['savings_contributions'] })
        queryClient.invalidateQueries({ queryKey: ['transactions'] })
        queryClient.invalidateQueries({ queryKey: ['account_balances'] })
      }
    },
  })
}
