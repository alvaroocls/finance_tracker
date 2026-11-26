import { lazy, Suspense, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  Banknote,
  CreditCard,
  Landmark,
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
import { formatIDR } from '../lib/money'
import { ACCOUNT_TYPE_LABELS, type Account, type AccountType } from '../lib/types'

const AccountForm = lazy(() =>
  import('../components/accounts/AccountForm').then((m) => ({ default: m.AccountForm })),
)

const ACCOUNT_ICONS: Record<AccountType, LucideIcon> = {
  cash: Banknote,
  bank: Landmark,
  ewallet: Smartphone,
  credit_card: CreditCard,
}

export function Accounts() {
  const { data: accounts = [], isLoading } = useAccounts()
  const { data: balances = [] } = useAccountBalances()
  const toggleArchive = useToggleArchiveAccount()
  const deleteAccount = useDeleteAccount()

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Account | null>(null)
  const [deleting, setDeleting] = useState<Account | null>(null)

  const balanceMap = new Map(balances.map((row) => [row.account_id, Number(row.balance)]))
  const total = accounts.reduce((sum, account) => sum + (balanceMap.get(account.id) ?? 0), 0)
  const activeAccounts = accounts.filter((account) => !account.archived)
  const archivedAccounts = accounts.filter((account) => account.archived)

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

  const renderAccountCard = (account: Account, muted = false) => {
    const balance = balanceMap.get(account.id) ?? Number(account.opening_balance)
    const Icon = ACCOUNT_ICONS[account.type]
    return (
      <Card
        key={account.id}
        className={
          muted
            ? 'p-5 opacity-75 transition-opacity hover:opacity-100'
            : 'group p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift'
        }
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-slate-900/5 dark:ring-white/10"
              style={{ backgroundColor: `${account.color}1f`, color: account.color }}
            >
              <Icon className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0">
              <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                {account.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ACCOUNT_TYPE_LABELS[account.type]}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={() => handleToggleArchive(account)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
              aria-label={account.archived ? 'Restore account' : 'Archive account'}
              title={account.archived ? 'Restore account' : 'Archive account'}
            >
              {account.archived ? (
                <ArchiveRestore className="h-3.5 w-3.5" />
              ) : (
                <Archive className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => openEdit(account)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
              aria-label="Edit account"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDeleting(account)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
              aria-label="Delete account"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <p className="num mt-4 font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
          {formatIDR(balance)}
        </p>
        <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
          Opening: {formatIDR(account.opening_balance)}
        </p>
      </Card>
    )
  }

  return (
    <div>
      <PageHeader
        title="Accounts"
        description="Track balances across cash, bank, e-wallet and credit cards."
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add account
          </Button>
        }
      />

      <Card className="relative mb-5 overflow-hidden border-transparent bg-gradient-to-br from-blue-600 via-blue-600 to-blue-700 p-5 text-white shadow-lg shadow-blue-600/25 dark:border-transparent dark:from-blue-600 dark:via-blue-700 dark:to-blue-800 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/15 blur-2xl"
        />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-blue-100/90">
              Total net worth
            </p>
            <p className="num mt-2 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              {formatIDR(total)}
            </p>
            <p className="mt-1 text-xs text-blue-100/70">
              Across {activeAccounts.length} active account{activeAccounts.length === 1 ? '' : 's'}
              {archivedAccounts.length > 0 ? ` · ${archivedAccounts.length} archived` : ''}
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20">
            <Wallet className="h-6 w-6" />
          </div>
        </div>
      </Card>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner className="h-6 w-6" />
        </div>
      ) : accounts.length === 0 ? (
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
      ) : (
        <div className="space-y-6">
          {activeAccounts.length === 0 ? (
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
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {activeAccounts.map((account) => renderAccountCard(account))}
            </div>
          )}

          {archivedAccounts.length > 0 && (
            <div>
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                Archived ({archivedAccounts.length})
              </p>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {archivedAccounts.map((account) => renderAccountCard(account, true))}
              </div>
            </div>
          )}
        </div>
      )}

      {formOpen && (
        <Suspense fallback={null}>
          <AccountForm open={formOpen} onClose={() => setFormOpen(false)} account={editing} />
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
