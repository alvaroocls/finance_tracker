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

export interface SavingsContributionInput {
  id?: string
  goal_id: string
  amount: number
  date: string
  note: string | null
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
      const { id, ...fields } = payload
      const { error } = id
        ? await supabase
            .from('savings_contributions')
            .update(fields)
            .eq('id', id)
            .eq('user_id', userId)
        : await supabase.from('savings_contributions').insert({ ...fields, user_id: userId })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['savings_contributions'] }),
  })
}

export function useDeleteSavingsContribution() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('savings_contributions').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['savings_contributions'] }),
  })
}
