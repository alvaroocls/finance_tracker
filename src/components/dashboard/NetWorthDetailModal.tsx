import { ArrowRight } from 'lucide-react'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { Progress } from '../ui/Progress'
import { cn } from '../../lib/cn'
import { formatIDR } from '../../lib/money'
import { ACCOUNT_TYPE_LABELS, type AccountType } from '../../lib/types'

export interface NetWorthAccountRow {
  id: string
  name: string
  type: AccountType
  color: string
  archived: boolean
  balance: number
}

export interface NetWorthGoalRow {
  id: string
  name: string
  color: string
  saved: number
  target: number
  accountName: string | null
}

interface NetWorthDetailModalProps {
  open: boolean
  onClose: () => void
  netWorth: number
  totalSavings: number
  accounts: NetWorthAccountRow[]
  goals: NetWorthGoalRow[]
  hideAmount?: boolean
  formatAmount?: (value: number) => string
  onOpenAccounts?: () => void
  onOpenSavings?: () => void
}

export function NetWorthDetailModal({
  open,
  onClose,
  netWorth,
  totalSavings,
  accounts,
  goals,
  hideAmount = false,
  formatAmount = formatIDR,
  onOpenAccounts,
  onOpenSavings,
}: NetWorthDetailModalProps) {
  const available = netWorth - totalSavings
  const savingsPercent =
    netWorth > 0 ? Math.min(100, Math.max(0, (totalSavings / netWorth) * 100)) : 0
  const showSplitBar = netWorth > 0 && totalSavings > 0

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Net worth breakdown"
      description="Accounts and savings goals combined."
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <div className="space-y-5 text-sm">
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total net worth
            </span>
            <span className="num shrink-0 whitespace-nowrap font-display text-lg font-bold tracking-tight text-slate-950 dark:text-white">
              {formatAmount(netWorth)}
            </span>
          </div>

          {showSplitBar && (
            <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
              <div
                className="h-full bg-blue-500/75 transition-[width] duration-300"
                style={{ width: `${Math.max(0, 100 - savingsPercent)}%` }}
              />
              <div
                className="h-full bg-teal-500 transition-[width] duration-300"
                style={{ width: `${savingsPercent}%` }}
              />
            </div>
          )}

          <div className="mt-3 space-y-2 border-t border-slate-200/70 pt-3 text-xs dark:border-white/10">
            <div className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2 text-slate-600 dark:text-slate-300">
                <span className="h-2 w-2 shrink-0 rounded-full bg-blue-500/75" />
                <span className="truncate">Available (outside savings)</span>
              </span>
              <span
                className={cn(
                  'num shrink-0 whitespace-nowrap font-semibold',
                  available < 0
                    ? 'text-rose-500 dark:text-rose-400'
                    : 'text-slate-950 dark:text-slate-100',
                )}
              >
                {formatAmount(available)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2 text-slate-600 dark:text-slate-300">
                <span className="h-2 w-2 shrink-0 rounded-full bg-teal-500" />
                <span className="truncate">Savings goals</span>
                {showSplitBar && !hideAmount && (
                  <span className="shrink-0 rounded-full bg-teal-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:bg-teal-500/20 dark:text-teal-300">
                    {Math.round(savingsPercent)}%
                  </span>
                )}
              </span>
              <span className="num shrink-0 whitespace-nowrap font-semibold text-teal-600 dark:text-teal-400">
                {formatAmount(totalSavings)}
              </span>
            </div>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              By account
            </h3>
            {onOpenAccounts && (
              <button
                type="button"
                onClick={onOpenAccounts}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
              >
                Manage <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>

          {accounts.length === 0 ? (
            <p className="rounded-xl border border-slate-100 px-3 py-4 text-center text-xs text-slate-400 dark:border-white/[0.08]">
              No accounts yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-100 dark:divide-white/[0.08] dark:border-white/[0.08]">
              {accounts.map((account) => {
                const share =
                  netWorth > 0 && account.balance > 0
                    ? Math.min(100, (account.balance / netWorth) * 100)
                    : null
                return (
                  <div
                    key={account.id}
                    className="flex min-w-0 items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: account.color || '#6366f1' }}
                      />
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            title={account.name}
                            className="truncate text-[13px] font-semibold text-slate-950 dark:text-slate-100"
                          >
                            {account.name}
                          </span>
                          {account.archived && (
                            <Badge className="shrink-0 px-1.5 py-0 text-[10px]">Archived</Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500">
                          {ACCOUNT_TYPE_LABELS[account.type]}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p
                        className={cn(
                          'num whitespace-nowrap text-[13px] font-semibold',
                          account.balance < 0
                            ? 'text-rose-500 dark:text-rose-400'
                            : 'text-slate-950 dark:text-slate-100',
                        )}
                      >
                        {formatAmount(account.balance)}
                      </p>
                      {share !== null && !hideAmount && (
                        <p className="num text-[11px] text-slate-400 dark:text-slate-500">
                          {Math.round(share)}%
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Savings goals
            </h3>
            {onOpenSavings && (
              <button
                type="button"
                onClick={onOpenSavings}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
              >
                Manage <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>

          {goals.length === 0 ? (
            <p className="rounded-xl border border-slate-100 px-3 py-4 text-center text-xs text-slate-400 dark:border-white/[0.08]">
              No savings goals yet.
            </p>
          ) : (
            <div className="space-y-3 rounded-2xl border border-slate-100 p-3.5 dark:border-white/[0.08]">
              {goals.map((goal) => {
                const percent = goal.target > 0 ? (goal.saved / goal.target) * 100 : 0
                return (
                  <div key={goal.id} className="min-w-0">
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: goal.color || '#14b8a6' }}
                        />
                        <div className="min-w-0">
                          <p
                            title={goal.name}
                            className="truncate text-[13px] font-semibold leading-tight text-slate-950 dark:text-slate-100"
                          >
                            {goal.name}
                          </p>
                          {goal.accountName && (
                            <p className="truncate text-[11px] text-slate-400 dark:text-slate-500">
                              {goal.accountName}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="num whitespace-nowrap text-[13px] font-semibold text-slate-950 dark:text-slate-100">
                          {formatAmount(goal.saved)}
                        </p>
                        <p className="num whitespace-nowrap text-[11px] text-slate-400 dark:text-slate-500">
                          of {formatAmount(goal.target)}
                        </p>
                      </div>
                    </div>
                    <Progress
                      className="mt-2 h-1.5"
                      value={percent}
                      indicatorClassName="bg-teal-500"
                    />
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
