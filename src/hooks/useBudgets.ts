import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { requireUserId } from '../lib/auth'
import type { Budget } from '../lib/types'

export interface BudgetInput {
  id?: string
  category_id: string
  period: string
  amount: number
  threshold: number
}

export interface CopyBudgetsInput {
  targetPeriod: string
  items: Array<{ category_id: string; amount: number; threshold: number }>
}

export function useBudgets() {
  return useQuery({
    queryKey: ['budgets'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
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
      const { id, ...fields } = payload
      if (id) {
        const { error } = await supabase.from('budgets').update(fields).eq('id', id)
        if (error) throw error
        return
      }
      const userId = await requireUserId()
      const { error } = await supabase.from('budgets').insert({ ...fields, user_id: userId })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['budgets'] }),
  })
}

export function useCopyBudgets() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ targetPeriod, items }: CopyBudgetsInput) => {
      if (items.length === 0) return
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
      const { error } = await supabase.from('budgets').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['budgets'] }),
  })
}
