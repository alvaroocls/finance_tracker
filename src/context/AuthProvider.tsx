import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Session, User } from '@supabase/supabase-js'
import { getOfflineUser, saveOfflineUser } from '../lib/auth'
import {
  clearDemoStore,
  DEMO_USER_EMAIL,
  DEMO_USER_ID,
  initDemoStore,
  isDemoMode,
  resetDemoStore,
} from '../lib/demoStore'
import { clearQueryCacheStorage } from '../lib/offlineCache'
import { clearOfflineQueue } from '../lib/offlineQueue'
import { supabase } from '../lib/supabase'
import {
  AuthContext,
  type AuthContextValue,
  type AuthResult,
  type SignUpResult,
} from './AuthContext'

function buildSyntheticSession(userId: string, email: string | null, token: string): Session {
  const user = { id: userId, email: email ?? undefined } as User
  return {
    access_token: token,
    refresh_token: token,
    expires_in: 3600,
    token_type: 'bearer',
    user,
  }
}

function buildDemoSession(): Session {
  return buildSyntheticSession(DEMO_USER_ID, DEMO_USER_EMAIL, 'demo')
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [isDemo, setIsDemo] = useState<boolean>(() => isDemoMode())
  const [session, setSession] = useState<Session | null>(() => {
    if (!isDemoMode()) return null
    initDemoStore()
    return buildDemoSession()
  })
  const [loading, setLoading] = useState(() => !isDemoMode())

  useEffect(() => {
    if (isDemo) {
      setLoading(false)
      return
    }

    let mounted = true

    const applySession = (nextSession: Session | null) => {
      if (!mounted || isDemoMode()) return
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
              : buildSyntheticSession(offlineUser.id, offlineUser.email, 'offline'),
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
      if (isDemoMode()) return
      if (event === 'SIGNED_OUT') {
        saveOfflineUser(null)
      }
      applySession(nextSession)
    })

    const handleOnline = () => {
      if (isDemoMode()) return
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
  }, [isDemo])

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    clearDemoStore()
    setIsDemo(false)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error?.message ?? null }
  }, [])

  const signUp = useCallback(async (email: string, password: string): Promise<SignUpResult> => {
    clearDemoStore()
    setIsDemo(false)
    const { data, error } = await supabase.auth.signUp({ email, password })
    return {
      error: error?.message ?? null,
      needsConfirmation: !error && !data.session,
    }
  }, [])

  const signInDemo = useCallback(() => {
    saveOfflineUser(null)
    clearQueryCacheStorage()
    clearOfflineQueue()
    queryClient.clear()
    initDemoStore()
    setIsDemo(true)
    setSession(buildDemoSession())
    setLoading(false)
  }, [queryClient])

  const resetDemo = useCallback(() => {
    resetDemoStore()
    queryClient.invalidateQueries()
  }, [queryClient])

  const signOut = useCallback(async (): Promise<void> => {
    const wasDemo = isDemoMode()
    clearDemoStore()
    setIsDemo(false)
    saveOfflineUser(null)
    clearQueryCacheStorage()
    clearOfflineQueue()
    queryClient.clear()
    if (!wasDemo) {
      try {
        await supabase.auth.signOut()
      } catch {
        // ignore offline signOut network error
      }
    }
    setSession(null)
  }, [queryClient])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      isDemo,
      signIn,
      signUp,
      signInDemo,
      resetDemo,
      signOut,
    }),
    [session, loading, isDemo, signIn, signUp, signInDemo, resetDemo, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
