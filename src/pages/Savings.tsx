import { lazy, Suspense, useMemo, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { Progress } from '../components/ui/Progress'
import { Spinner } from '../components/ui/Spinner'
import { useAccounts } from '../hooks/useAccounts'
import { useMoneyLeftToSave } from '../hooks/useMoneyLeftToSave'
import {
  useDeleteSavingsContribution,
  useDeleteSavingsGoal,
  useSavingsContributions,
  useSavingsGoals,
} from '../hooks/useSavings'
import { cn } from '../lib/cn'
import { formatDate } from '../lib/dates'
import { formatIDR } from '../lib/money'
import type { SavingsContribution, SavingsGoal } from '../lib/types'

const SavingsContributionForm = lazy(() =>
  import('../components/savings/SavingsContributionForm').then((m) => ({
    default: m.SavingsContributionForm,
  })),
)
const SavingsGoalForm = lazy(() =>
  import('../components/savings/SavingsGoalForm').then((m) => ({
    default: m.SavingsGoalForm,
  })),
)
const MoneyLeftDetailModal = lazy(() =>
  import('../components/savings/MoneyLeftDetailModal').then((m) => ({
    default: m.MoneyLeftDetailModal,
  })),
)

export function Savings() {
  const [goalFormOpen, setGoalFormOpen] = useState(false)
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null)
  const [contributionGoal, setContributionGoal] = useState<SavingsGoal | null>(null)
  const [editingContribution, setEditingContribution] = useState<SavingsContribution | null>(null)
  const [deletingGoal, setDeletingGoal] = useState<SavingsGoal | null>(null)
  const [deletingContribution, setDeletingContribution] = useState<SavingsContribution | null>(null)
  const [moneyLeftDetailOpen, setMoneyLeftDetailOpen] = useState(false)

  const { data: goals = [], isLoading } = useSavingsGoals()
  const { data: contributions = [] } = useSavingsContributions()
  const { data: accounts = [] } = useAccounts()
  const moneyLeft = useMoneyLeftToSave()
  const deleteGoal = useDeleteSavingsGoal()
  const deleteContribution = useDeleteSavingsContribution()

  const savedByGoal = useMemo(() => {
    const map = new Map<string, number>()
    for (const contribution of contributions) {
      map.set(
        contribution.goal_id,
        (map.get(contribution.goal_id) ?? 0) + Number(contribution.amount),
      )
    }
    return map
  }, [contributions])

  const totals = useMemo(() => {
    const saved = goals.reduce((sum, goal) => sum + (savedByGoal.get(goal.id) ?? 0), 0)
    const target = goals.reduce((sum, goal) => sum + Number(goal.target_amount), 0)
    const completed = goals.filter(
      (goal) => (savedByGoal.get(goal.id) ?? 0) >= Number(goal.target_amount),
    ).length
    return { saved, target, completed, percent: target > 0 ? (saved / target) * 100 : 0 }
  }, [goals, savedByGoal])

  const openCreateGoal = () => {
    setEditingGoal(null)
    setGoalFormOpen(true)
  }

  const openEditGoal = (goal: SavingsGoal) => {
    setEditingGoal(goal)
    setGoalFormOpen(true)
  }

  const openContribution = (goal: SavingsGoal) => {
    setContributionGoal(goal)
    setEditingContribution(null)
  }

  const confirmDeleteGoal = () => {
    if (!deletingGoal) return
    deleteGoal.mutate(deletingGoal.id, {
      onSuccess: () => {
        toast.success('Savings goal deleted')
        setDeletingGoal(null)
      },
      onError: (error) => toast.error(error.message),
    })
  }

  const confirmDeleteContribution = () => {
    if (!deletingContribution) return
    deleteContribution.mutate(
      { id: deletingContribution.id, transactionId: deletingContribution.transaction_id },
      {
        onSuccess: (result) => {
          if (result?.queued) {
            toast.info('Saved offline — will sync when online')
          } else {
            toast.success('Contribution deleted')
          }
          setDeletingContribution(null)
        },
        onError: (error) => toast.error(error.message),
      },
    )
  }

  return (
    <div>
      <PageHeader
        title="Savings"
        description="Set goals and track every deposit and withdrawal."
        action={
          <Button onClick={openCreateGoal}>
            <Plus className="h-4 w-4" /> New goal
          </Button>
        }
      />

      <Card className="mb-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
              Total saved
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <p className="num font-display text-[28px] font-extrabold leading-tight tracking-tight text-slate-950 dark:text-white sm:text-[32px]">
                {formatIDR(totals.saved)}
              </p>
              <span className="rounded-full bg-emerald-500/14 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                {totals.percent.toFixed(0)}% saved
              </span>
            </div>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200">
            <PiggyBank className="h-5 w-5" />
          </div>
        </div>

        <div className="mt-4 space-y-2 border-t border-slate-100 pt-3.5 text-[13px] dark:border-white/[0.08]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500 dark:text-slate-400">Total target</span>
            <span className="num font-semibold text-slate-950 dark:text-slate-100">
              {formatIDR(totals.target)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500 dark:text-slate-400">Goals</span>
            <span className="num font-semibold text-slate-950 dark:text-slate-100">
              {goals.length} ({totals.completed} completed)
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMoneyLeftDetailOpen(true)}
            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg py-0.5 text-left transition-colors hover:text-slate-950 dark:hover:text-white"
          >
            <span className="text-slate-500 dark:text-slate-400">Buffer</span>
            <span className="flex items-center gap-1 font-semibold">
              <span
                className={cn(
                  'num',
                  moneyLeft.amount < 0
                    ? 'text-rose-500 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400',
                )}
              >
                {formatIDR(moneyLeft.amount)}
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            </span>
          </button>
        </div>
      </Card>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner className="h-6 w-6" />
        </div>
      ) : goals.length === 0 ? (
        <EmptyState
          icon={<PiggyBank className="h-6 w-6" />}
          title="No savings goals yet"
          description="Create a goal to start tracking progress toward something you want."
          action={
            <Button onClick={openCreateGoal}>
              <Plus className="h-4 w-4" /> New goal
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {goals.map((goal) => {
            const saved = savedByGoal.get(goal.id) ?? 0
            const target = Number(goal.target_amount)
            const percent = target > 0 ? (saved / target) * 100 : 0
            const completed = saved >= target
            const goalContributions = contributions
              .filter((contribution) => contribution.goal_id === goal.id)
              .slice(0, 3)
            const accountName = accounts.find((account) => account.id === goal.account_id)?.name

            return (
              <Card key={goal.id} className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className="mt-1 h-3 w-3 shrink-0 rounded-full ring-2 ring-white dark:ring-slate-900"
                      style={{ backgroundColor: goal.color }}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                        {goal.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 dark:text-slate-500">
                        {goal.target_date && (
                          <span className="flex items-center gap-1">
                            <CalendarDays className="h-3 w-3" /> {formatDate(goal.target_date)}
                          </span>
                        )}
                        {accountName && <span>{accountName}</span>}
                        {completed && <span className="text-emerald-500">Completed</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => openEditGoal(goal)}
                      className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
                      aria-label="Edit savings goal"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingGoal(goal)}
                      className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                      aria-label="Delete savings goal"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="num mt-4 font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                  {formatIDR(saved)}
                  <span className="mt-0.5 block text-xs font-normal text-slate-400 sm:ml-2 sm:mt-0 sm:inline dark:text-slate-500">
                    of {formatIDR(target)}
                  </span>
                </p>
                <Progress
                  className="mt-3"
                  value={percent}
                  indicatorClassName={completed ? 'bg-emerald-500' : 'bg-teal-500'}
                />
                <div className="mt-2 flex justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{Math.round(percent)}% saved</span>
                  <span>
                    {completed
                      ? 'Target reached'
                      : `${formatIDR(target - saved)} to go`}
                  </span>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-white/10">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Recent activity
                  </span>
                  <Button size="sm" variant="outline" onClick={() => openContribution(goal)}>
                    <Plus className="h-3.5 w-3.5" /> Add / withdraw
                  </Button>
                </div>

                {goalContributions.length > 0 ? (
                  <div className="mt-2 divide-y divide-slate-100 dark:divide-white/10">
                    {goalContributions.map((contribution) => {
                      const isDeposit = Number(contribution.amount) > 0
                      return (
                        <div
                          key={contribution.id}
                          className="flex items-start gap-2 py-2.5 text-xs sm:items-center sm:py-2"
                        >
                          <span
                            className={
                              isDeposit
                                ? 'mt-0.5 shrink-0 text-emerald-500 sm:mt-0'
                                : 'mt-0.5 shrink-0 text-rose-500 sm:mt-0'
                            }
                          >
                            {isDeposit ? (
                              <ArrowDownLeft className="h-4 w-4" />
                            ) : (
                              <ArrowUpRight className="h-4 w-4" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="line-clamp-2 text-slate-600 dark:text-slate-300 sm:truncate">
                                {contribution.note || (isDeposit ? 'Deposit' : 'Withdrawal')}
                              </p>
                              <span
                                className={
                                  isDeposit
                                    ? 'num shrink-0 whitespace-nowrap font-medium text-emerald-600 dark:text-emerald-400 sm:hidden'
                                    : 'num shrink-0 whitespace-nowrap font-medium text-rose-600 dark:text-rose-400 sm:hidden'
                                }
                              >
                                {formatIDR(Number(contribution.amount))}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                                <span>{formatDate(contribution.date)}</span>
                                {contribution.transaction_id && (
                                  <Badge variant="transfer" className="px-1.5 py-0 text-[9px]">
                                    Synced
                                  </Badge>
                                )}
                              </div>
                              <div className="flex shrink-0 items-center gap-0.5 sm:hidden">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setContributionGoal(goal)
                                    setEditingContribution(contribution)
                                  }}
                                  className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
                                  aria-label="Edit contribution"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingContribution(contribution)}
                                  className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                                  aria-label="Delete contribution"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                          <span
                            className={
                              isDeposit
                                ? 'num hidden shrink-0 whitespace-nowrap text-emerald-600 dark:text-emerald-400 sm:inline'
                                : 'num hidden shrink-0 whitespace-nowrap text-rose-600 dark:text-rose-400 sm:inline'
                            }
                          >
                            {formatIDR(Number(contribution.amount))}
                          </span>
                          <div className="hidden shrink-0 items-center gap-0.5 sm:flex">
                            <button
                              type="button"
                              onClick={() => {
                                setContributionGoal(goal)
                                setEditingContribution(contribution)
                              }}
                              className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
                              aria-label="Edit contribution"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingContribution(contribution)}
                              className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                              aria-label="Delete contribution"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="mt-3 text-center text-xs text-slate-400">
                    No contributions yet.
                  </p>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {goalFormOpen && (
        <Suspense fallback={null}>
          <SavingsGoalForm
            open={goalFormOpen}
            onClose={() => setGoalFormOpen(false)}
            goal={editingGoal}
          />
        </Suspense>
      )}
      {contributionGoal && (
        <Suspense fallback={null}>
          <SavingsContributionForm
            open={!!contributionGoal}
            onClose={() => {
              setContributionGoal(null)
              setEditingContribution(null)
            }}
            goal={contributionGoal}
            contribution={editingContribution}
          />
        </Suspense>
      )}

      <ConfirmDialog
        open={Boolean(deletingGoal)}
        onClose={() => setDeletingGoal(null)}
        onConfirm={confirmDeleteGoal}
        loading={deleteGoal.isPending}
        title={deletingGoal ? `Delete "${deletingGoal.name}"?` : 'Delete savings goal?'}
        description="This removes the goal and all its contribution entries."
      />

      <ConfirmDialog
        open={Boolean(deletingContribution)}
        onClose={() => setDeletingContribution(null)}
        onConfirm={confirmDeleteContribution}
        loading={deleteContribution.isPending}
        title="Delete contribution?"
        description={
          deletingContribution?.transaction_id
            ? 'This will also remove its synced account transfer transaction.'
            : undefined
        }
      />

      {moneyLeftDetailOpen && (
        <Suspense fallback={null}>
          <MoneyLeftDetailModal
            open={moneyLeftDetailOpen}
            onClose={() => setMoneyLeftDetailOpen(false)}
            moneyLeft={moneyLeft}
          />
        </Suspense>
      )}
    </div>
  )
}
