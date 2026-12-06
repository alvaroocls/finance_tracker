import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { isDemoMode } from '../lib/demoStore'
import {
  getOfflineQueueSnapshot,
  isNetworkError,
  removeQueuedMutation,
  replayQueuedMutation,
  subscribeOfflineQueue,
  updateQueuedMutationError,
} from '../lib/offlineQueue'
import { supabase } from '../lib/supabase'

let syncInFlight: Promise<void> | null = null

export function useOfflineSync() {
  const queryClient = useQueryClient()
  const queue = useSyncExternalStore(
    subscribeOfflineQueue,
    getOfflineQueueSnapshot,
    getOfflineQueueSnapshot,
  )
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  const [isSyncing, setIsSyncing] = useState(() => Boolean(syncInFlight))

  const syncNow = useCallback(async () => {
    if (isDemoMode()) return
    if (syncInFlight) {
      await syncInFlight
      return
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) return

    const snapshot = getOfflineQueueSnapshot()
    if (snapshot.length === 0) return

    const run = async () => {
      setIsSyncing(true)
      let syncedCount = 0

      try {
        await supabase.auth.getSession()

        for (const item of getOfflineQueueSnapshot()) {
          try {
            await replayQueuedMutation(item)
            removeQueuedMutation(item.queueId)
            syncedCount += 1
          } catch (error) {
            if (isNetworkError(error)) {
              break
            }
            const message =
              error instanceof Error ? error.message : 'Failed to sync offline change'
            updateQueuedMutationError(item.queueId, message)
          }
        }

        if (syncedCount > 0) {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['transactions'] }),
            queryClient.invalidateQueries({ queryKey: ['account_balances'] }),
            queryClient.invalidateQueries({ queryKey: ['salary_dates'] }),
            queryClient.invalidateQueries({ queryKey: ['budgets'] }),
            queryClient.invalidateQueries({ queryKey: ['recurring_transactions'] }),
            queryClient.invalidateQueries({ queryKey: ['savings_contributions'] }),
            queryClient.invalidateQueries({ queryKey: ['savings_goals'] }),
          ])
          toast.success(
            `Synced ${syncedCount} offline ${syncedCount === 1 ? 'change' : 'changes'}`,
          )
        }
      } finally {
        syncInFlight = null
        setIsSyncing(false)
      }
    }

    syncInFlight = run()
    await syncInFlight
  }, [queryClient])

  const clearFailed = useCallback(() => {
    for (const item of getOfflineQueueSnapshot()) {
      if (item.error) {
        removeQueuedMutation(item.queueId)
      }
    }
  }, [])

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      void syncNow()
    }
    const handleOffline = () => {
      setIsOnline(false)
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncNow()
      }
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('visibilitychange', handleVisibility)

    if (navigator.onLine && getOfflineQueueSnapshot().length > 0) {
      void syncNow()
    }

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [syncNow])

  const pendingCount = queue.length
  const failedCount = queue.filter((item) => Boolean(item.error)).length

  return {
    isOnline,
    pendingCount,
    failedCount,
    isSyncing,
    syncNow,
    clearFailed,
  }
}
