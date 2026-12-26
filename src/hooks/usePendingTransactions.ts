import { useMemo } from 'react'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { requireUserId } from '../lib/auth'
import { todayISO } from '../lib/dates'
import { getDefaultAccountId } from '../lib/defaultAccount'
import {
  demoGetIngestToken,
  demoGetPendingTransactions,
  demoIngestPendingTransaction,
  demoRotateIngestToken,
  demoSaveTransaction,
  demoUpdatePendingStatus,
  isDemoMode,
} from '../lib/demoStore'
import {
  classifyPendingTransaction,
  type GeminiClassificationResult,
} from '../lib/geminiClassify'
import { supabase } from '../lib/supabase'
import type {
  Account,
  Category,
  PendingTransaction,
  PendingTransactionStatus,
  TransactionType,
} from '../lib/types'

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /could not find the table|does not exist/i.test(error.message ?? '')
  )
}

function generateHexToken(byteLength = 24): string {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function usePendingTransactions() {
  return useQuery({
    queryKey: ['pending_transactions'],
    staleTime: 60_000,
    queryFn: async () => {
      if (isDemoMode()) {
        return { items: demoGetPendingTransactions(), tableMissing: false }
      }

      const { data, error } = await supabase
        .from('pending_transactions')
        .select('*')
        .eq('status', 'pending')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })

      if (error) {
        if (isMissingTableError(error)) {
          return { items: [] as PendingTransaction[], tableMissing: true }
        }
        throw error
      }

      return {
        items: (data ?? []) as PendingTransaction[],
        tableMissing: false,
      }
    },
  })
}

export interface BulkApproveItem {
  pendingId: string
  type: TransactionType
  amount: number
  date: string
  account_id: string
  category_id: string | null
  transfer_account_id: string | null
  note: string | null
}

export function useBulkDismissPending() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (ids.length === 0) return
      if (isDemoMode()) {
        for (const id of ids) {
          demoUpdatePendingStatus(id, 'dismissed')
        }
        return
      }
      const { error } = await supabase
        .from('pending_transactions')
        .update({ status: 'dismissed' })
        .in('id', ids)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pending_transactions'] })
    },
  })
}

export function useBulkApprovePending() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (items: BulkApproveItem[]) => {
      if (items.length === 0) return
      if (isDemoMode()) {
        for (const item of items) {
          demoSaveTransaction({
            type: item.type,
            amount: item.amount,
            date: item.date,
            account_id: item.account_id,
            category_id: item.type === 'transfer' ? null : item.category_id,
            transfer_account_id: item.type === 'transfer' ? item.transfer_account_id : null,
            note: item.note,
          })
          demoUpdatePendingStatus(item.pendingId, 'approved')
        }
        return
      }

      const userId = await requireUserId()
      const txRows = items.map((item) => ({
        user_id: userId,
        type: item.type,
        amount: item.amount,
        date: item.date,
        account_id: item.account_id,
        category_id: item.type === 'transfer' ? null : item.category_id,
        transfer_account_id: item.type === 'transfer' ? item.transfer_account_id : null,
        note: item.note,
      }))

      const { error: insertError } = await supabase.from('transactions').insert(txRows)
      if (insertError) throw insertError

      const pendingIds = items.map((item) => item.pendingId)
      const { error: updateError } = await supabase
        .from('pending_transactions')
        .update({ status: 'approved' })
        .in('id', pendingIds)
      if (updateError) throw updateError
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pending_transactions'] })
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['account_balances'] })
      queryClient.invalidateQueries({ queryKey: ['salary_dates'] })
    },
  })
}

export function useMarkPendingStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: string
      status: Exclude<PendingTransactionStatus, 'pending'>
    }) => {
      if (isDemoMode()) {
        demoUpdatePendingStatus(id, status)
        return
      }
      const { error } = await supabase
        .from('pending_transactions')
        .update({ status })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pending_transactions'] })
    },
  })
}

export function useIngestToken() {
  return useQuery({
    queryKey: ['ingest_token'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (isDemoMode()) {
        return { token: demoGetIngestToken(), tableMissing: false }
      }

      const { data, error } = await supabase
        .from('ingest_tokens')
        .select('token')
        .maybeSingle()

      if (error) {
        if (isMissingTableError(error)) {
          return { token: null as string | null, tableMissing: true }
        }
        throw error
      }

      return {
        token: (data?.token as string | undefined) ?? null,
        tableMissing: false,
      }
    },
  })
}

export function useRotateIngestToken() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      if (isDemoMode()) {
        return demoRotateIngestToken()
      }
      const userId = await requireUserId()
      const token = generateHexToken(24)
      const { error } = await supabase
        .from('ingest_tokens')
        .upsert({ user_id: userId, token }, { onConflict: 'user_id' })
      if (error) throw error
      return token
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ingest_token'] })
    },
  })
}

export function pendingClassificationQueryKey(id: string, defaultAccountId = '') {
  return ['pending_ai_classification', id, defaultAccountId] as const
}

export function usePendingClassifications(
  items: PendingTransaction[],
  accounts: Account[],
  categories: Category[],
) {
  const capped = useMemo(() => items.slice(0, 10), [items])
  const canClassify = accounts.length > 0 || categories.length > 0
  const defaultAccountId = getDefaultAccountId()

  const results = useQueries({
    queries: capped.map((item) => ({
      queryKey: pendingClassificationQueryKey(item.id, defaultAccountId),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        classifyPendingTransaction({
          pending: item,
          accounts,
          categories,
          defaultAccountId,
          signal,
        }),
      enabled: canClassify,
      staleTime: 10 * 60_000,
      retry: false,
    })),
  })

  return useMemo(() => {
    const map = new Map<
      string,
      { data?: GeminiClassificationResult; isLoading: boolean; error: Error | null }
    >()
    capped.forEach((item, index) => {
      const q = results[index]
      if (!q) return
      map.set(item.id, {
        data: q.data,
        isLoading: q.isPending && q.fetchStatus === 'fetching',
        error: q.error instanceof Error ? q.error : null,
      })
    })
    return map
  }, [capped, results])
}

export function usePendingClassification(
  pending: PendingTransaction | null | undefined,
  accounts: Account[],
  categories: Category[],
) {
  const canClassify = Boolean(pending) && (accounts.length > 0 || categories.length > 0)
  const defaultAccountId = getDefaultAccountId()
  return useQuery({
    queryKey: pendingClassificationQueryKey(pending?.id ?? '__none__', defaultAccountId),
    queryFn: ({ signal }) =>
      classifyPendingTransaction({
        pending: pending!,
        accounts,
        categories,
        defaultAccountId,
        signal,
      }),
    enabled: canClassify,
    staleTime: 10 * 60_000,
    retry: false,
  })
}

export function useSendTestPending() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (token: string) => {
      if (isDemoMode()) {
        demoIngestPendingTransaction({
          source: 'gmail',
          external_id: `test-${Date.now()}`,
          type: 'expense',
          amount: 45_000,
          date: todayISO(),
          merchant: 'Kopi Kenangan (Test)',
          note: 'QRIS test receipt',
          account_hint: 'BCA',
          raw_sender: 'bca@bca.co.id',
          raw_subject: 'Transaksi QRIS Berhasil Rp 45.000',
          raw_snippet: 'Test email sent from Settings to verify your Pending Review queue.',
        })
        return
      }

      const { error } = await supabase.rpc('ingest_pending_transaction', {
        p_token: token,
        p_external_id: `test-${Date.now()}`,
        p_source: 'gmail',
        p_type: 'expense',
        p_amount: 45_000,
        p_date: todayISO(),
        p_merchant: 'Kopi Kenangan (Test)',
        p_note: 'QRIS test receipt',
        p_account_hint: 'BCA',
        p_raw_sender: 'bca@bca.co.id',
        p_raw_subject: 'Transaksi QRIS Berhasil Rp 45.000',
        p_raw_snippet: 'Test email sent from Settings to verify your Pending Review queue.',
      })
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pending_transactions'] })
    },
  })
}
