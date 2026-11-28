import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { getOfflineUser, saveOfflineUser } from '../lib/auth'
import { clearQueryCacheStorage } from '../lib/offlineCache'
import { clearOfflineQueue } from '../lib/offlineQueue'
import { supabase } from '../lib/supabase'
import {
  AuthContext,
  type AuthContextValue,
  type AuthResult,
  type SignUpResult,
} from './AuthContext'

function buildOfflineSession(userId: string, email: string | null): Session {
  const user = { id: userId, email: email ?? undefined } as User
  return {
    access_token: 'offline',
    refresh_token: 'offline',
    expires_in: 3600,
    token_type: 'bearer',
    user,
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true

    const applySession = (nextSession: Session | null) => {
      if (!mounted) return
      if (nextSession?.user?.id) {
        saveOfflineUser({
          id: nextSession.user.id,
          email: nextSession.user.email ?? null,
        })
        setSession((prev) =>
          prev?.access_token === nextSession.access_token &&
          prev?.user?.id === nextSession.user.id
            ? prev
            : nextSession,
        )
        setLoading(false)
        return
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const offlineUser = getOfflineUser()
        if (offlineUser?.id) {
          setSession((prev) =>
            prev?.user?.id === offlineUser.id
              ? prev
              : buildOfflineSession(offlineUser.id, offlineUser.email),
          )
          setLoading(false)
          return
        }
      }

      setSession(null)
      setLoading(false)
    }

    supabase.auth
      .getSession()
      .then(({ data }) => {
        applySession(data.session)
      })
      .catch(() => {
        applySession(null)
      })

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'SIGNED_OUT') {
        saveOfflineUser(null)
      }
      applySession(nextSession)
    })

    const handleOnline = () => {
      supabase.auth
        .getSession()
        .then(({ data }) => {
          if (data.session) applySession(data.session)
        })
        .catch(() => {})
    }

    window.addEventListener('online', handleOnline)

    return () => {
      mounted = false
      listener.subscription.unsubscribe()
      window.removeEventListener('online', handleOnline)
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error?.message ?? null }
  }, [])

  const signUp = useCallback(async (email: string, password: string): Promise<SignUpResult> => {
    const { data, error } = await supabase.auth.signUp({ email, password })
    return {
      error: error?.message ?? null,
      needsConfirmation: !error && !data.session,
    }
  }, [])

  const signOut = useCallback(async (): Promise<void> => {
    saveOfflineUser(null)
    clearQueryCacheStorage()
    clearOfflineQueue()
    try {
      await supabase.auth.signOut()
    } catch {
      // ignore offline signOut network error
    }
    setSession(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      signIn,
      signUp,
      signOut,
    }),
    [session, loading, signIn, signUp, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
