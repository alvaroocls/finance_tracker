import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { requireUserId } from '../lib/auth'
import {
  demoDeleteCustomPeriod,
  demoGetCustomPeriods,
  demoSaveCustomPeriod,
  isDemoMode,
} from '../lib/demoStore'
import { supabase } from '../lib/supabase'
import type { CustomPeriod } from '../lib/types'

export interface SaveCustomPeriodInput {
  id?: string
  source_key?: string | null
  start_date: string
  end_date: string
  label?: string | null
  previousKey?: string
}

export interface DeleteCustomPeriodInput {
  id: string
  start_date: string
  source_key: string | null
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /could not find the table|does not exist/i.test(error.message ?? '')
  )
}

async function migratePeriodReferences(userId: string, fromKey: string, toKey: string) {
  if (!fromKey || !toKey || fromKey === toKey) return

  const { data: existingBudgets, error: budgetsError } = await supabase
    .from('budgets')
    .select('id, period, category_id')
    .eq('user_id', userId)
    .in('period', [fromKey, toKey])

  if (budgetsError) throw budgetsError

  const rows = existingBudgets ?? []
  const targetCategoryKeys = new Set(
    rows
      .filter((row) => row.period === toKey)
      .map((row) => row.category_id ?? '__overall__'),
  )

  const toMove = rows.filter(
    (row) =>
      row.period === fromKey && !targetCategoryKeys.has(row.category_id ?? '__overall__'),
  )

  for (const row of toMove) {
    const { error } = await supabase
      .from('budgets')
      .update({ period: toKey })
      .eq('id', row.id)
    if (error) throw error
  }

  const { error: recError } = await supabase
    .from('recurring_transactions')
    .update({ last_logged_period: toKey })
    .eq('user_id', userId)
    .eq('last_logged_period', fromKey)

  if (recError && !isMissingTableError(recError)) {
    throw recError
  }
}

export function useCustomPeriods() {
  return useQuery({
    queryKey: ['custom_periods'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (isDemoMode()) {
        return { items: demoGetCustomPeriods(), tableMissing: false }
      }
      const { data, error } = await supabase
        .from('custom_periods')
        .select('*')
        .order('start_date', { ascending: false })

      if (error) {
        if (isMissingTableError(error)) {
          return { items: [] as CustomPeriod[], tableMissing: true }
        }
        throw error
      }

      return {
        items: (data ?? []) as CustomPeriod[],
        tableMissing: false,
      }
    },
  })
}

export function useSaveCustomPeriod() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: SaveCustomPeriodInput) => {
      if (isDemoMode()) return demoSaveCustomPeriod(payload)
      const userId = await requireUserId()
      const trimmedLabel = payload.label?.trim() ? payload.label.trim() : null

      if (payload.id) {
        const { error } = await supabase
          .from('custom_periods')
          .update({
            start_date: payload.start_date,
            end_date: payload.end_date,
            label: trimmedLabel,
          })
          .eq('id', payload.id)
        if (error) throw error
      } else {
        const { error } = await supabase.from('custom_periods').insert({
          user_id: userId,
          source_key: payload.source_key ?? null,
          start_date: payload.start_date,
          end_date: payload.end_date,
          label: trimmedLabel,
        })
        if (error) throw error
      }

      if (payload.previousKey && payload.previousKey !== payload.start_date) {
        await migratePeriodReferences(userId, payload.previousKey, payload.start_date)
      }

      return payload.start_date
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['custom_periods'] })
      queryClient.invalidateQueries({ queryKey: ['budgets'] })
      queryClient.invalidateQueries({ queryKey: ['recurring_transactions'] })
    },
  })
}

export function useDeleteCustomPeriod() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: DeleteCustomPeriodInput) => {
      if (isDemoMode()) return demoDeleteCustomPeriod(payload)
      const userId = await requireUserId()
      const { error } = await supabase.from('custom_periods').delete().eq('id', payload.id)
      if (error) throw error

      if (payload.source_key && payload.source_key !== payload.start_date) {
        await migratePeriodReferences(userId, payload.start_date, payload.source_key)
      }

      return payload.source_key ?? ''
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['custom_periods'] })
      queryClient.invalidateQueries({ queryKey: ['budgets'] })
      queryClient.invalidateQueries({ queryKey: ['recurring_transactions'] })
    },
  })
}
