import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { requireUserId } from '../lib/auth'
import { demoGetProfile, demoUpdateProfile, isDemoMode } from '../lib/demoStore'
import type { CycleMode, Profile } from '../lib/types'

export function useProfile() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['profile', user?.id],
    enabled: Boolean(user?.id),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (isDemoMode()) return demoGetProfile()
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user!.id)
        .maybeSingle()
      if (error) throw error
      return (data ?? null) as Profile | null
    },
  })
}

export interface UpdateProfileInput {
  display_name: string
  cycle_mode?: CycleMode
  payday?: number | null
}

export function useUpdateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: UpdateProfileInput) => {
      if (isDemoMode()) {
        demoUpdateProfile(payload)
        return
      }
      const userId = await requireUserId()
      const fields: Record<string, unknown> = { display_name: payload.display_name }
      if (payload.cycle_mode !== undefined) fields.cycle_mode = payload.cycle_mode
      if (payload.payday !== undefined) fields.payday = payload.payday

      const { error } = await supabase.from('profiles').update(fields).eq('id', userId)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile'] })
      queryClient.invalidateQueries({ queryKey: ['salary_dates'] })
    },
  })
}
