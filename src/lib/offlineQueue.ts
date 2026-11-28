import type { QueryClient } from '@tanstack/react-query'
import { requireUserId } from './auth'
import { dueDateInPeriod, todayISO, type PaycheckPeriod } from './dates'
import { supabase } from './supabase'
import type {
  Account,
  AccountBalance,
  Budget,
  Category,
  RecurringTransactionWithRelations,
  SavingsContribution,
  TransactionType,
  TransactionWithRelations,
} from './types'

const QUEUE_STORAGE_KEY = 'fin-offline-queue-v1'
const OFFLINE_ID_PREFIX = 'offline-'

export interface TransactionFiltersLike {
  from?: string
  to?: string
  accountId?: string
  categoryId?: string
  type?: TransactionType
  limit?: number
}

export interface TransactionInput {
  id?: string
  type: TransactionType
  amount: number
  date: string
  account_id: string
  category_id: string | null
  transfer_account_id: string | null
  note: string | null
  admin_fee?: number
  admin_fee_category_id?: string | null
  admin_fee_note?: string | null
}

export interface BudgetInput {
  id?: string
  category_id: string
  period: string
  amount: number
  threshold: number
}

export interface LogRecurringInput {
  item: RecurringTransactionWithRelations
  period: PaycheckPeriod
  periodKey: string
}

export interface SavingsContributionSyncInput {
  enabled: boolean
  counterpartyAccountId: string
  goalAccountId: string
  goalName: string
  existingTransactionId?: string | null
}

export interface SavingsContributionInput {
  id?: string
  goal_id: string
  amount: number
  date: string
  note: string | null
  syncTransfer?: SavingsContributionSyncInput
}

export interface DeleteSavingsContributionInput {
  id: string
  transactionId?: string | null
}

export type QueuedMutation =
  | {
      queueId: string
      createdAt: number
      kind: 'save_transaction'
      tempId?: string
      payload: TransactionInput
      error?: string
    }
  | {
      queueId: string
      createdAt: number
      kind: 'delete_transaction'
      payload: { id: string }
      error?: string
    }
  | {
      queueId: string
      createdAt: number
      kind: 'save_budget'
      tempId?: string
      payload: BudgetInput
      error?: string
    }
  | {
      queueId: string
      createdAt: number
      kind: 'delete_budget'
      payload: { id: string }
      error?: string
    }
  | {
      queueId: string
      createdAt: number
      kind: 'log_recurring'
      tempId?: string
      payload: LogRecurringInput
      error?: string
    }
  | {
      queueId: string
      createdAt: number
      kind: 'save_savings_contribution'
      tempId?: string
      payload: SavingsContributionInput
      error?: string
    }
  | {
      queueId: string
      createdAt: number
      kind: 'delete_savings_contribution'
      payload: DeleteSavingsContributionInput
      error?: string
    }

type NewQueuedMutation =
  | Omit<Extract<QueuedMutation, { kind: 'save_transaction' }>, 'queueId' | 'createdAt'>
  | Omit<Extract<QueuedMutation, { kind: 'delete_transaction' }>, 'queueId' | 'createdAt'>
  | Omit<Extract<QueuedMutation, { kind: 'save_budget' }>, 'queueId' | 'createdAt'>
  | Omit<Extract<QueuedMutation, { kind: 'delete_budget' }>, 'queueId' | 'createdAt'>
  | Omit<Extract<QueuedMutation, { kind: 'log_recurring' }>, 'queueId' | 'createdAt'>
  | Omit<Extract<QueuedMutation, { kind: 'save_savings_contribution' }>, 'queueId' | 'createdAt'>
  | Omit<Extract<QueuedMutation, { kind: 'delete_savings_contribution' }>, 'queueId' | 'createdAt'>

export function isOffline(): boolean {
  return typeof navigator !== 'undefined' && !navigator.onLine
}

export function isOfflineTempId(id?: string | null): boolean {
  return Boolean(id && id.startsWith(OFFLINE_ID_PREFIX))
}

export function createOfflineTempId(): string {
  return `${OFFLINE_ID_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export function isNetworkError(error: unknown): boolean {
  if (isOffline()) return true
  if (error instanceof TypeError) return true
  const message =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object'
        ? [
            (error as { message?: unknown }).message,
            (error as { details?: unknown }).details,
          ]
            .filter((part): part is string => typeof part === 'string')
            .join(' ')
        : ''
  return /failed to fetch|network\s?error|networkerror|fetch failed|load failed|err_internet_disconnected|timeout|aborted|offline/i.test(
    message,
  )
}

let cachedQueue: QueuedMutation[] | null = null
const listeners = new Set<() => void>()

function readQueueFromStorage(): QueuedMutation[] {
  try {
    const raw = localStorage.getItem(QUEUE_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as QueuedMutation[]) : []
  } catch {
    return []
  }
}

function writeQueue(next: QueuedMutation[]): void {
  cachedQueue = next
  try {
    localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // ignore storage quota errors
  }
  for (const listener of listeners) {
    listener()
  }
}

export function getOfflineQueueSnapshot(): QueuedMutation[] {
  if (cachedQueue === null) {
    cachedQueue = readQueueFromStorage()
  }
  return cachedQueue
}

export function subscribeOfflineQueue(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function enqueueOfflineMutation(item: NewQueuedMutation): QueuedMutation {
  const entry: QueuedMutation = {
    ...(item as QueuedMutation),
    queueId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
  }
  const current = getOfflineQueueSnapshot()
  writeQueue([...current, entry])
  return entry
}

export function removeQueuedMutation(queueId: string): void {
  const current = getOfflineQueueSnapshot()
  const next = current.filter((item) => item.queueId !== queueId)
  if (next.length !== current.length) {
    writeQueue(next)
  }
}

export function updateQueuedMutationError(queueId: string, error?: string): void {
  const current = getOfflineQueueSnapshot()
  const next = current.map((item) => (item.queueId === queueId ? { ...item, error } : item))
  writeQueue(next)
}

export function clearOfflineQueue(): void {
  writeQueue([])
}

export function removePendingByTempId(tempId: string): boolean {
  const current = getOfflineQueueSnapshot()
  const next = current.filter((item) => !('tempId' in item && item.tempId === tempId))
  if (next.length === current.length) return false
  writeQueue(next)
  return true
}

export function updatePendingByTempId(
  tempId: string,
  updater: (item: QueuedMutation) => QueuedMutation,
): boolean {
  const current = getOfflineQueueSnapshot()
  let found = false
  const next = current.map((item) => {
    if ('tempId' in item && item.tempId === tempId) {
      found = true
      return updater(item)
    }
    return item
  })
  if (found) writeQueue(next)
  return found
}

// ---------------------------------------------------------------------------
// Shared Supabase mutation executors (used online & during offline replay)
// ---------------------------------------------------------------------------

export async function executeSaveTransaction(payload: TransactionInput): Promise<void> {
  const { id, admin_fee, admin_fee_category_id, admin_fee_note, ...fields } = payload
  const normalized = {
    ...fields,
    category_id: fields.type === 'transfer' ? null : fields.category_id,
    transfer_account_id: fields.type === 'transfer' ? fields.transfer_account_id : null,
  }

  if (id && !isOfflineTempId(id)) {
    const { error } = await supabase.from('transactions').update(normalized).eq('id', id)
    if (error) throw error
    return
  }

  const userId = await requireUserId()
  const transferRow = { ...normalized, user_id: userId }
  if (normalized.type === 'transfer' && admin_fee && admin_fee > 0) {
    const feeExpenseRow = {
      user_id: userId,
      type: 'expense' as const,
      amount: admin_fee,
      date: normalized.date,
      account_id: normalized.account_id,
      category_id: admin_fee_category_id ?? null,
      transfer_account_id: null,
      note: admin_fee_note?.trim() || 'Transfer admin fee',
    }
    const { error } = await supabase.from('transactions').insert([transferRow, feeExpenseRow])
    if (error) throw error
    return
  }

  const { error } = await supabase.from('transactions').insert(transferRow)
  if (error) throw error
}

export async function executeDeleteTransaction(id: string): Promise<void> {
  if (isOfflineTempId(id)) return
  const { error } = await supabase.from('transactions').delete().eq('id', id)
  if (error) throw error
}

export async function executeSaveBudget(payload: BudgetInput): Promise<void> {
  const { id, ...fields } = payload
  if (id && !isOfflineTempId(id)) {
    const { error } = await supabase.from('budgets').update(fields).eq('id', id)
    if (error) throw error
    return
  }
  const userId = await requireUserId()
  const { error } = await supabase.from('budgets').insert({ ...fields, user_id: userId })
  if (error) throw error
}

export async function executeDeleteBudget(id: string): Promise<void> {
  if (isOfflineTempId(id)) return
  const { error } = await supabase.from('budgets').delete().eq('id', id)
  if (error) throw error
}

export async function executeLogRecurring({
  item,
  period,
  periodKey,
}: LogRecurringInput): Promise<void> {
  const userId = await requireUserId()
  const dueDate = dueDateInPeriod(period, item.day_of_month)
  const today = todayISO()
  const date = dueDate <= today ? dueDate : today

  const { error: txError } = await supabase.from('transactions').insert({
    user_id: userId,
    type: item.type,
    amount: Number(item.amount),
    date,
    account_id: item.account_id,
    category_id: item.type === 'transfer' ? null : item.category_id,
    transfer_account_id: item.type === 'transfer' ? item.transfer_account_id : null,
    note: item.note || item.name,
  })
  if (txError) throw txError

  const { error: recError } = await supabase
    .from('recurring_transactions')
    .update({ last_logged_period: periodKey })
    .eq('id', item.id)
  if (recError) throw recError
}

export async function executeSaveSavingsContribution(
  payload: SavingsContributionInput,
): Promise<void> {
  const userId = await requireUserId()
  const { id, syncTransfer, ...fields } = payload
  let transactionId: string | null | undefined

  if (syncTransfer?.enabled) {
    const isDeposit = fields.amount > 0
    const transferPayload = {
      type: 'transfer' as const,
      amount: Math.abs(fields.amount),
      date: fields.date,
      account_id: isDeposit ? syncTransfer.counterpartyAccountId : syncTransfer.goalAccountId,
      transfer_account_id: isDeposit
        ? syncTransfer.goalAccountId
        : syncTransfer.counterpartyAccountId,
      category_id: null,
      note: fields.note || `Savings: ${syncTransfer.goalName}`,
    }

    if (syncTransfer.existingTransactionId && !isOfflineTempId(syncTransfer.existingTransactionId)) {
      const { data: updatedTx, error: txUpdateError } = await supabase
        .from('transactions')
        .update(transferPayload)
        .eq('id', syncTransfer.existingTransactionId)
        .select('id')
        .maybeSingle()
      if (txUpdateError) throw txUpdateError

      if (updatedTx?.id) {
        transactionId = updatedTx.id
      } else {
        const { data: insertedTx, error: txInsertError } = await supabase
          .from('transactions')
          .insert({ ...transferPayload, user_id: userId })
          .select('id')
          .single()
        if (txInsertError) throw txInsertError
        transactionId = insertedTx.id
      }
    } else {
      const { data: insertedTx, error: txInsertError } = await supabase
        .from('transactions')
        .insert({ ...transferPayload, user_id: userId })
        .select('id')
        .single()
      if (txInsertError) throw txInsertError
      transactionId = insertedTx.id
    }
  } else if (
    syncTransfer &&
    !syncTransfer.enabled &&
    syncTransfer.existingTransactionId &&
    !isOfflineTempId(syncTransfer.existingTransactionId)
  ) {
    const { error: txDeleteError } = await supabase
      .from('transactions')
      .delete()
      .eq('id', syncTransfer.existingTransactionId)
    if (txDeleteError) throw txDeleteError
    transactionId = null
  }

  const recordFields =
    transactionId !== undefined ? { ...fields, transaction_id: transactionId } : fields

  const { error } =
    id && !isOfflineTempId(id)
      ? await supabase
          .from('savings_contributions')
          .update(recordFields)
          .eq('id', id)
          .eq('user_id', userId)
      : await supabase.from('savings_contributions').insert({ ...recordFields, user_id: userId })
  if (error) throw error
}

export async function executeDeleteSavingsContribution({
  id,
  transactionId,
}: DeleteSavingsContributionInput): Promise<void> {
  if (isOfflineTempId(id)) return
  const { error } = await supabase.from('savings_contributions').delete().eq('id', id)
  if (error) throw error
  if (transactionId && !isOfflineTempId(transactionId)) {
    await supabase.from('transactions').delete().eq('id', transactionId)
  }
}

export async function replayQueuedMutation(item: QueuedMutation): Promise<void> {
  switch (item.kind) {
    case 'save_transaction':
      await executeSaveTransaction(item.payload)
      return
    case 'delete_transaction':
      await executeDeleteTransaction(item.payload.id)
      return
    case 'save_budget':
      await executeSaveBudget(item.payload)
      return
    case 'delete_budget':
      await executeDeleteBudget(item.payload.id)
      return
    case 'log_recurring':
      await executeLogRecurring(item.payload)
      return
    case 'save_savings_contribution':
      await executeSaveSavingsContribution(item.payload)
      return
    case 'delete_savings_contribution':
      await executeDeleteSavingsContribution(item.payload)
  }
}

// ---------------------------------------------------------------------------
// Optimistic React Query cache helpers for instant offline UI updates
// ---------------------------------------------------------------------------

function adjustAccountBalances(
  queryClient: QueryClient,
  deltas: Array<{ accountId: string; delta: number }>,
) {
  if (deltas.length === 0) return
  queryClient.setQueryData<AccountBalance[]>(['account_balances'], (prev) => {
    if (!prev) return prev
    return prev.map((row) => {
      const totalDelta = deltas
        .filter((d) => d.accountId === row.account_id)
        .reduce((sum, d) => sum + d.delta, 0)
      if (totalDelta === 0) return row
      return { ...row, balance: Number(row.balance) + totalDelta }
    })
  })
}

function balanceDeltasForTransaction(tx: {
  type: TransactionType
  amount: number
  account_id: string
  transfer_account_id: string | null
}): Array<{ accountId: string; delta: number }> {
  const amt = Number(tx.amount)
  if (tx.type === 'income') return [{ accountId: tx.account_id, delta: amt }]
  if (tx.type === 'expense') return [{ accountId: tx.account_id, delta: -amt }]
  const deltas = [{ accountId: tx.account_id, delta: -amt }]
  if (tx.transfer_account_id) {
    deltas.push({ accountId: tx.transfer_account_id, delta: amt })
  }
  return deltas
}

function findCachedTransaction(
  queryClient: QueryClient,
  id: string,
): TransactionWithRelations | undefined {
  for (const query of queryClient.getQueryCache().findAll({ queryKey: ['transactions'] })) {
    const rows = query.state.data as TransactionWithRelations[] | undefined
    const found = rows?.find((row) => row.id === id)
    if (found) return found
  }
  return undefined
}

function matchesTransactionFilters(
  tx: TransactionWithRelations,
  filters: TransactionFiltersLike | undefined,
): boolean {
  if (!filters) return true
  if (filters.from && tx.date < filters.from) return false
  if (filters.to && tx.date > filters.to) return false
  if (filters.accountId && tx.account_id !== filters.accountId) return false
  if (filters.categoryId && tx.category_id !== filters.categoryId) return false
  if (filters.type && tx.type !== filters.type) return false
  return true
}

function buildRelationTx(
  queryClient: QueryClient,
  id: string,
  fields: {
    type: TransactionType
    amount: number
    date: string
    account_id: string
    category_id: string | null
    transfer_account_id: string | null
    note: string | null
  },
): TransactionWithRelations {
  const accounts = queryClient.getQueryData<Account[]>(['accounts']) ?? []
  const categories = queryClient.getQueryData<Category[]>(['categories']) ?? []

  const accountObj = accounts.find((a) => a.id === fields.account_id) ?? null
  const transferAccountObj = fields.transfer_account_id
    ? (accounts.find((a) => a.id === fields.transfer_account_id) ?? null)
    : null
  const categoryObj = fields.category_id
    ? (categories.find((c) => c.id === fields.category_id) ?? null)
    : null

  return {
    id,
    account_id: fields.account_id,
    category_id: fields.type === 'transfer' ? null : fields.category_id,
    type: fields.type,
    amount: fields.amount,
    date: fields.date,
    note: fields.note,
    transfer_account_id: fields.type === 'transfer' ? fields.transfer_account_id : null,
    account: accountObj
      ? { id: accountObj.id, name: accountObj.name, color: accountObj.color }
      : null,
    category:
      fields.type !== 'transfer' && categoryObj
        ? { id: categoryObj.id, name: categoryObj.name, color: categoryObj.color }
        : null,
    transfer_account:
      fields.type === 'transfer' && transferAccountObj
        ? {
            id: transferAccountObj.id,
            name: transferAccountObj.name,
            color: transferAccountObj.color,
          }
        : null,
  }
}

export function applyOptimisticTransactionSave(
  queryClient: QueryClient,
  payload: TransactionInput,
  tempId: string,
): void {
  const isEdit = Boolean(payload.id)
  const previous = payload.id ? findCachedTransaction(queryClient, payload.id) : undefined
  const mainId = payload.id ?? tempId
  const mainTx = buildRelationTx(queryClient, mainId, {
    type: payload.type,
    amount: payload.amount,
    date: payload.date,
    account_id: payload.account_id,
    category_id: payload.type === 'transfer' ? null : payload.category_id,
    transfer_account_id: payload.type === 'transfer' ? payload.transfer_account_id : null,
    note: payload.note,
  })

  const extraFeeTx =
    !isEdit && payload.type === 'transfer' && payload.admin_fee && payload.admin_fee > 0
      ? buildRelationTx(queryClient, `${tempId}-fee`, {
          type: 'expense',
          amount: payload.admin_fee,
          date: payload.date,
          account_id: payload.account_id,
          category_id: payload.admin_fee_category_id ?? null,
          transfer_account_id: null,
          note: payload.admin_fee_note?.trim() || 'Transfer admin fee',
        })
      : null

  const newItems = extraFeeTx ? [extraFeeTx, mainTx] : [mainTx]

  for (const query of queryClient.getQueryCache().findAll({ queryKey: ['transactions'] })) {
    const filters = query.queryKey[1] as TransactionFiltersLike | undefined
    queryClient.setQueryData<TransactionWithRelations[]>(query.queryKey, (prev) => {
      if (!prev) return prev
      const withoutTarget = isEdit ? prev.filter((row) => row.id !== mainId) : prev
      const matchingNew = newItems.filter((item) => matchesTransactionFilters(item, filters))
      if (matchingNew.length === 0 && !isEdit) return prev
      const combined = [...matchingNew, ...withoutTarget].sort((a, b) =>
        b.date.localeCompare(a.date),
      )
      return filters?.limit ? combined.slice(0, filters.limit) : combined
    })
  }

  const deltas: Array<{ accountId: string; delta: number }> = []
  if (previous) {
    for (const d of balanceDeltasForTransaction(previous)) {
      deltas.push({ accountId: d.accountId, delta: -d.delta })
    }
  }
  for (const item of newItems) {
    deltas.push(...balanceDeltasForTransaction(item))
  }
  adjustAccountBalances(queryClient, deltas)
}

export function applyOptimisticTransactionDelete(queryClient: QueryClient, id: string): void {
  const previous = findCachedTransaction(queryClient, id)
  if (previous) {
    const reversed = balanceDeltasForTransaction(previous).map((d) => ({
      accountId: d.accountId,
      delta: -d.delta,
    }))
    adjustAccountBalances(queryClient, reversed)
  }

  for (const query of queryClient.getQueryCache().findAll({ queryKey: ['transactions'] })) {
    queryClient.setQueryData<TransactionWithRelations[]>(query.queryKey, (prev) =>
      prev ? prev.filter((row) => row.id !== id) : prev,
    )
  }
}

export function applyOptimisticBudgetSave(
  queryClient: QueryClient,
  payload: BudgetInput,
  tempId: string,
): void {
  queryClient.setQueryData<Budget[]>(['budgets'], (prev) => {
    const list = prev ?? []
    const targetId = payload.id ?? tempId
    const existingIndex = list.findIndex(
      (b) =>
        b.id === targetId ||
        (!payload.id && b.period === payload.period && b.category_id === payload.category_id),
    )
    const nextRow: Budget = {
      id: existingIndex >= 0 ? list[existingIndex].id : targetId,
      user_id: list[existingIndex]?.user_id ?? 'offline',
      category_id: payload.category_id,
      period: payload.period,
      amount: payload.amount,
      threshold: payload.threshold,
      created_at: list[existingIndex]?.created_at ?? new Date().toISOString(),
    }
    if (existingIndex >= 0) {
      return list.map((b, i) => (i === existingIndex ? nextRow : b))
    }
    return [nextRow, ...list]
  })
}

export function applyOptimisticBudgetDelete(queryClient: QueryClient, id: string): void {
  queryClient.setQueryData<Budget[]>(['budgets'], (prev) =>
    prev ? prev.filter((row) => row.id !== id) : prev,
  )
}

export function applyOptimisticRecurringLog(
  queryClient: QueryClient,
  payload: LogRecurringInput,
  tempId: string,
): void {
  queryClient.setQueryData<{ items: RecurringTransactionWithRelations[]; tableMissing: boolean }>(
    ['recurring_transactions'],
    (prev) => {
      if (!prev) return prev
      return {
        ...prev,
        items: prev.items.map((item) =>
          item.id === payload.item.id
            ? { ...item, last_logged_period: payload.periodKey }
            : item,
        ),
      }
    },
  )

  const dueDate = dueDateInPeriod(payload.period, payload.item.day_of_month)
  const today = todayISO()
  const date = dueDate <= today ? dueDate : today

  applyOptimisticTransactionSave(
    queryClient,
    {
      type: payload.item.type,
      amount: Number(payload.item.amount),
      date,
      account_id: payload.item.account_id,
      category_id: payload.item.type === 'transfer' ? null : payload.item.category_id,
      transfer_account_id:
        payload.item.type === 'transfer' ? payload.item.transfer_account_id : null,
      note: payload.item.note || payload.item.name,
    },
    tempId,
  )
}

export function applyOptimisticSavingsContributionSave(
  queryClient: QueryClient,
  payload: SavingsContributionInput,
  tempId: string,
): void {
  queryClient.setQueryData<SavingsContribution[]>(['savings_contributions'], (prev) => {
    const list = prev ?? []
    const targetId = payload.id ?? tempId
    const existingIndex = list.findIndex((row) => row.id === targetId)
    const nextRow: SavingsContribution = {
      id: targetId,
      user_id: list[existingIndex]?.user_id ?? 'offline',
      goal_id: payload.goal_id,
      amount: payload.amount,
      date: payload.date,
      note: payload.note,
      transaction_id: list[existingIndex]?.transaction_id ?? null,
      created_at: list[existingIndex]?.created_at ?? new Date().toISOString(),
    }
    if (existingIndex >= 0) {
      return list.map((row, i) => (i === existingIndex ? nextRow : row))
    }
    return [nextRow, ...list]
  })
}

export function applyOptimisticSavingsContributionDelete(
  queryClient: QueryClient,
  payload: DeleteSavingsContributionInput,
): void {
  queryClient.setQueryData<SavingsContribution[]>(['savings_contributions'], (prev) =>
    prev ? prev.filter((row) => row.id !== payload.id) : prev,
  )
  if (payload.transactionId) {
    applyOptimisticTransactionDelete(queryClient, payload.transactionId)
  }
}
