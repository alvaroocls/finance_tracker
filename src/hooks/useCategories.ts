import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { requireUserId } from '../lib/auth'
import {
  demoDeleteCategory,
  demoGetCategories,
  demoSaveCategory,
  isDemoMode,
} from '../lib/demoStore'
import type { Category, CategoryType } from '../lib/types'

export interface CategoryInput {
  id?: string
  name: string
  type: CategoryType
  color: string
}

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (isDemoMode()) return demoGetCategories()
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .order('type', { ascending: true })
        .order('name', { ascending: true })
      if (error) throw error
      return (data ?? []) as Category[]
    },
  })
}

export function useSaveCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: CategoryInput) => {
      if (isDemoMode()) return demoSaveCategory(payload)
      const { id, ...fields } = payload
      if (id) {
        const { error } = await supabase.from('categories').update(fields).eq('id', id)
        if (error) throw error
        return id
      }
      const userId = await requireUserId()
      const { data, error } = await supabase
        .from('categories')
        .insert({ ...fields, user_id: userId })
        .select('id')
        .single()
      if (error) throw error
      return data.id as string
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] })
      queryClient.invalidateQueries({ queryKey: ['salary_dates'] })
    },
  })
}

export function useDeleteCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      if (isDemoMode()) {
        demoDeleteCategory(id)
        return
      }
      const { error } = await supabase.from('categories').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] })
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['budgets'] })
      queryClient.invalidateQueries({ queryKey: ['salary_dates'] })
    },
  })
}
