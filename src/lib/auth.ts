import { supabase } from './supabase'

export async function requireUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) throw new Error('You must be signed in to do that.')
  return data.user.id
}
