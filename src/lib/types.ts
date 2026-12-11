export type AccountType = 'cash' | 'bank' | 'ewallet' | 'credit_card'
export type CategoryType = 'income' | 'expense'
export type TransactionType = 'income' | 'expense' | 'transfer'
export type CycleMode = 'auto' | 'fixed_day' | 'calendar'
export type PendingTransactionStatus = 'pending' | 'approved' | 'dismissed'

export interface Profile {
  id: string
  email: string | null
  display_name: string | null
  currency: string
  cycle_mode?: CycleMode
  payday?: number | null
  created_at: string
}

export interface CustomPeriod {
  id: string
  user_id: string
  source_key: string | null
  start_date: string
  end_date: string
  label: string | null
  created_at: string
  updated_at: string
}

export interface Account {
  id: string
  user_id: string
  name: string
  type: AccountType
  opening_balance: number
  color: string
  archived: boolean
  created_at: string
}

export interface AccountBalance {
  account_id: string
  user_id: string
  opening_balance: number
  balance: number
}

export interface Category {
  id: string
  user_id: string
  name: string
  type: CategoryType
  icon?: string | null
  color: string
  is_default: boolean
  created_at: string
}

export interface Transaction {
  id: string
  user_id: string
  account_id: string
  category_id: string | null
  type: TransactionType
  amount: number
  date: string
  note: string | null
  transfer_account_id: string | null
  created_at: string
  updated_at: string
}

export interface TransactionWithRelations
  extends Omit<Transaction, 'user_id' | 'created_at' | 'updated_at'> {
  account: Pick<Account, 'id' | 'name' | 'color'> | null
  category: Pick<Category, 'id' | 'name' | 'color'> | null
  transfer_account: Pick<Account, 'id' | 'name' | 'color'> | null
}

export interface Budget {
  id: string
  user_id: string
  category_id: string | null
  period: string
  amount: number
  threshold: number
  rollover?: boolean
  created_at: string
}

export interface SavingsGoal {
  id: string
  user_id: string
  name: string
  target_amount: number
  target_date: string | null
  account_id: string | null
  color: string
  archived: boolean
  created_at: string
}

export interface SavingsContribution {
  id: string
  user_id: string
  goal_id: string
  amount: number
  date: string
  note: string | null
  transaction_id?: string | null
  created_at: string
}

export interface RecurringTransaction {
  id: string
  user_id: string
  name: string
  type: TransactionType
  amount: number
  account_id: string
  category_id: string | null
  transfer_account_id: string | null
  day_of_month: number
  note: string | null
  active: boolean
  last_logged_period: string | null
  created_at: string
}

export interface RecurringTransactionWithRelations
  extends Omit<RecurringTransaction, 'user_id' | 'created_at'> {
  account: Pick<Account, 'id' | 'name'> | null
  category: Pick<Category, 'id' | 'name' | 'color'> | null
  transfer_account: Pick<Account, 'id' | 'name'> | null
}

export interface PendingTransaction {
  id: string
  user_id: string
  source: string
  external_id: string | null
  status: PendingTransactionStatus
  type: TransactionType
  amount: number | null
  date: string
  merchant: string | null
  note: string | null
  account_hint: string | null
  raw_sender: string | null
  raw_subject: string | null
  raw_snippet: string | null
  created_at: string
  updated_at: string
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: 'Cash',
  bank: 'Bank',
  ewallet: 'E-Wallet',
  credit_card: 'Credit Card',
}

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  income: 'Income',
  expense: 'Expense',
  transfer: 'Transfer',
}
