import type { QueryClient, QueryKey } from '@tanstack/react-query'

const QUERY_CACHE_KEY = 'fin-query-cache-v1'
const MAX_CACHE_AGE_MS = 7 * 24 * 60 * 60 * 1000

const PERSISTED_ROOT_KEYS = new Set([
  'accounts',
  'account_balances',
  'categories',
  'budgets',
  'transactions',
  'savings_goals',
  'savings_contributions',
  'recurring_transactions',
  'custom_periods',
  'profile',
  'salary_dates',
])

interface PersistedEntry {
  queryKey: QueryKey
  data: unknown
  dataUpdatedAt: number
}

interface PersistedSnapshot {
  savedAt: number
  entries: PersistedEntry[]
}

function shouldPersistKey(queryKey: QueryKey): boolean {
  const root = queryKey[0]
  return typeof root === 'string' && PERSISTED_ROOT_KEYS.has(root)
}

export function hydrateQueryCache(queryClient: QueryClient): void {
  try {
    const raw = localStorage.getItem(QUERY_CACHE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as PersistedSnapshot | null
    if (!parsed || !Array.isArray(parsed.entries)) return
    const cutoff = Date.now() - MAX_CACHE_AGE_MS

    for (const entry of parsed.entries) {
      if (!entry || !Array.isArray(entry.queryKey) || !shouldPersistKey(entry.queryKey)) continue
      if (typeof entry.dataUpdatedAt !== 'number' || entry.dataUpdatedAt < cutoff) continue
      queryClient.setQueryData(entry.queryKey, entry.data, {
        updatedAt: entry.dataUpdatedAt,
      })
    }
  } catch {
    // ignore corrupted cache
  }
}

export function setupQueryCachePersistence(queryClient: QueryClient): () => void {
  let dirty = false
  let debounceTimer: ReturnType<typeof setTimeout> | null = null
  let idleHandle: number | null = null

  const win =
    typeof window !== 'undefined'
      ? (window as Window & {
          requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
          cancelIdleCallback?: (id: number) => void
        })
      : null

  const clearScheduled = () => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer)
      debounceTimer = null
    }
    if (idleHandle !== null && win?.cancelIdleCallback) {
      win.cancelIdleCallback(idleHandle)
      idleHandle = null
    }
  }

  const flushNow = () => {
    clearScheduled()
    if (!dirty) return
    dirty = false
    try {
      const entries: PersistedEntry[] = []
      for (const query of queryClient.getQueryCache().getAll()) {
        if (query.state.status !== 'success' || query.state.data === undefined) continue
        if (!shouldPersistKey(query.queryKey)) continue
        entries.push({
          queryKey: query.queryKey,
          data: query.state.data,
          dataUpdatedAt: query.state.dataUpdatedAt,
        })
      }
      const snapshot: PersistedSnapshot = { savedAt: Date.now(), entries }
      localStorage.setItem(QUERY_CACHE_KEY, JSON.stringify(snapshot))
    } catch {
      // ignore storage quota errors
    }
  }

  const scheduleFlush = () => {
    dirty = true
    if (debounceTimer !== null) return
    debounceTimer = setTimeout(() => {
      debounceTimer = null
      if (win && typeof win.requestIdleCallback === 'function') {
        idleHandle = win.requestIdleCallback(flushNow, { timeout: 3000 })
      } else {
        flushNow()
      }
    }, 1500)
  }

  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (!shouldPersistKey(event.query.queryKey)) return

    if (event.type === 'removed') {
      scheduleFlush()
      return
    }
    if (
      event.type === 'updated' &&
      (event.action.type === 'success' || event.action.type === 'setState')
    ) {
      scheduleFlush()
      return
    }
    if (
      event.type === 'added' &&
      event.query.state.status === 'success' &&
      event.query.state.data !== undefined
    ) {
      scheduleFlush()
    }
  })

  const handleVisibility = () => {
    if (document.visibilityState === 'hidden') {
      flushNow()
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flushNow)
    document.addEventListener('visibilitychange', handleVisibility)
  }

  return () => {
    unsubscribe()
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', flushNow)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
    flushNow()
  }
}

export function clearQueryCacheStorage(): void {
  try {
    localStorage.removeItem(QUERY_CACHE_KEY)
  } catch {
    // ignore storage errors
  }
}
