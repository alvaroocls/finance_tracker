import { supabase } from './supabase'

export async function requireUserId(): Promise<string> {
  const { data: sessionData } = await supabase.auth.getSession()
  if (sessionData.session?.user?.id) {
    return sessionData.session.user.id
  }

  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) throw new Error('You must be signed in to do that.')
  return data.user.id
}
