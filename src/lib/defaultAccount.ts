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
