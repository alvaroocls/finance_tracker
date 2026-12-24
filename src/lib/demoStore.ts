import { addDays, format, subMonths } from 'date-fns'
import type { CopyBudgetsInput } from '../hooks/useBudgets'
import type { CategoryInput } from '../hooks/useCategories'
import type { DeleteCustomPeriodInput, SaveCustomPeriodInput } from '../hooks/useCustomPeriods'
import type { UpdateProfileInput } from '../hooks/useProfile'
import type { RecurringTransactionInput } from '../hooks/useRecurring'
import type { SavingsGoalInput } from '../hooks/useSavings'
import type { TransactionFilters } from '../hooks/useTransactions'
import type { AccountInput } from '../hooks/useAccounts'
import { dueDateInPeriod, isoDate, looksLikeSalary, todayISO } from './dates'
import type {
  BudgetInput,
  DeleteSavingsContributionInput,
  LogRecurringInput,
  SavingsContributionInput,
  TransactionInput,
} from './offlineQueue'
import type {
  Account,
  AccountBalance,
  Budget,
  Category,
  CustomPeriod,
  PendingTransaction,
  PendingTransactionStatus,
  Profile,
  RecurringTransaction,
  RecurringTransactionWithRelations,
  SavingsContribution,
  SavingsGoal,
  Transaction,
  TransactionType,
  TransactionWithRelations,
} from './types'

const DEMO_MODE_KEY = 'fin-demo-mode'
const DEMO_DATA_KEY = 'fin-demo-data-v1'

export const DEMO_USER_ID = '00000000-0000-0000-0000-00000000de00'
export const DEMO_USER_EMAIL = 'demo@financetracker.local'

interface DemoState {
  profile: Profile
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  budgets: Budget[]
  savingsGoals: SavingsGoal[]
  savingsContributions: SavingsContribution[]
  recurringTransactions: RecurringTransaction[]
  customPeriods: CustomPeriod[]
  pendingTransactions?: PendingTransaction[]
  ingestToken?: string
}

let idCounter = 0
function nextDemoId(prefix: string): string {
  idCounter += 1
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${idCounter}`
}

export function isDemoMode(): boolean {
  try {
    return localStorage.getItem(DEMO_MODE_KEY) === 'true'
  } catch {
    return false
  }
}

function setDemoModeFlag(active: boolean): void {
  try {
    if (active) {
      localStorage.setItem(DEMO_MODE_KEY, 'true')
    } else {
      localStorage.removeItem(DEMO_MODE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

export function clearDemoStore(): void {
  setDemoModeFlag(false)
  try {
    localStorage.removeItem(DEMO_DATA_KEY)
  } catch {
    // ignore storage errors
  }
}

function createSeedState(): DemoState {
  const now = new Date()
  const nowIso = now.toISOString()
  const todayStr = todayISO()
  const salaryDay = 25

  const checkingId = 'demo-acc-bca'
  const savingsId = 'demo-acc-mandiri'
  const gopayId = 'demo-acc-gopay'
  const cashId = 'demo-acc-cash'

  const accounts: Account[] = [
    {
      id: checkingId,
      user_id: DEMO_USER_ID,
      name: 'BCA Checking',
      type: 'bank',
      opening_balance: 5_000_000,
      color: '#3b82f6',
      archived: false,
      created_at: nowIso,
    },
    {
      id: savingsId,
      user_id: DEMO_USER_ID,
      name: 'Mandiri Savings',
      type: 'bank',
      opening_balance: 12_000_000,
      color: '#10b981',
      archived: false,
      created_at: nowIso,
    },
    {
      id: gopayId,
      user_id: DEMO_USER_ID,
      name: 'GoPay',
      type: 'ewallet',
      opening_balance: 850_000,
      color: '#0ea5e9',
      archived: false,
      created_at: nowIso,
    },
    {
      id: cashId,
      user_id: DEMO_USER_ID,
      name: 'Cash Wallet',
      type: 'cash',
      opening_balance: 500_000,
      color: '#f59e0b',
      archived: false,
      created_at: nowIso,
    },
  ]

  const catSalary = 'demo-cat-salary'
  const catFreelance = 'demo-cat-freelance'
  const catInvestment = 'demo-cat-investment'
  const catOtherIncome = 'demo-cat-other-income'
  const catFood = 'demo-cat-food'
  const catGroceries = 'demo-cat-groceries'
  const catTransport = 'demo-cat-transport'
  const catBills = 'demo-cat-bills'
  const catShopping = 'demo-cat-shopping'
  const catEntertainment = 'demo-cat-entertainment'
  const catHealth = 'demo-cat-health'
  const catEducation = 'demo-cat-education'
  const catHousing = 'demo-cat-housing'
  const catOtherExpense = 'demo-cat-other-expense'

  const categories: Category[] = [
    { id: catSalary, user_id: DEMO_USER_ID, name: 'Salary', type: 'income', color: '#10b981', is_default: true, created_at: nowIso },
    { id: catFreelance, user_id: DEMO_USER_ID, name: 'Freelance', type: 'income', color: '#22c55e', is_default: true, created_at: nowIso },
    { id: catInvestment, user_id: DEMO_USER_ID, name: 'Investment', type: 'income', color: '#14b8a6', is_default: true, created_at: nowIso },
    { id: catOtherIncome, user_id: DEMO_USER_ID, name: 'Other Income', type: 'income', color: '#84cc16', is_default: true, created_at: nowIso },
    { id: catFood, user_id: DEMO_USER_ID, name: 'Food & Dining', type: 'expense', color: '#f97316', is_default: true, created_at: nowIso },
    { id: catGroceries, user_id: DEMO_USER_ID, name: 'Groceries', type: 'expense', color: '#eab308', is_default: true, created_at: nowIso },
    { id: catTransport, user_id: DEMO_USER_ID, name: 'Transport', type: 'expense', color: '#3b82f6', is_default: true, created_at: nowIso },
    { id: catBills, user_id: DEMO_USER_ID, name: 'Bills & Utilities', type: 'expense', color: '#8b5cf6', is_default: true, created_at: nowIso },
    { id: catShopping, user_id: DEMO_USER_ID, name: 'Shopping', type: 'expense', color: '#ec4899', is_default: true, created_at: nowIso },
    { id: catEntertainment, user_id: DEMO_USER_ID, name: 'Entertainment', type: 'expense', color: '#f43f5e', is_default: true, created_at: nowIso },
    { id: catHealth, user_id: DEMO_USER_ID, name: 'Health', type: 'expense', color: '#06b6d4', is_default: true, created_at: nowIso },
    { id: catEducation, user_id: DEMO_USER_ID, name: 'Education', type: 'expense', color: '#6366f1', is_default: true, created_at: nowIso },
    { id: catHousing, user_id: DEMO_USER_ID, name: 'Housing', type: 'expense', color: '#a855f7', is_default: true, created_at: nowIso },
    { id: catOtherExpense, user_id: DEMO_USER_ID, name: 'Other Expense', type: 'expense', color: '#64748b', is_default: true, created_at: nowIso },
  ]

  const transactions: Transaction[] = []
  let txIndex = 0
  const pushTx = (
    tx: Omit<Transaction, 'id' | 'user_id' | 'created_at' | 'updated_at'>,
  ) => {
    txIndex += 1
    const stamp = new Date(Date.now() - txIndex * 1000).toISOString()
    transactions.push({
      ...tx,
      id: `demo-tx-${txIndex}`,
      user_id: DEMO_USER_ID,
      created_at: stamp,
      updated_at: stamp,
    })
  }

  const salaryDates: Date[] = []
  for (let offset = -4; offset <= 0; offset += 1) {
    const base = subMonths(new Date(now.getFullYear(), now.getMonth(), salaryDay), -offset)
    if (isoDate(base) <= todayStr) {
      salaryDates.push(base)
    }
  }
  if (salaryDates.length === 0) {
    salaryDates.push(new Date(now.getFullYear(), now.getMonth() - 1, salaryDay))
  }

  const expensePresets: Array<{
    categoryId: string
    accountId: string
    amount: number
    note: string
  }> = [
    { categoryId: catFood, accountId: gopayId, amount: 48_000, note: 'Lunch & iced coffee' },
    { categoryId: catTransport, accountId: gopayId, amount: 32_000, note: 'GoRide commute' },
    { categoryId: catGroceries, accountId: checkingId, amount: 185_000, note: 'Weekly groceries' },
    { categoryId: catFood, accountId: cashId, amount: 35_000, note: 'Dinner street food' },
    { categoryId: catEntertainment, accountId: checkingId, amount: 120_000, note: 'Cinema & snacks' },
    { categoryId: catBills, accountId: checkingId, amount: 275_000, note: 'Electricity & water' },
    { categoryId: catShopping, accountId: checkingId, amount: 210_000, note: 'Household essentials' },
    { categoryId: catHealth, accountId: gopayId, amount: 95_000, note: 'Vitamins & pharmacy' },
  ]

  salaryDates.forEach((salDate, periodIdx) => {
    const salIso = isoDate(salDate)
    pushTx({
      account_id: checkingId,
      category_id: catSalary,
      type: 'income',
      amount: 12_500_000 + periodIdx * 250_000,
      date: salIso,
      note: `Monthly salary (${format(salDate, 'MMM yyyy')})`,
      transfer_account_id: null,
    })

    const nextSalary = new Date(salDate.getFullYear(), salDate.getMonth() + 1, salaryDay)
    for (let dayOffset = 1; dayOffset <= 28; dayOffset += 1) {
      const d = addDays(salDate, dayOffset)
      const dIso = isoDate(d)
      if (dIso > todayStr || d >= nextSalary) break

      const primary = expensePresets[(dayOffset + periodIdx) % expensePresets.length]
      const variance = ((dayOffset * 7 + periodIdx * 13) % 5) * 5_000
      pushTx({
        account_id: primary.accountId,
        category_id: primary.categoryId,
        type: 'expense',
        amount: primary.amount + variance,
        date: dIso,
        note: primary.note,
        transfer_account_id: null,
      })

      if (dayOffset % 4 === 0) {
        const extra = expensePresets[(dayOffset + 3) % expensePresets.length]
        pushTx({
          account_id: cashId,
          category_id: extra.categoryId,
          type: 'expense',
          amount: Math.round(extra.amount * 0.65),
          date: dIso,
          note: `${extra.note} (cash)`,
          transfer_account_id: null,
        })
      }
    }

    const transferDate = addDays(salDate, 2)
    if (isoDate(transferDate) <= todayStr) {
      pushTx({
        account_id: checkingId,
        category_id: null,
        type: 'transfer',
        amount: 2_000_000,
        date: isoDate(transferDate),
        note: 'Monthly savings transfer',
        transfer_account_id: savingsId,
      })
    }

    const topupDate = addDays(salDate, 5)
    if (isoDate(topupDate) <= todayStr) {
      pushTx({
        account_id: checkingId,
        category_id: null,
        type: 'transfer',
        amount: 600_000,
        date: isoDate(topupDate),
        note: 'Top up GoPay',
        transfer_account_id: gopayId,
      })
    }

    if (periodIdx >= salaryDates.length - 2) {
      const freelanceDate = addDays(salDate, 8)
      if (isoDate(freelanceDate) <= todayStr) {
        pushTx({
          account_id: checkingId,
          category_id: catFreelance,
          type: 'income',
          amount: 1_850_000,
          date: isoDate(freelanceDate),
          note: 'UI design freelance project',
          transfer_account_id: null,
        })
      }
    }
  })

  if (!transactions.some((tx) => tx.date === todayStr)) {
    pushTx({
      account_id: gopayId,
      category_id: catFood,
      type: 'expense',
      amount: 42_000,
      date: todayStr,
      note: 'Coffee & lunch',
      transfer_account_id: null,
    })
  }

  const currentPeriodStart = isoDate(salaryDates[salaryDates.length - 1])
  const recentPeriodStarts = salaryDates.slice(-3).map((d) => isoDate(d))

  const budgets: Budget[] = []
  let budgetIdx = 0
  for (const periodStart of recentPeriodStarts) {
    const items: Array<{ categoryId: string; amount: number; threshold: number }> = [
      { categoryId: catFood, amount: 2_200_000, threshold: 75 },
      { categoryId: catGroceries, amount: 1_500_000, threshold: 80 },
      { categoryId: catTransport, amount: 1_000_000, threshold: 80 },
      { categoryId: catBills, amount: 900_000, threshold: 85 },
      { categoryId: catEntertainment, amount: 750_000, threshold: 80 },
    ]
    for (const item of items) {
      budgetIdx += 1
      budgets.push({
        id: `demo-budget-${budgetIdx}`,
        user_id: DEMO_USER_ID,
        category_id: item.categoryId,
        period: periodStart,
        amount: item.amount,
        threshold: item.threshold,
        created_at: nowIso,
      })
    }
  }

  const goalEmergency = 'demo-goal-emergency'
  const goalLaptop = 'demo-goal-laptop'
  const goalTrip = 'demo-goal-trip'

  const savingsGoals: SavingsGoal[] = [
    {
      id: goalEmergency,
      user_id: DEMO_USER_ID,
      name: 'Emergency Fund',
      target_amount: 30_000_000,
      target_date: isoDate(addDays(now, 180)),
      account_id: savingsId,
      color: '#14b8a6',
      archived: false,
      created_at: nowIso,
    },
    {
      id: goalLaptop,
      user_id: DEMO_USER_ID,
      name: 'New Laptop',
      target_amount: 15_000_000,
      target_date: isoDate(addDays(now, 240)),
      account_id: checkingId,
      color: '#0ea5e9',
      archived: false,
      created_at: nowIso,
    },
    {
      id: goalTrip,
      user_id: DEMO_USER_ID,
      name: 'Japan Trip',
      target_amount: 20_000_000,
      target_date: isoDate(addDays(now, 330)),
      account_id: savingsId,
      color: '#8b5cf6',
      archived: false,
      created_at: nowIso,
    },
  ]

  const savingsContributions: SavingsContribution[] = []
  let contribIdx = 0
  salaryDates.slice(-3).forEach((salDate, idx) => {
    const contribDate = isoDate(addDays(salDate, 2))
    if (contribDate <= todayStr) {
      contribIdx += 1
      savingsContributions.push({
        id: `demo-contrib-${contribIdx}`,
        user_id: DEMO_USER_ID,
        goal_id: goalEmergency,
        amount: 2_000_000,
        date: contribDate,
        note: 'Monthly emergency fund deposit',
        transaction_id: null,
        created_at: nowIso,
      })
      contribIdx += 1
      savingsContributions.push({
        id: `demo-contrib-${contribIdx}`,
        user_id: DEMO_USER_ID,
        goal_id: idx % 2 === 0 ? goalLaptop : goalTrip,
        amount: 1_250_000,
        date: contribDate,
        note: idx % 2 === 0 ? 'Laptop savings deposit' : 'Japan trip deposit',
        transaction_id: null,
        created_at: nowIso,
      })
    }
  })

  const recurringTransactions: RecurringTransaction[] = [
    {
      id: 'demo-rec-salary',
      user_id: DEMO_USER_ID,
      name: 'Monthly Salary',
      type: 'income',
      amount: 13_500_000,
      account_id: checkingId,
      category_id: catSalary,
      transfer_account_id: null,
      day_of_month: 25,
      note: 'Monthly payroll',
      active: true,
      last_logged_period: currentPeriodStart,
      created_at: nowIso,
    },
    {
      id: 'demo-rec-bills',
      user_id: DEMO_USER_ID,
      name: 'Internet & Electricity',
      type: 'expense',
      amount: 650_000,
      account_id: checkingId,
      category_id: catBills,
      transfer_account_id: null,
      day_of_month: 5,
      note: 'Home fiber & PLN',
      active: true,
      last_logged_period: null,
      created_at: nowIso,
    },
    {
      id: 'demo-rec-gym',
      user_id: DEMO_USER_ID,
      name: 'Gym Membership',
      type: 'expense',
      amount: 350_000,
      account_id: gopayId,
      category_id: catHealth,
      transfer_account_id: null,
      day_of_month: 10,
      note: 'Monthly fitness pass',
      active: true,
      last_logged_period: null,
      created_at: nowIso,
    },
    {
      id: 'demo-rec-save',
      user_id: DEMO_USER_ID,
      name: 'Auto-Save to Mandiri',
      type: 'transfer',
      amount: 2_000_000,
      account_id: checkingId,
      category_id: null,
      transfer_account_id: savingsId,
      day_of_month: 26,
      note: 'Monthly savings transfer',
      active: true,
      last_logged_period: currentPeriodStart,
      created_at: nowIso,
    },
  ]

  const pendingTransactions: PendingTransaction[] = [
    {
      id: 'demo-pending-1',
      user_id: DEMO_USER_ID,
      source: 'gmail',
      external_id: 'demo-gmail-1',
      status: 'pending',
      type: 'expense',
      amount: 42_000,
      date: todayStr,
      merchant: 'Kopi Kenangan',
      note: 'Pembayaran QRIS Kopi Kenangan',
      account_hint: 'BCA',
      raw_sender: 'bca@bca.co.id',
      raw_subject: 'Notifikasi Transaksi QRIS BCA Rp 42.000',
      raw_snippet: 'Transaksi QRIS sebesar Rp 42.000,00 di Kopi Kenangan telah berhasil.',
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'demo-pending-2',
      user_id: DEMO_USER_ID,
      source: 'gmail',
      external_id: 'demo-gmail-2',
      status: 'pending',
      type: 'expense',
      amount: 28_500,
      date: todayStr,
      merchant: 'GoRide',
      note: 'GoPay trip receipt',
      account_hint: 'GoPay',
      raw_sender: 'no-reply@gojek.com',
      raw_subject: 'Your GoRide receipt - Rp28.500',
      raw_snippet: 'Thanks for riding with Gojek! Total paid Rp28.500 via GoPay.',
      created_at: nowIso,
      updated_at: nowIso,
    },
  ]

  return {
    profile: {
      id: DEMO_USER_ID,
      email: DEMO_USER_EMAIL,
      display_name: 'Demo User',
      currency: 'IDR',
      cycle_mode: 'auto',
      payday: 25,
      created_at: nowIso,
    },
    accounts,
    categories,
    transactions,
    budgets,
    savingsGoals,
    savingsContributions,
    recurringTransactions,
    customPeriods: [],
    pendingTransactions,
    ingestToken: 'demo-token-000000000000000000000000',
  }
}

function readState(): DemoState {
  try {
    const raw = localStorage.getItem(DEMO_DATA_KEY)
    if (raw) {
      return JSON.parse(raw) as DemoState
    }
  } catch {
    // ignore storage errors
  }
  const seeded = createSeedState()
  writeState(seeded)
  return seeded
}

function writeState(state: DemoState): void {
  try {
    localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(state))
  } catch {
    // ignore storage errors
  }
}

export function initDemoStore(): DemoState {
  setDemoModeFlag(true)
  const existing = readState()
  return existing
}

export function resetDemoStore(): DemoState {
  setDemoModeFlag(true)
  const fresh = createSeedState()
  writeState(fresh)
  return fresh
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export function demoGetProfile(): Profile {
  return readState().profile
}

export function demoUpdateProfile(payload: UpdateProfileInput): void {
  const state = readState()
  state.profile = {
    ...state.profile,
    display_name: payload.display_name,
    ...(payload.cycle_mode !== undefined ? { cycle_mode: payload.cycle_mode } : {}),
    ...(payload.payday !== undefined ? { payday: payload.payday } : {}),
  }
  writeState(state)
}

// ---------------------------------------------------------------------------
// Accounts & balances
// ---------------------------------------------------------------------------

export function demoGetAccounts(): Account[] {
  return [...readState().accounts]
}

export function demoGetAccountBalances(): AccountBalance[] {
  const state = readState()
  const deltaByAccount = new Map<string, number>()
  for (const tx of state.transactions) {
    const amt = Number(tx.amount)
    if (tx.type === 'income') {
      deltaByAccount.set(tx.account_id, (deltaByAccount.get(tx.account_id) ?? 0) + amt)
    } else if (tx.type === 'expense') {
      deltaByAccount.set(tx.account_id, (deltaByAccount.get(tx.account_id) ?? 0) - amt)
    } else {
      deltaByAccount.set(tx.account_id, (deltaByAccount.get(tx.account_id) ?? 0) - amt)
      if (tx.transfer_account_id) {
        deltaByAccount.set(
          tx.transfer_account_id,
          (deltaByAccount.get(tx.transfer_account_id) ?? 0) + amt,
        )
      }
    }
  }
  return state.accounts.map((account) => ({
    account_id: account.id,
    user_id: account.user_id,
    opening_balance: Number(account.opening_balance),
    balance: Number(account.opening_balance) + (deltaByAccount.get(account.id) ?? 0),
  }))
}

export function demoSaveAccount(payload: AccountInput): string {
  const state = readState()
  const { id, ...fields } = payload
  let savedId: string
  if (id) {
    savedId = id
    state.accounts = state.accounts.map((acc) => (acc.id === id ? { ...acc, ...fields } : acc))
  } else {
    savedId = nextDemoId('demo-acc')
    state.accounts.push({
      id: savedId,
      user_id: DEMO_USER_ID,
      ...fields,
      created_at: new Date().toISOString(),
    })
  }
  writeState(state)
  return savedId
}

export function demoToggleArchiveAccount(id: string, archived: boolean): void {
  const state = readState()
  state.accounts = state.accounts.map((acc) => (acc.id === id ? { ...acc, archived } : acc))
  writeState(state)
}

export function demoDeleteAccount(id: string): void {
  const state = readState()
  state.accounts = state.accounts.filter((acc) => acc.id !== id)
  state.transactions = state.transactions
    .filter((tx) => tx.account_id !== id)
    .map((tx) => (tx.transfer_account_id === id ? { ...tx, transfer_account_id: null } : tx))
  state.savingsGoals = state.savingsGoals.map((goal) =>
    goal.account_id === id ? { ...goal, account_id: null } : goal,
  )
  state.recurringTransactions = state.recurringTransactions
    .filter((rec) => rec.account_id !== id)
    .map((rec) => (rec.transfer_account_id === id ? { ...rec, transfer_account_id: null } : rec))
  writeState(state)
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export function demoGetCategories(): Category[] {
  return [...readState().categories].sort((a, b) => {
    const typeCmp = a.type.localeCompare(b.type)
    return typeCmp !== 0 ? typeCmp : a.name.localeCompare(b.name)
  })
}

export function demoSaveCategory(payload: CategoryInput): string {
  const state = readState()
  const { id, ...fields } = payload
  if (id) {
    state.categories = state.categories.map((cat) => (cat.id === id ? { ...cat, ...fields } : cat))
    writeState(state)
    return id
  }
  const newId = nextDemoId('demo-cat')
  state.categories.push({
    id: newId,
    user_id: DEMO_USER_ID,
    ...fields,
    is_default: false,
    created_at: new Date().toISOString(),
  })
  writeState(state)
  return newId
}

export function demoDeleteCategory(id: string): void {
  const state = readState()
  state.categories = state.categories.filter((cat) => cat.id !== id)
  state.transactions = state.transactions.map((tx) =>
    tx.category_id === id ? { ...tx, category_id: null } : tx,
  )
  state.budgets = state.budgets.filter((budget) => budget.category_id !== id)
  state.recurringTransactions = state.recurringTransactions.map((rec) =>
    rec.category_id === id ? { ...rec, category_id: null } : rec,
  )
  writeState(state)
}

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------

function hydrateTransaction(tx: Transaction, state: DemoState): TransactionWithRelations {
  const account = state.accounts.find((a) => a.id === tx.account_id)
  const category = tx.category_id ? state.categories.find((c) => c.id === tx.category_id) : null
  const transferAccount = tx.transfer_account_id
    ? state.accounts.find((a) => a.id === tx.transfer_account_id)
    : null
  return {
    id: tx.id,
    account_id: tx.account_id,
    category_id: tx.category_id,
    type: tx.type,
    amount: tx.amount,
    date: tx.date,
    note: tx.note,
    transfer_account_id: tx.transfer_account_id,
    account: account ? { id: account.id, name: account.name, color: account.color } : null,
    category: category ? { id: category.id, name: category.name, color: category.color } : null,
    transfer_account: transferAccount
      ? { id: transferAccount.id, name: transferAccount.name, color: transferAccount.color }
      : null,
  }
}

export function demoGetTransactions(filters: TransactionFilters = {}): TransactionWithRelations[] {
  const state = readState()
  let rows = state.transactions
    .filter((tx) => {
      if (filters.from && tx.date < filters.from) return false
      if (filters.to && tx.date > filters.to) return false
      if (filters.accountId && tx.account_id !== filters.accountId) return false
      if (filters.categoryId && tx.category_id !== filters.categoryId) return false
      if (filters.type && tx.type !== filters.type) return false
      return true
    })
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date)
      return dateCmp !== 0 ? dateCmp : b.created_at.localeCompare(a.created_at)
    })
    .map((tx) => hydrateTransaction(tx, state))

  if (filters.search) {
    const query = filters.search.toLowerCase()
    rows = rows.filter((row) =>
      [
        row.note ?? '',
        row.category?.name ?? '',
        row.account?.name ?? '',
        row.transfer_account?.name ?? '',
        String(row.amount),
      ]
        .join(' ')
        .toLowerCase()
        .includes(query),
    )
  }

  if (filters.limit) {
    rows = rows.slice(0, filters.limit)
  }
  return rows
}

export function demoGetSalaryDates(from: string, to: string): string[] {
  const state = readState()
  const catNameById = new Map(state.categories.map((c) => [c.id, c.name]))
  return state.transactions
    .filter((tx) => {
      if (tx.type !== 'income') return false
      if (tx.date < from || tx.date > to) return false
      const catName = tx.category_id ? catNameById.get(tx.category_id) : null
      return looksLikeSalary(catName, tx.note)
    })
    .map((tx) => tx.date)
    .sort()
}

export function demoSaveTransaction(payload: TransactionInput): void {
  const state = readState()
  const { id, admin_fee, admin_fee_category_id, admin_fee_note, ...fields } = payload
  const normalized = {
    ...fields,
    category_id: fields.type === 'transfer' ? null : fields.category_id,
    transfer_account_id: fields.type === 'transfer' ? fields.transfer_account_id : null,
  }
  const nowIso = new Date().toISOString()

  if (id) {
    state.transactions = state.transactions.map((tx) =>
      tx.id === id ? { ...tx, ...normalized, updated_at: nowIso } : tx,
    )
    writeState(state)
    return
  }

  state.transactions.unshift({
    id: nextDemoId('demo-tx'),
    user_id: DEMO_USER_ID,
    ...normalized,
    created_at: nowIso,
    updated_at: nowIso,
  })

  if (normalized.type === 'transfer' && admin_fee && admin_fee > 0) {
    state.transactions.unshift({
      id: nextDemoId('demo-tx'),
      user_id: DEMO_USER_ID,
      type: 'expense',
      amount: admin_fee,
      date: normalized.date,
      account_id: normalized.account_id,
      category_id: admin_fee_category_id ?? null,
      transfer_account_id: null,
      note: admin_fee_note?.trim() || 'Transfer admin fee',
      created_at: nowIso,
      updated_at: nowIso,
    })
  }
  writeState(state)
}

export function demoDeleteTransaction(id: string): void {
  const state = readState()
  state.transactions = state.transactions.filter((tx) => tx.id !== id)
  writeState(state)
}

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------

export function demoGetBudgets(): Budget[] {
  return [...readState().budgets].sort((a, b) => b.period.localeCompare(a.period))
}

export function demoSaveBudget(payload: BudgetInput): void {
  const state = readState()
  const { id, ...fields } = payload
  if (id) {
    state.budgets = state.budgets.map((b) => (b.id === id ? { ...b, ...fields } : b))
  } else {
    state.budgets.push({
      id: nextDemoId('demo-budget'),
      user_id: DEMO_USER_ID,
      ...fields,
      created_at: new Date().toISOString(),
    })
  }
  writeState(state)
}

export function demoCopyBudgets({ targetPeriod, items }: CopyBudgetsInput): void {
  if (items.length === 0) return
  const state = readState()
  const nowIso = new Date().toISOString()
  for (const item of items) {
    state.budgets.push({
      id: nextDemoId('demo-budget'),
      user_id: DEMO_USER_ID,
      period: targetPeriod,
      category_id: item.category_id,
      amount: item.amount,
      threshold: item.threshold,
      created_at: nowIso,
    })
  }
  writeState(state)
}

export function demoDeleteBudget(id: string): void {
  const state = readState()
  state.budgets = state.budgets.filter((b) => b.id !== id)
  writeState(state)
}

// ---------------------------------------------------------------------------
// Savings goals & contributions
// ---------------------------------------------------------------------------

export function demoGetSavingsGoals(): SavingsGoal[] {
  return readState()
    .savingsGoals.filter((goal) => !goal.archived)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export function demoSaveSavingsGoal(payload: SavingsGoalInput): void {
  const state = readState()
  const { id, ...fields } = payload
  if (id) {
    state.savingsGoals = state.savingsGoals.map((g) => (g.id === id ? { ...g, ...fields } : g))
  } else {
    state.savingsGoals.push({
      id: nextDemoId('demo-goal'),
      user_id: DEMO_USER_ID,
      ...fields,
      archived: fields.archived ?? false,
      created_at: new Date().toISOString(),
    })
  }
  writeState(state)
}

export function demoDeleteSavingsGoal(id: string): void {
  const state = readState()
  state.savingsGoals = state.savingsGoals.filter((g) => g.id !== id)
  state.savingsContributions = state.savingsContributions.filter((c) => c.goal_id !== id)
  writeState(state)
}

export function demoGetSavingsContributions(): SavingsContribution[] {
  return [...readState().savingsContributions].sort((a, b) => {
    const dateCmp = b.date.localeCompare(a.date)
    return dateCmp !== 0 ? dateCmp : b.created_at.localeCompare(a.created_at)
  })
}

export function demoSaveSavingsContribution(payload: SavingsContributionInput): void {
  const state = readState()
  const { id, syncTransfer, ...fields } = payload
  const nowIso = new Date().toISOString()
  let transactionId: string | null | undefined

  if (syncTransfer?.enabled) {
    const isDeposit = fields.amount > 0
    const transferFields = {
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

    const existingTx = syncTransfer.existingTransactionId
      ? state.transactions.find((t) => t.id === syncTransfer.existingTransactionId)
      : undefined
    if (existingTx) {
      state.transactions = state.transactions.map((t) =>
        t.id === existingTx.id ? { ...t, ...transferFields, updated_at: nowIso } : t,
      )
      transactionId = existingTx.id
    } else {
      const newTxId = nextDemoId('demo-tx')
      state.transactions.unshift({
        id: newTxId,
        user_id: DEMO_USER_ID,
        ...transferFields,
        created_at: nowIso,
        updated_at: nowIso,
      })
      transactionId = newTxId
    }
  } else if (syncTransfer && !syncTransfer.enabled && syncTransfer.existingTransactionId) {
    state.transactions = state.transactions.filter(
      (t) => t.id !== syncTransfer.existingTransactionId,
    )
    transactionId = null
  }

  const recordFields =
    transactionId !== undefined ? { ...fields, transaction_id: transactionId } : fields

  if (id) {
    state.savingsContributions = state.savingsContributions.map((c) =>
      c.id === id ? { ...c, ...recordFields } : c,
    )
  } else {
    state.savingsContributions.unshift({
      id: nextDemoId('demo-contrib'),
      user_id: DEMO_USER_ID,
      ...recordFields,
      created_at: nowIso,
    })
  }
  writeState(state)
}

export function demoDeleteSavingsContribution({
  id,
  transactionId,
}: DeleteSavingsContributionInput): void {
  const state = readState()
  state.savingsContributions = state.savingsContributions.filter((c) => c.id !== id)
  if (transactionId) {
    state.transactions = state.transactions.filter((t) => t.id !== transactionId)
  }
  writeState(state)
}

// ---------------------------------------------------------------------------
// Recurring transactions
// ---------------------------------------------------------------------------

export function demoGetRecurringTransactions(): RecurringTransactionWithRelations[] {
  const state = readState()
  return [...state.recurringTransactions]
    .sort((a, b) => {
      const dayCmp = a.day_of_month - b.day_of_month
      return dayCmp !== 0 ? dayCmp : a.name.localeCompare(b.name)
    })
    .map((rec) => {
      const account = state.accounts.find((a) => a.id === rec.account_id)
      const category = rec.category_id
        ? state.categories.find((c) => c.id === rec.category_id)
        : null
      const transferAccount = rec.transfer_account_id
        ? state.accounts.find((a) => a.id === rec.transfer_account_id)
        : null
      return {
        id: rec.id,
        name: rec.name,
        type: rec.type,
        amount: rec.amount,
        account_id: rec.account_id,
        category_id: rec.category_id,
        transfer_account_id: rec.transfer_account_id,
        day_of_month: rec.day_of_month,
        note: rec.note,
        active: rec.active,
        last_logged_period: rec.last_logged_period,
        account: account ? { id: account.id, name: account.name } : null,
        category: category ? { id: category.id, name: category.name, color: category.color } : null,
        transfer_account: transferAccount
          ? { id: transferAccount.id, name: transferAccount.name }
          : null,
      }
    })
}

export function demoSaveRecurringTransaction(payload: RecurringTransactionInput): void {
  const state = readState()
  const { id, ...fields } = payload
  const normalized = {
    ...fields,
    category_id: fields.type === 'transfer' ? null : fields.category_id,
    transfer_account_id: fields.type === 'transfer' ? fields.transfer_account_id : null,
  }
  if (id) {
    state.recurringTransactions = state.recurringTransactions.map((rec) =>
      rec.id === id ? { ...rec, ...normalized } : rec,
    )
  } else {
    state.recurringTransactions.push({
      id: nextDemoId('demo-rec'),
      user_id: DEMO_USER_ID,
      ...normalized,
      active: normalized.active ?? true,
      last_logged_period: null,
      created_at: new Date().toISOString(),
    })
  }
  writeState(state)
}

export function demoToggleRecurringActive(id: string, active: boolean): void {
  const state = readState()
  state.recurringTransactions = state.recurringTransactions.map((rec) =>
    rec.id === id ? { ...rec, active } : rec,
  )
  writeState(state)
}

export function demoDeleteRecurringTransaction(id: string): void {
  const state = readState()
  state.recurringTransactions = state.recurringTransactions.filter((rec) => rec.id !== id)
  writeState(state)
}

export function demoLogRecurringTransaction({
  item,
  period,
  periodKey,
}: LogRecurringInput): void {
  const state = readState()
  const dueDate = dueDateInPeriod(period, item.day_of_month)
  const today = todayISO()
  const date = dueDate <= today ? dueDate : today
  const nowIso = new Date().toISOString()

  state.transactions.unshift({
    id: nextDemoId('demo-tx'),
    user_id: DEMO_USER_ID,
    type: item.type,
    amount: Number(item.amount),
    date,
    account_id: item.account_id,
    category_id: item.type === 'transfer' ? null : item.category_id,
    transfer_account_id: item.type === 'transfer' ? item.transfer_account_id : null,
    note: item.note || item.name,
    created_at: nowIso,
    updated_at: nowIso,
  })

  state.recurringTransactions = state.recurringTransactions.map((rec) =>
    rec.id === item.id ? { ...rec, last_logged_period: periodKey } : rec,
  )
  writeState(state)
}

// ---------------------------------------------------------------------------
// Custom periods
// ---------------------------------------------------------------------------

export function demoGetCustomPeriods(): CustomPeriod[] {
  return [...readState().customPeriods].sort((a, b) => b.start_date.localeCompare(a.start_date))
}

function migrateDemoPeriodRefs(state: DemoState, fromKey: string, toKey: string): void {
  if (!fromKey || !toKey || fromKey === toKey) return
  const targetCategoryKeys = new Set(
    state.budgets
      .filter((row) => row.period === toKey)
      .map((row) => row.category_id ?? '__overall__'),
  )
  state.budgets = state.budgets.map((row) => {
    if (row.period === fromKey && !targetCategoryKeys.has(row.category_id ?? '__overall__')) {
      return { ...row, period: toKey }
    }
    return row
  })
  state.recurringTransactions = state.recurringTransactions.map((rec) =>
    rec.last_logged_period === fromKey ? { ...rec, last_logged_period: toKey } : rec,
  )
}

export function demoSaveCustomPeriod(payload: SaveCustomPeriodInput): string {
  const state = readState()
  const trimmedLabel = payload.label?.trim() ? payload.label.trim() : null
  const nowIso = new Date().toISOString()

  if (payload.id) {
    state.customPeriods = state.customPeriods.map((cp) =>
      cp.id === payload.id
        ? {
            ...cp,
            start_date: payload.start_date,
            end_date: payload.end_date,
            label: trimmedLabel,
            updated_at: nowIso,
          }
        : cp,
    )
  } else {
    state.customPeriods.push({
      id: nextDemoId('demo-period'),
      user_id: DEMO_USER_ID,
      source_key: payload.source_key ?? null,
      start_date: payload.start_date,
      end_date: payload.end_date,
      label: trimmedLabel,
      created_at: nowIso,
      updated_at: nowIso,
    })
  }

  if (payload.previousKey && payload.previousKey !== payload.start_date) {
    migrateDemoPeriodRefs(state, payload.previousKey, payload.start_date)
  }
  writeState(state)
  return payload.start_date
}

export function demoDeleteCustomPeriod(payload: DeleteCustomPeriodInput): string {
  const state = readState()
  state.customPeriods = state.customPeriods.filter((cp) => cp.id !== payload.id)
  if (payload.source_key && payload.source_key !== payload.start_date) {
    migrateDemoPeriodRefs(state, payload.start_date, payload.source_key)
  }
  writeState(state)
  return payload.source_key ?? ''
}

// ---------------------------------------------------------------------------
// Pending transactions & ingest token
// ---------------------------------------------------------------------------

export function demoGetPendingTransactions(): PendingTransaction[] {
  const state = readState()
  return (state.pendingTransactions ?? [])
    .filter((item) => item.status === 'pending')
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
}

export function demoUpdatePendingStatus(id: string, status: PendingTransactionStatus): void {
  const state = readState()
  const nowIso = new Date().toISOString()
  state.pendingTransactions = (state.pendingTransactions ?? []).map((item) =>
    item.id === id ? { ...item, status, updated_at: nowIso } : item,
  )
  writeState(state)
}

export interface DemoIngestPendingInput {
  source?: string
  external_id?: string | null
  type?: TransactionType
  amount?: number | null
  date?: string
  merchant?: string | null
  note?: string | null
  account_hint?: string | null
  raw_sender?: string | null
  raw_subject?: string | null
  raw_snippet?: string | null
}

export function demoIngestPendingTransaction(input: DemoIngestPendingInput): PendingTransaction {
  const state = readState()
  const nowIso = new Date().toISOString()
  const item: PendingTransaction = {
    id: nextDemoId('demo-pending'),
    user_id: DEMO_USER_ID,
    source: input.source ?? 'gmail',
    external_id: input.external_id ?? null,
    status: 'pending',
    type: input.type ?? 'expense',
    amount: input.amount ?? null,
    date: input.date ?? todayISO(),
    merchant: input.merchant ?? null,
    note: input.note ?? null,
    account_hint: input.account_hint ?? null,
    raw_sender: input.raw_sender ?? null,
    raw_subject: input.raw_subject ?? null,
    raw_snippet: input.raw_snippet ?? null,
    created_at: nowIso,
    updated_at: nowIso,
  }
  state.pendingTransactions = [item, ...(state.pendingTransactions ?? [])]
  writeState(state)
  return item
}

export function demoGetIngestToken(): string {
  const state = readState()
  if (state.ingestToken) return state.ingestToken
  const token = 'demo-token-000000000000000000000000'
  state.ingestToken = token
  writeState(state)
  return token
}

export function demoRotateIngestToken(): string {
  const state = readState()
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  state.ingestToken = token
  writeState(state)
  return token
}
