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
  let timer: ReturnType<typeof setTimeout> | null = null

  const flush = () => {
    timer = null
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
    if (timer !== null) return
    timer = setTimeout(flush, 600)
  }

  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (
      event.type === 'updated' ||
      event.type === 'added' ||
      event.type === 'removed'
    ) {
      if (shouldPersistKey(event.query.queryKey)) {
        scheduleFlush()
      }
    }
  })

  return () => {
    unsubscribe()
    if (timer !== null) {
      clearTimeout(timer)
      flush()
    }
  }
}

export function clearQueryCacheStorage(): void {
  try {
    localStorage.removeItem(QUERY_CACHE_KEY)
  } catch {
    // ignore storage errors
  }
}
