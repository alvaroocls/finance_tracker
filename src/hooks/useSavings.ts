import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { requireUserId } from '../lib/auth'
import type { SavingsContribution, SavingsGoal } from '../lib/types'

export interface SavingsGoalInput {
  id?: string
  name: string
  target_amount: number
  target_date: string | null
  account_id: string | null
  color: string
  archived?: boolean
}

export interface SavingsContributionSyncInput {
  enabled: boolean
  counterpartyAccountId: string
  goalAccountId: string
  goalName: string
  existingTransactionId?: string | null
}

export interface SavingsContributionInput {
  id?: string
  goal_id: string
  amount: number
  date: string
  note: string | null
  syncTransfer?: SavingsContributionSyncInput
}

export function useSavingsGoals() {
  return useQuery({
    queryKey: ['savings_goals'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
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
      const userId = await requireUserId()
      const { id, syncTransfer, ...fields } = payload
      let transactionId: string | null | undefined

      if (syncTransfer?.enabled) {
        const isDeposit = fields.amount > 0
        const transferPayload = {
          type: 'transfer' as const,
          amount: Math.abs(fields.amount),
          date: fields.date,
          account_id: isDeposit ? syncTransfer.counterpartyAccountId : syncTransfer.goalAccountId,
          transfer_account_id: isDeposit
            ? syncTransfer.goalAccountId
            : syncTransfer.counterpartyAccountId,
          category_id: null,
          note: fields.note || `Savings: ${syncTransfer.goalName}`,
        }

        if (syncTransfer.existingTransactionId) {
          const { data: updatedTx, error: txUpdateError } = await supabase
            .from('transactions')
            .update(transferPayload)
            .eq('id', syncTransfer.existingTransactionId)
            .select('id')
            .maybeSingle()
          if (txUpdateError) throw txUpdateError

          if (updatedTx?.id) {
            transactionId = updatedTx.id
          } else {
            const { data: insertedTx, error: txInsertError } = await supabase
              .from('transactions')
              .insert({ ...transferPayload, user_id: userId })
              .select('id')
              .single()
            if (txInsertError) throw txInsertError
            transactionId = insertedTx.id
          }
        } else {
          const { data: insertedTx, error: txInsertError } = await supabase
            .from('transactions')
            .insert({ ...transferPayload, user_id: userId })
            .select('id')
            .single()
          if (txInsertError) throw txInsertError
          transactionId = insertedTx.id
        }
      } else if (syncTransfer && !syncTransfer.enabled && syncTransfer.existingTransactionId) {
        const { error: txDeleteError } = await supabase
          .from('transactions')
          .delete()
          .eq('id', syncTransfer.existingTransactionId)
        if (txDeleteError) throw txDeleteError
        transactionId = null
      }

      const recordFields =
        transactionId !== undefined ? { ...fields, transaction_id: transactionId } : fields

      const { error } = id
        ? await supabase
            .from('savings_contributions')
            .update(recordFields)
            .eq('id', id)
            .eq('user_id', userId)
        : await supabase.from('savings_contributions').insert({ ...recordFields, user_id: userId })
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['savings_contributions'] })
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['account_balances'] })
    },
  })
}

export function useDeleteSavingsContribution() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, transactionId }: { id: string; transactionId?: string | null }) => {
      const { error } = await supabase.from('savings_contributions').delete().eq('id', id)
      if (error) throw error
      if (transactionId) {
        await supabase.from('transactions').delete().eq('id', transactionId)
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['savings_contributions'] })
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['account_balances'] })
    },
  })
}
