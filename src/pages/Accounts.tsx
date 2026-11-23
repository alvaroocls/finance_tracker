import { lazy, Suspense, useState } from 'react'
import {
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
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { Spinner } from '../components/ui/Spinner'
import { useAccounts, useAccountBalances, useDeleteAccount } from '../hooks/useAccounts'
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
  const deleteAccount = useDeleteAccount()

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Account | null>(null)

  const balanceMap = new Map(balances.map((row) => [row.account_id, Number(row.balance)]))
  const total = accounts.reduce((sum, account) => sum + (balanceMap.get(account.id) ?? 0), 0)

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (account: Account) => {
    setEditing(account)
    setFormOpen(true)
  }

  const handleDelete = (account: Account) => {
    if (!window.confirm(`Delete "${account.name}"? Its transactions will also be removed.`)) return
    deleteAccount.mutate(account.id, {
      onSuccess: () => toast.success('Account deleted'),
      onError: (error) => toast.error(error.message),
    })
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

      <Card className="relative mb-5 overflow-hidden border-transparent bg-gradient-to-br from-blue-600 via-blue-600 to-blue-700 p-6 text-white shadow-lg shadow-blue-600/25 dark:border-transparent dark:from-blue-600 dark:via-blue-700 dark:to-blue-800">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/15 blur-2xl"
        />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-blue-100/90">
              Total net worth
            </p>
            <p className="num mt-2 font-display text-3xl font-semibold tracking-tight">
              {formatIDR(total)}
            </p>
            <p className="mt-1 text-xs text-blue-100/70">
              Across {accounts.length} account{accounts.length === 1 ? '' : 's'}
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
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {accounts.map((account) => {
            const balance = balanceMap.get(account.id) ?? Number(account.opening_balance)
            const Icon = ACCOUNT_ICONS[account.type]
            return (
              <Card
                key={account.id}
                className="group p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift"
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
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {account.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {ACCOUNT_TYPE_LABELS[account.type]}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5">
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
                      onClick={() => handleDelete(account)}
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
          })}
        </div>
      )}

      {formOpen && (
        <Suspense fallback={null}>
          <AccountForm open={formOpen} onClose={() => setFormOpen(false)} account={editing} />
        </Suspense>
      )}
    </div>
  )
}
