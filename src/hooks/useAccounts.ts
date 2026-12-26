import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { requireUserId } from '../lib/auth'
import {
  demoDeleteAccount,
  demoGetAccountBalances,
  demoGetAccounts,
  demoSaveAccount,
  demoToggleArchiveAccount,
  isDemoMode,
} from '../lib/demoStore'
import type { Account, AccountBalance, AccountType } from '../lib/types'

export interface AccountInput {
  id?: string
  name: string
  type: AccountType
  opening_balance: number
  color: string
  archived: boolean
}

export function useAccounts() {
  return useQuery({
    queryKey: ['accounts'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (isDemoMode()) return demoGetAccounts()
      const { data, error } = await supabase
        .from('accounts')
        .select('*')
        .order('created_at', { ascending: true })
      if (error) throw error
      return (data ?? []) as Account[]
    },
  })
}

export function useAccountBalances() {
  return useQuery({
    queryKey: ['account_balances'],
    queryFn: async () => {
      if (isDemoMode()) return demoGetAccountBalances()
      const { data, error } = await supabase.from('account_balances').select('*')
      if (error) throw error
      return (data ?? []) as AccountBalance[]
    },
  })
}

export function useSaveAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: AccountInput): Promise<string> => {
      if (isDemoMode()) {
        return demoSaveAccount(payload)
      }
      const { id, ...fields } = payload
      if (id) {
        const { error } = await supabase.from('accounts').update(fields).eq('id', id)
        if (error) throw error
        return id
      }
      const userId = await requireUserId()
      const { data, error } = await supabase
        .from('accounts')
        .insert({ ...fields, user_id: userId })
        .select('id')
        .single()
      if (error) throw error
      return data.id as string
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] })
      queryClient.invalidateQueries({ queryKey: ['account_balances'] })
    },
  })
}

export function useToggleArchiveAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      if (isDemoMode()) {
        demoToggleArchiveAccount(id, archived)
        return
      }
      const { error } = await supabase.from('accounts').update({ archived }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] })
      queryClient.invalidateQueries({ queryKey: ['account_balances'] })
    },
  })
}

export function useDeleteAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      if (isDemoMode()) {
        demoDeleteAccount(id)
        return
      }
      const { error } = await supabase.from('accounts').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] })
      queryClient.invalidateQueries({ queryKey: ['account_balances'] })
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['salary_dates'] })
    },
  })
}
