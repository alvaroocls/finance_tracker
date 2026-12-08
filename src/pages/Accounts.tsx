import { lazy, Suspense, useEffect, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  Banknote,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  Landmark,
  Layers,
  LayoutGrid,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { Spinner } from '../components/ui/Spinner'
import {
  useAccounts,
  useAccountBalances,
  useDeleteAccount,
  useToggleArchiveAccount,
} from '../hooks/useAccounts'
import { cn } from '../lib/cn'
import { formatIDR } from '../lib/money'
import { ACCOUNT_TYPE_LABELS, type Account, type AccountType } from '../lib/types'

const AccountForm = lazy(() =>
  import('../components/accounts/AccountForm').then((m) => ({ default: m.AccountForm })),
)
const TransactionForm = lazy(() =>
  import('../components/transactions/TransactionForm').then((m) => ({ default: m.TransactionForm })),
)

const BALANCE_VISIBILITY_KEY = 'fin-dashboard-show-balances'
const HIDDEN_AMOUNT = '••••••'

const ACCOUNT_ICONS: Record<AccountType, LucideIcon> = {
  cash: Banknote,
  bank: Landmark,
  ewallet: Smartphone,
  credit_card: CreditCard,
}

function EmvChip() {
  return (
    <div
      aria-hidden="true"
      className="h-7 w-9 rounded-md border border-white/30 bg-gradient-to-br from-amber-100/90 via-slate-200/85 to-slate-400/80 shadow-inner"
    >
      <div className="grid h-full w-full grid-cols-3 gap-px p-1 opacity-45">
        <div className="rounded-[1px] border border-slate-700/60" />
        <div className="rounded-[1px] border border-slate-700/60" />
        <div className="rounded-[1px] border border-slate-700/60" />
      </div>
    </div>
  )
}

export function Accounts() {
  const { data: accounts = [], isLoading } = useAccounts()
  const { data: balances = [] } = useAccountBalances()
  const toggleArchive = useToggleArchiveAccount()
  const deleteAccount = useDeleteAccount()

  const [showBalances, setShowBalances] = useState(
    () => localStorage.getItem(BALANCE_VISIBILITY_KEY) !== 'false',
  )
  const [viewMode, setViewMode] = useState<'stack' | 'grid'>('stack')
  const [activeCardId, setActiveCardId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [editing, setEditing] = useState<Account | null>(null)
  const [deleting, setDeleting] = useState<Account | null>(null)

  useEffect(() => {
    localStorage.setItem(BALANCE_VISIBILITY_KEY, String(showBalances))
  }, [showBalances])

  const money = (value: number) => (showBalances ? formatIDR(value) : HIDDEN_AMOUNT)

  const balanceMap = new Map(balances.map((row) => [row.account_id, Number(row.balance)]))
  const activeAccounts = accounts.filter((account) => !account.archived)
  const archivedAccounts = accounts.filter((account) => account.archived)

  const total = accounts.reduce((sum, account) => sum + (balanceMap.get(account.id) ?? 0), 0)
  const totalOpening = accounts.reduce((sum, account) => sum + Number(account.opening_balance), 0)
  const netChange = total - totalOpening

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (account: Account) => {
    setEditing(account)
    setFormOpen(true)
  }

  const handleToggleArchive = (account: Account) => {
    const nextArchived = !account.archived
    toggleArchive.mutate(
      { id: account.id, archived: nextArchived },
      {
        onSuccess: () =>
          toast.success(nextArchived ? `"${account.name}" archived` : `"${account.name}" restored`),
        onError: (error) => toast.error(error.message),
      },
    )
  }

  const confirmDelete = () => {
    if (!deleting) return
    deleteAccount.mutate(deleting.id, {
      onSuccess: () => {
        toast.success('Account deleted')
        setDeleting(null)
      },
      onError: (error) => toast.error(error.message),
    })
  }

  const renderWalletCard = (
    account: Account,
    options: { index?: number; totalCount?: number; inStack?: boolean } = {},
  ) => {
    const { index = 0, totalCount = 1, inStack = false } = options
    const balance = balanceMap.get(account.id) ?? Number(account.opening_balance)
    const Icon = ACCOUNT_ICONS[account.type]
    const baseColor = account.color || '#2563eb'
    const isSelected = activeCardId === account.id
    const isLast = index === totalCount - 1
    const showEmv = account.type === 'bank' || account.type === 'credit_card'

    return (
      <div
        key={account.id}
        onClick={
          inStack
            ? () => setActiveCardId((prev) => (prev === account.id ? null : account.id))
            : undefined
        }
        style={{
          background: `linear-gradient(135deg, ${baseColor} 0%, color-mix(in srgb, ${baseColor} 62%, #090d16) 100%)`,
          zIndex: inStack ? index + 1 : undefined,
        }}
        className={cn(
          'relative flex min-h-[196px] flex-col justify-between overflow-hidden rounded-[24px] p-5 text-white shadow-[0_-6px_22px_rgba(15,23,42,0.18),0_14px_30px_-12px_rgba(15,23,42,0.28)] ring-1 ring-inset ring-white/20 transition-all duration-300',
          inStack && 'cursor-pointer',
          inStack && index > 0 && '-mt-24',
          inStack && isSelected && !isLast && 'mb-28 -translate-y-1',
        )}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 360 200"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
          preserveAspectRatio="none"
        >
          <path
            d="M-30 155 C 70 40, 210 210, 390 45"
            fill="none"
            stroke="white"
            strokeWidth="44"
            strokeLinecap="round"
          />
          <circle cx="315" cy="165" r="78" fill="white" fillOpacity="0.14" />
        </svg>

        <div className="relative flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-xs ring-1 ring-white/20">
              <Icon className="h-[18px] w-[18px] text-white" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold leading-tight tracking-tight text-white">
                {account.name}
              </p>
              <p className="text-[11px] font-medium text-white/75">
                {ACCOUNT_TYPE_LABELS[account.type]}
              </p>
            </div>
          </div>

          <span className="num shrink-0 rounded-full bg-black/45 px-3 py-1 text-sm font-bold text-white backdrop-blur-md ring-1 ring-white/15">
            {money(balance)}
          </span>
        </div>

        <div className="relative my-3 flex items-center justify-between">
          {showEmv ? <EmvChip /> : <span />}
        </div>

        <div className="relative flex items-end justify-between gap-2">
          <p className="text-xs font-medium text-white/80">
            Opening: <span className="num font-semibold text-white">{money(Number(account.opening_balance))}</span>
          </p>

          <div
            className="flex shrink-0 items-center gap-1"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => openEdit(account)}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/18 text-white backdrop-blur-xs transition-colors hover:bg-white/30"
              aria-label="Edit account"
              title="Edit"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleToggleArchive(account)}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/18 text-white backdrop-blur-xs transition-colors hover:bg-white/30"
              aria-label={account.archived ? 'Restore account' : 'Archive account'}
              title={account.archived ? 'Restore' : 'Archive'}
            >
              {account.archived ? (
                <ArchiveRestore className="h-3.5 w-3.5" />
              ) : (
                <Archive className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setDeleting(account)}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-xs transition-colors hover:bg-rose-600/80"
              aria-label="Delete account"
              title="Delete"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Accounts"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="glass-pill flex items-center gap-0.5 rounded-full p-1">
              <button
                type="button"
                onClick={() => setShowBalances((current) => !current)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-900/5 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                aria-label={showBalances ? 'Hide balances' : 'Show balances'}
                title={showBalances ? 'Hide balances' : 'Show balances'}
              >
                {showBalances ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setViewMode((mode) => (mode === 'stack' ? 'grid' : 'stack'))}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-900/5 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                aria-label={viewMode === 'stack' ? 'Switch to grid view' : 'Switch to wallet stack view'}
                title={viewMode === 'stack' ? 'Grid view' : 'Stack view'}
              >
                {viewMode === 'stack' ? (
                  <LayoutGrid className="h-4 w-4" />
                ) : (
                  <Layers className="h-4 w-4" />
                )}
              </button>
            </div>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add
            </Button>
          </div>
        }
      />

      <div className="mx-auto max-w-2xl space-y-3.5">
        <Card className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                Remaining
              </p>
              <p className="num mt-1 font-display text-[30px] font-extrabold leading-tight tracking-tight text-slate-950 dark:text-white sm:text-[34px]">
                {money(total)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowBalances((current) => !current)}
              className="mt-1 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800 dark:bg-white/10 dark:text-slate-400 dark:hover:bg-white/15 dark:hover:text-white"
              aria-label={showBalances ? 'Hide balances' : 'Show balances'}
            >
              {showBalances ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <div className="mt-4 space-y-2 border-t border-slate-100 pt-3.5 text-[13px] dark:border-white/[0.08]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Opening balance</span>
              <span className="num font-semibold text-slate-950 dark:text-slate-100">
                {money(totalOpening)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Net change</span>
              <span
                className={cn(
                  'num font-semibold',
                  netChange >= 0
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-rose-500 dark:text-rose-400',
                )}
              >
                {showBalances ? `${netChange >= 0 ? '+' : ''}${formatIDR(netChange)}` : HIDDEN_AMOUNT}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Active accounts</span>
              <span className="num font-semibold text-slate-950 dark:text-slate-100">
                {activeAccounts.length}
                {archivedAccounts.length > 0 ? ` (${archivedAccounts.length} archived)` : ''}
              </span>
            </div>
          </div>
        </Card>

        <button
          type="button"
          onClick={() => setTransferOpen(true)}
          className="flex w-full cursor-pointer items-center justify-between rounded-[20px] border border-slate-900/[0.04] bg-white px-5 py-3.5 text-left shadow-soft transition-colors hover:bg-slate-50/90 dark:border-white/[0.07] dark:bg-[#141720] dark:hover:bg-white/[0.04]"
        >
          <span className="flex items-center gap-3 text-[15px] font-semibold text-slate-950 dark:text-slate-100">
            <ArrowLeftRight className="h-[18px] w-[18px] text-slate-700 dark:text-slate-300" />
            Transfer
          </span>
          <ChevronRight className="h-4 w-4 text-slate-400" />
        </button>
      </div>

      <div className="mt-5">
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Spinner className="h-6 w-6" />
          </div>
        ) : accounts.length === 0 ? (
          <div className="mx-auto max-w-2xl">
            <EmptyState
              icon={<Wallet className="h-6 w-6" />}
              title="No accounts yet"
              description="Add your first account to start tracking balances."
              action={
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" /> Add account
                </Button>
              }
            />
          </div>
        ) : (
          <div className="space-y-8">
            {activeAccounts.length === 0 ? (
              <div className="mx-auto max-w-2xl">
                <EmptyState
                  icon={<Wallet className="h-6 w-6" />}
                  title="All accounts are archived"
                  description="Restore an archived account below or add a new one."
                  action={
                    <Button onClick={openCreate}>
                      <Plus className="h-4 w-4" /> Add account
                    </Button>
                  }
                />
              </div>
            ) : viewMode === 'stack' ? (
              <div className="mx-auto max-w-lg pt-1">
                {activeAccounts.map((account, index) =>
                  renderWalletCard(account, {
                    index,
                    totalCount: activeAccounts.length,
                    inStack: true,
                  }),
                )}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {activeAccounts.map((account) => renderWalletCard(account))}
              </div>
            )}

            {archivedAccounts.length > 0 && (
              <div className="mx-auto max-w-2xl">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Archived ({archivedAccounts.length})
                </p>
                <div className="divide-y divide-slate-100 rounded-[22px] border border-slate-900/[0.04] bg-white px-4 shadow-soft dark:divide-white/[0.08] dark:border-white/[0.07] dark:bg-[#141720]">
                  {archivedAccounts.map((account) => {
                    const balance = balanceMap.get(account.id) ?? Number(account.opening_balance)
                    const Icon = ACCOUNT_ICONS[account.type]
                    return (
                      <div key={account.id} className="flex items-center justify-between gap-3 py-3.5">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl opacity-75"
                            style={{ backgroundColor: `${account.color}1c`, color: account.color }}
                          >
                            <Icon className="h-[18px] w-[18px]" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">
                              {account.name}
                            </p>
                            <p className="text-xs text-slate-400">
                              {ACCOUNT_TYPE_LABELS[account.type]} · {money(balance)}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleToggleArchive(account)}
                            className="cursor-pointer rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                            aria-label="Restore account"
                            title="Restore"
                          >
                            <ArchiveRestore className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(account)}
                            className="cursor-pointer rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                            aria-label="Edit account"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(account)}
                            className="cursor-pointer rounded-full p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                            aria-label="Delete account"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {formOpen && (
        <Suspense fallback={null}>
          <AccountForm open={formOpen} onClose={() => setFormOpen(false)} account={editing} />
        </Suspense>
      )}

      {transferOpen && (
        <Suspense fallback={null}>
          <TransactionForm
            open={transferOpen}
            onClose={() => setTransferOpen(false)}
            defaultType="transfer"
          />
        </Suspense>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={deleteAccount.isPending}
        title={deleting ? `Delete "${deleting.name}"?` : 'Delete account?'}
        description="All transactions belonging to this account will also be permanently deleted. Consider archiving instead to keep your history."
      />
    </div>
  )
}
