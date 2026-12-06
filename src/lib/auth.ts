import { DEMO_USER_ID, isDemoMode } from './demoStore'
import { supabase } from './supabase'

const OFFLINE_USER_KEY = 'fin-offline-user'

export interface OfflineUserSnapshot {
  id: string
  email: string | null
}

export function saveOfflineUser(user: OfflineUserSnapshot | null): void {
  try {
    if (!user) {
      localStorage.removeItem(OFFLINE_USER_KEY)
      return
    }
    localStorage.setItem(OFFLINE_USER_KEY, JSON.stringify({ id: user.id, email: user.email }))
  } catch {
    // ignore storage errors
  }
}

export function getOfflineUser(): OfflineUserSnapshot | null {
  try {
    const raw = localStorage.getItem(OFFLINE_USER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<OfflineUserSnapshot> | null
    if (parsed && typeof parsed.id === 'string' && parsed.id) {
      return { id: parsed.id, email: typeof parsed.email === 'string' ? parsed.email : null }
    }
  } catch {
    // ignore storage errors
  }
  return null
}

export async function requireUserId(): Promise<string> {
  if (isDemoMode()) {
    return DEMO_USER_ID
  }

  const { data: sessionData } = await supabase.auth.getSession()
  if (sessionData.session?.user?.id) {
    return sessionData.session.user.id
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const offlineUser = getOfflineUser()
    if (offlineUser?.id) return offlineUser.id
  }

  try {
    const { data, error } = await supabase.auth.getUser()
    if (!error && data.user) return data.user.id
  } catch {
    const offlineUser = getOfflineUser()
    if (offlineUser?.id) return offlineUser.id
  }

  const offlineUser = getOfflineUser()
  if (typeof navigator !== 'undefined' && !navigator.onLine && offlineUser?.id) {
    return offlineUser.id
  }

  throw new Error('You must be signed in to do that.')
}
