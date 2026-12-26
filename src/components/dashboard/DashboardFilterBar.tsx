import { useMemo } from 'react'
import { RotateCcw, Search, X } from 'lucide-react'
import { Card } from '../ui/Card'
import { Input } from '../ui/Input'
import { cn } from '../../lib/cn'
import {
  hasActiveDashboardFilters,
  type CategoryFilterMode,
  type DashboardFilters,
} from '../../lib/dashboardFilters'
import {
  ACCOUNT_TYPE_LABELS,
  TRANSACTION_TYPE_LABELS,
  type Account,
  type AccountType,
  type Category,
  type TransactionType,
} from '../../lib/types'

const ACCOUNT_TYPE_ORDER: AccountType[] = ['cash', 'bank', 'ewallet', 'credit_card']
const TRANSACTION_TYPE_ORDER: TransactionType[] = ['expense', 'income', 'transfer']

interface DashboardFilterBarProps {
  open: boolean
  filters: DashboardFilters
  onChange: (next: DashboardFilters) => void
  onReset: () => void
  accounts: Account[]
  categories: Category[]
  defaultBillIds: string[]
  isDark: boolean
}

function toggleValue<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

export function DashboardFilterBar({
  open,
  filters,
  onChange,
  onReset,
  accounts,
  categories,
  defaultBillIds,
  isDark,
}: DashboardFilterBarProps) {
  const hasActiveFilters = useMemo(() => hasActiveDashboardFilters(filters), [filters])

  const availableAccountTypes = useMemo(() => {
    const present = new Set(accounts.map((account) => account.type))
    return ACCOUNT_TYPE_ORDER.filter((type) => present.has(type))
  }, [accounts])

  const visibleAccounts = useMemo(() => {
    const typeSet = new Set(filters.accountTypes)
    return accounts
      .filter((account) => typeSet.size === 0 || typeSet.has(account.type))
      .sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name))
  }, [accounts, filters.accountTypes])

  const visibleCategories = useMemo(() => {
    const onlyIncome =
      filters.transactionTypes.length === 1 && filters.transactionTypes[0] === 'income'
    const onlyExpense =
      filters.transactionTypes.length === 1 && filters.transactionTypes[0] === 'expense'
    return categories
      .filter((category) => {
        if (onlyIncome) return category.type === 'income'
        if (onlyExpense) return category.type === 'expense'
        return true
      })
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'expense' ? -1 : 1
        return a.name.localeCompare(b.name)
      })
  }, [categories, filters.transactionTypes])

  const categoryIdSet = useMemo(() => new Set(filters.categoryIds), [filters.categoryIds])

  const isExclBillsActive = useMemo(
    () =>
      defaultBillIds.length > 0 &&
      filters.categoryMode === 'exclude' &&
      defaultBillIds.every((id) => categoryIdSet.has(id)),
    [defaultBillIds, filters.categoryMode, categoryIdSet],
  )

  const handleToggleAccountType = (type: AccountType) => {
    const nextTypes = toggleValue(filters.accountTypes, type)
    const nextAccountIds =
      nextTypes.length === 0
        ? filters.accountIds
        : filters.accountIds.filter((id) => {
            const account = accounts.find((item) => item.id === id)
            return account ? nextTypes.includes(account.type) : false
          })
    onChange({ ...filters, accountTypes: nextTypes, accountIds: nextAccountIds })
  }

  const handleToggleAccount = (id: string) => {
    onChange({ ...filters, accountIds: toggleValue(filters.accountIds, id) })
  }

  const handleToggleTransactionType = (type: TransactionType) => {
    onChange({ ...filters, transactionTypes: toggleValue(filters.transactionTypes, type) })
  }

  const handleSetCategoryMode = (mode: CategoryFilterMode) => {
    if (filters.categoryMode === mode) return
    onChange({ ...filters, categoryMode: mode })
  }

  const handleToggleCategory = (id: string) => {
    onChange({ ...filters, categoryIds: toggleValue(filters.categoryIds, id) })
  }

  const handleToggleExclBills = () => {
    if (isExclBillsActive) {
      const billSet = new Set(defaultBillIds)
      onChange({
        ...filters,
        categoryIds: filters.categoryIds.filter((id) => !billSet.has(id)),
      })
      return
    }
    const nextIds =
      filters.categoryMode === 'exclude'
        ? Array.from(new Set([...filters.categoryIds, ...defaultBillIds]))
        : [...defaultBillIds]
    onChange({
      ...filters,
      categoryMode: 'exclude',
      categoryIds: nextIds,
    })
  }

  const accountMap = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts],
  )
  const categoryMap = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  )

  if (!open) {
    if (!hasActiveFilters) return null

    return (
      <div className="mb-4 flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {filters.search.trim() && (
          <button
            type="button"
            onClick={() => onChange({ ...filters, search: '' })}
            aria-label={`Remove search filter ${filters.search.trim()}`}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/10"
          >
            <span>&ldquo;{filters.search.trim()}&rdquo;</span>
            <X className="h-3 w-3 text-slate-400" />
          </button>
        )}

        {filters.transactionTypes.map((type) => (
          <button
            key={`tx-${type}`}
            type="button"
            onClick={() => handleToggleTransactionType(type)}
            aria-label={`Remove ${TRANSACTION_TYPE_LABELS[type]} filter`}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/10"
          >
            <span>{TRANSACTION_TYPE_LABELS[type]}</span>
            <X className="h-3 w-3 text-slate-400" />
          </button>
        ))}

        {filters.accountTypes.map((type) => (
          <button
            key={`at-${type}`}
            type="button"
            onClick={() => handleToggleAccountType(type)}
            aria-label={`Remove ${ACCOUNT_TYPE_LABELS[type]} filter`}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/10"
          >
            <span>{ACCOUNT_TYPE_LABELS[type]}</span>
            <X className="h-3 w-3 text-slate-400" />
          </button>
        ))}

        {filters.accountIds.map((id) => {
          const account = accountMap.get(id)
          if (!account) return null
          return (
            <button
              key={`acc-${id}`}
              type="button"
              onClick={() => handleToggleAccount(id)}
              aria-label={`Remove account filter ${account.name}`}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/10"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: account.color }}
              />
              <span>{account.name}</span>
              <X className="h-3 w-3 text-slate-400" />
            </button>
          )
        })}

        {filters.categoryIds.length > 0 &&
          (filters.categoryIds.length <= 3 ? (
            filters.categoryIds.map((id) => {
              const category = categoryMap.get(id)
              if (!category) return null
              const prefix = filters.categoryMode === 'exclude' ? 'Excl.' : 'Incl.'
              return (
                <button
                  key={`cat-${id}`}
                  type="button"
                  onClick={() => handleToggleCategory(id)}
                  aria-label={`Remove category filter ${category.name}`}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: category.color }}
                  />
                  <span>
                    {prefix} {category.name}
                  </span>
                  <X className="h-3 w-3 text-slate-400" />
                </button>
              )
            })
          ) : (
            <button
              type="button"
              onClick={() => onChange({ ...filters, categoryIds: [] })}
              aria-label="Clear category filters"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/10"
            >
              <span>
                {filters.categoryMode === 'exclude' ? 'Excl.' : 'Incl.'}{' '}
                {filters.categoryIds.length} categories
              </span>
              <X className="h-3 w-3 text-slate-400" />
            </button>
          ))}

        <button
          type="button"
          onClick={onReset}
          className="shrink-0 cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
        >
          Clear all
        </button>
      </div>
    )
  }

  return (
    <Card className="mb-4 space-y-3 p-3.5 sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative w-full sm:min-w-[200px] sm:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={filters.search}
            onChange={(event) => onChange({ ...filters, search: event.target.value })}
            placeholder="Search note, category, account…"
            aria-label="Search dashboard"
            className="h-9 pl-9 pr-8"
          />
          {filters.search && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, search: '' })}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-0.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 sm:shrink-0 sm:justify-end">
          {defaultBillIds.length > 0 && (
            <button
              type="button"
              aria-pressed={isExclBillsActive}
              onClick={handleToggleExclBills}
              className={cn(
                'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors',
                isExclBillsActive
                  ? 'border-slate-900 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                  : 'border-slate-200/80 bg-slate-100/80 text-slate-700 hover:bg-slate-200/70 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/10',
              )}
            >
              Excl. bills
            </button>
          )}
          <button
            type="button"
            disabled={!hasActiveFilters}
            onClick={onReset}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset all
          </button>
        </div>
      </div>

      <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-white/[0.08] sm:space-y-2.5">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 sm:w-24 sm:shrink-0 sm:pt-0">
            Type
          </span>
          <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
            {TRANSACTION_TYPE_ORDER.map((type) => {
              const active = filters.transactionTypes.includes(type)
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleToggleTransactionType(type)}
                  className={cn(
                    'cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors',
                    active
                      ? 'border-slate-900 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                      : 'border-slate-200/80 bg-slate-100/70 text-slate-600 hover:bg-slate-200/70 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/10',
                  )}
                >
                  {TRANSACTION_TYPE_LABELS[type]}
                </button>
              )
            })}
          </div>
        </div>

        {accounts.length > 0 && (
          <>
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 sm:w-24 sm:shrink-0 sm:pt-0">
                Account type
              </span>
              <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                {availableAccountTypes.map((type) => {
                  const active = filters.accountTypes.includes(type)
                  return (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleToggleAccountType(type)}
                      className={cn(
                        'cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors',
                        active
                          ? 'border-slate-900 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                          : 'border-slate-200/80 bg-slate-100/70 text-slate-600 hover:bg-slate-200/70 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/10',
                      )}
                    >
                      {ACCOUNT_TYPE_LABELS[type]}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 sm:w-24 sm:shrink-0 sm:pt-1">
                Accounts
              </span>
              <div className="flex max-h-28 min-w-0 flex-1 flex-wrap gap-1.5 overflow-y-auto sm:max-h-none sm:overflow-visible">
                {visibleAccounts.map((account) => {
                  const active = filters.accountIds.includes(account.id)
                  return (
                    <button
                      key={account.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleToggleAccount(account.id)}
                      className={cn(
                        'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                        active
                          ? 'border-slate-900 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                          : 'border-slate-200/80 bg-slate-100/70 text-slate-700 hover:bg-slate-200/70 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/10',
                      )}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: account.color }}
                      />
                      <span>
                        {account.name}
                        {account.archived ? ' (Archived)' : ''}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </>
        )}

        {categories.length > 0 && (
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 sm:w-24 sm:shrink-0 sm:pt-1">
              Categories
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-0.5 rounded-full bg-slate-100/90 p-0.5 dark:bg-white/10">
                  {(['exclude', 'include'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={filters.categoryMode === mode}
                      onClick={() => handleSetCategoryMode(mode)}
                      className={cn(
                        'cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors',
                        filters.categoryMode === mode
                          ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
                      )}
                    >
                      {mode === 'exclude' ? 'Exclude' : 'Include'}
                    </button>
                  ))}
                </div>
                {filters.categoryIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onChange({ ...filters, categoryIds: [] })}
                    className="cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-200"
                  >
                    Clear ({filters.categoryIds.length})
                  </button>
                )}
              </div>

              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto sm:max-h-none sm:overflow-visible">
                {visibleCategories.map((category) => {
                  const selected = categoryIdSet.has(category.id)
                  const isExcludeMode = filters.categoryMode === 'exclude'
                  const tintedStyle = {
                    backgroundColor: `${category.color}20`,
                    borderColor: isExcludeMode ? 'transparent' : `${category.color}66`,
                    color: isDark
                      ? category.color
                      : `color-mix(in srgb, ${category.color} 78%, #0f172a)`,
                  }

                  return (
                    <button
                      key={category.id}
                      type="button"
                      aria-pressed={isExcludeMode ? !selected : selected}
                      onClick={() => handleToggleCategory(category.id)}
                      style={
                        isExcludeMode
                          ? selected
                            ? undefined
                            : tintedStyle
                          : selected
                            ? tintedStyle
                            : undefined
                      }
                      className={cn(
                        'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                        isExcludeMode &&
                          selected &&
                          'border-slate-200/80 bg-transparent text-slate-400 line-through opacity-60 hover:opacity-90 dark:border-white/10 dark:text-slate-500',
                        !isExcludeMode &&
                          !selected &&
                          'border-slate-200/80 bg-slate-100/70 text-slate-600 hover:bg-slate-200/70 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/10',
                      )}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: category.color }}
                      />
                      {category.name}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </Card>
  )
}
