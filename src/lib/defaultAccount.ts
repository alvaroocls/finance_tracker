const DEFAULT_ACCOUNT_KEY = 'fin-default-account-id'

/** Read the preferred default account ID for new transactions from localStorage. */
export function getDefaultAccountId(): string {
  try {
    return localStorage.getItem(DEFAULT_ACCOUNT_KEY) ?? ''
  } catch {
    return ''
  }
}

/** Persist or clear the preferred default account ID for new transactions. */
export function setDefaultAccountId(accountId: string): void {
  try {
    if (accountId) {
      localStorage.setItem(DEFAULT_ACCOUNT_KEY, accountId)
    } else {
      localStorage.removeItem(DEFAULT_ACCOUNT_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

/** Resolve the preferred default account from a list, falling back to the first item. */
export function resolveDefaultAccount<T extends { id: string }>(accounts: T[]): T | undefined {
  const savedId = getDefaultAccountId()
  if (savedId) {
    const saved = accounts.find((account) => account.id === savedId)
    if (saved) return saved
  }
  return accounts[0]
}
