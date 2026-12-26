import {
  ACCOUNT_TYPE_LABELS,
  TRANSACTION_TYPE_LABELS,
  type Account,
  type AccountType,
  type Budget,
  type Category,
  type RecurringTransactionWithRelations,
  type TransactionType,
  type TransactionWithRelations,
} from './types'

export type CategoryFilterMode = 'exclude' | 'include'

export interface DashboardFilters {
  search: string
  accountTypes: AccountType[]
  accountIds: string[]
  transactionTypes: TransactionType[]
  categoryMode: CategoryFilterMode
  categoryIds: string[]
}

export const EMPTY_DASHBOARD_FILTERS: DashboardFilters = {
  search: '',
  accountTypes: [],
  accountIds: [],
  transactionTypes: [],
  categoryMode: 'exclude',
  categoryIds: [],
}

export const BILLS_CATEGORY_PATTERN = /bill|utilit/i

export function getDefaultBillCategoryIds(categories: Category[]): string[] {
  return categories
    .filter((category) => category.type === 'expense' && BILLS_CATEGORY_PATTERN.test(category.name))
    .map((category) => category.id)
}

export function getMatchingAccountIds(
  accounts: Account[],
  filters: DashboardFilters,
): Set<string> | null {
  if (filters.accountTypes.length === 0 && filters.accountIds.length === 0) {
    return null
  }
  const typeSet = new Set(filters.accountTypes)
  const idSet = new Set(filters.accountIds)
  const matched = new Set<string>()
  for (const account of accounts) {
    const matchesType = typeSet.size === 0 || typeSet.has(account.type)
    const matchesId = idSet.size === 0 || idSet.has(account.id)
    if (matchesType && matchesId) {
      matched.add(account.id)
    }
  }
  return matched
}

export function hasActiveDashboardFilters(filters: DashboardFilters): boolean {
  return (
    filters.search.trim().length > 0 ||
    filters.accountTypes.length > 0 ||
    filters.accountIds.length > 0 ||
    filters.transactionTypes.length > 0 ||
    filters.categoryIds.length > 0
  )
}

export function countActiveDashboardFilters(filters: DashboardFilters): number {
  return (
    (filters.search.trim().length > 0 ? 1 : 0) +
    filters.transactionTypes.length +
    filters.accountTypes.length +
    filters.accountIds.length +
    filters.categoryIds.length
  )
}

export function matchesDashboardTransaction(
  tx: TransactionWithRelations,
  filters: DashboardFilters,
  normalizedQuery: string,
  matchingAccountIds: Set<string> | null,
  categoryIdSet: Set<string>,
): boolean {
  if (matchingAccountIds !== null) {
    const matchesFrom = matchingAccountIds.has(tx.account_id)
    const matchesTo = tx.transfer_account_id !== null && matchingAccountIds.has(tx.transfer_account_id)
    if (!matchesFrom && !matchesTo) return false
  }

  if (filters.transactionTypes.length > 0 && !filters.transactionTypes.includes(tx.type)) {
    return false
  }

  if (categoryIdSet.size > 0) {
    const inSet = tx.category_id !== null && categoryIdSet.has(tx.category_id)
    if (filters.categoryMode === 'include' && !inSet) return false
    if (filters.categoryMode === 'exclude' && inSet) return false
  }

  if (normalizedQuery) {
    const haystack = [
      tx.note ?? '',
      tx.category?.name ?? '',
      tx.account?.name ?? '',
      tx.transfer_account?.name ?? '',
      String(tx.amount),
    ]
      .join(' ')
      .toLowerCase()
    if (!haystack.includes(normalizedQuery)) return false
  }

  return true
}

export function matchesDashboardBudget(
  budget: Budget,
  categoryName: string,
  filters: DashboardFilters,
  normalizedQuery: string,
  categoryIdSet: Set<string>,
): boolean {
  if (categoryIdSet.size > 0) {
    const inSet = budget.category_id !== null && categoryIdSet.has(budget.category_id)
    if (filters.categoryMode === 'include' && !inSet) return false
    if (filters.categoryMode === 'exclude' && inSet) return false
  }

  if (normalizedQuery && !categoryName.toLowerCase().includes(normalizedQuery)) {
    return false
  }

  return true
}

export function matchesDashboardRecurring(
  item: RecurringTransactionWithRelations,
  filters: DashboardFilters,
  normalizedQuery: string,
  matchingAccountIds: Set<string> | null,
  categoryIdSet: Set<string>,
): boolean {
  if (matchingAccountIds !== null) {
    const matchesFrom = matchingAccountIds.has(item.account_id)
    const matchesTo =
      item.transfer_account_id !== null && matchingAccountIds.has(item.transfer_account_id)
    if (!matchesFrom && !matchesTo) return false
  }

  if (filters.transactionTypes.length > 0 && !filters.transactionTypes.includes(item.type)) {
    return false
  }

  if (categoryIdSet.size > 0) {
    const inSet = item.category_id !== null && categoryIdSet.has(item.category_id)
    if (filters.categoryMode === 'include' && !inSet) return false
    if (filters.categoryMode === 'exclude' && inSet) return false
  }

  if (normalizedQuery) {
    const haystack = [
      item.name,
      item.note ?? '',
      item.category?.name ?? '',
      item.account?.name ?? '',
      item.transfer_account?.name ?? '',
      String(item.amount),
    ]
      .join(' ')
      .toLowerCase()
    if (!haystack.includes(normalizedQuery)) return false
  }

  return true
}

export function getDashboardFilterSummary(
  filters: DashboardFilters,
  accounts: Account[],
  categories: Category[],
): string | null {
  const parts: string[] = []

  if (filters.transactionTypes.length > 0) {
    parts.push(
      filters.transactionTypes.length === 1
        ? TRANSACTION_TYPE_LABELS[filters.transactionTypes[0]]
        : `${filters.transactionTypes.length} types`,
    )
  }

  if (filters.accountIds.length > 0) {
    if (filters.accountIds.length === 1) {
      const account = accounts.find((item) => item.id === filters.accountIds[0])
      parts.push(account ? account.name : '1 account')
    } else {
      parts.push(`${filters.accountIds.length} accounts`)
    }
  } else if (filters.accountTypes.length > 0) {
    parts.push(
      filters.accountTypes.length === 1
        ? ACCOUNT_TYPE_LABELS[filters.accountTypes[0]]
        : `${filters.accountTypes.length} account types`,
    )
  }

  if (filters.categoryIds.length > 0) {
    const prefix = filters.categoryMode === 'exclude' ? 'Excl.' : 'Incl.'
    if (filters.categoryIds.length === 1) {
      const category = categories.find((item) => item.id === filters.categoryIds[0])
      parts.push(`${prefix} ${category ? category.name : '1 category'}`)
    } else {
      parts.push(`${prefix} ${filters.categoryIds.length} categories`)
    }
  }

  const query = filters.search.trim()
  if (query) {
    parts.push(`"${query}"`)
  }

  if (parts.length === 0) return null
  if (parts.length <= 2) return parts.join(' · ')
  return `${countActiveDashboardFilters(filters)} filters active`
}
