import { lazy, Suspense, useMemo, useState } from 'react'
import { Pencil, Plus, Target, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { PeriodPicker } from '../components/ui/PeriodPicker'
import { Progress } from '../components/ui/Progress'
import { Spinner } from '../components/ui/Spinner'
import { useBudgets, useDeleteBudget } from '../hooks/useBudgets'
import { useCategories } from '../hooks/useCategories'
import { usePaycheckPeriods } from '../hooks/usePaycheckPeriods'
import { useTransactions } from '../hooks/useTransactions'
import { formatIDR } from '../lib/money'
import { periodLabel } from '../lib/dates'
import type { Budget } from '../lib/types'

const BudgetForm = lazy(() =>
  import('../components/budgets/BudgetForm').then((m) => ({ default: m.BudgetForm })),
)

function toneFor(percent: number, threshold: number) {
  if (percent >= 100) return 'bg-rose-500'
  if (percent >= threshold) return 'bg-amber-500'
  return 'bg-emerald-500'
}

type Status = {
  label: string
  variant: 'income' | 'warning' | 'expense'
}

function statusFor(percent: number, threshold: number): Status {
  if (percent > 100) return { label: 'Over budget', variant: 'expense' }
  if (percent >= threshold) return { label: 'Near limit', variant: 'warning' }
  return { label: 'On track', variant: 'income' }
}

export function Budgets() {
  const [selectedPeriod, setSelectedPeriod] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Budget | null>(null)

  const { data: budgets = [], isLoading } = useBudgets()
  const { data: categories = [] } = useCategories()
  const { periods, currentKey, resolve, isReady: periodsReady } = usePaycheckPeriods()
  const periodKeyValue = selectedPeriod || currentKey
  const period = resolve(periodKeyValue)
  const { start, end } = period
  const { data: transactions = [] } = useTransactions(
    { from: start, to: end, type: 'expense' },
    { enabled: periodsReady, keepPrevious: true },
  )
  const deleteBudget = useDeleteBudget()

  const spentByCategory = useMemo(() => {
    const map = new Map<string, number>()
    let total = 0
    for (const transaction of transactions) {
      const amount = Number(transaction.amount)
      total += amount
      if (transaction.category_id) {
        map.set(transaction.category_id, (map.get(transaction.category_id) ?? 0) + amount)
      }
    }
    return { map, total }
  }, [transactions])

  const periodBudgets = budgets.filter((budget) => budget.period === periodKeyValue)
  const overallBudget = periodBudgets.find((budget) => !budget.category_id) ?? null
  const categoryBudgets = periodBudgets.filter((budget) => budget.category_id)

  const categoryName = (id: string | null) =>
    categories.find((category) => category.id === id)?.name ?? 'Category'

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (budget: Budget) => {
    setEditing(budget)
    setFormOpen(true)
  }

  const handleDelete = (budget: Budget) => {
    if (!window.confirm('Delete this budget?')) return
    deleteBudget.mutate(budget.id, {
      onSuccess: () => toast.success('Budget deleted'),
      onError: (error) => toast.error(error.message),
    })
  }

  const overallSpent = spentByCategory.total
  const overallPercent = overallBudget
    ? (overallSpent / Number(overallBudget.amount)) * 100
    : 0
  const overallStatus = overallBudget ? statusFor(overallPercent, overallBudget.threshold) : null

  return (
    <div>
      <PageHeader
        title="Budgets"
        description="Set limits for each pay period and keep spending in check."
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Set budget
          </Button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <PeriodPicker
          periods={periods}
          value={periodKeyValue}
          onChange={setSelectedPeriod}
          ariaLabel="Budget pay period"
        />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner className="h-6 w-6" />
        </div>
      ) : periodBudgets.length === 0 ? (
        <EmptyState
          icon={<Target className="h-6 w-6" />}
          title="No budgets for this period"
          description="Create an overall budget or set limits per category."
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Set budget
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {overallBudget && overallStatus && (
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 p-5">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                      Overall budget
                    </p>
                    <Badge variant={overallStatus.variant}>{overallStatus.label}</Badge>
                  </div>
                  <p className="num mt-2 font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
                    {formatIDR(overallSpent)}
                    <span className="mt-0.5 block text-xs font-normal text-slate-400 sm:ml-2 sm:mt-0 sm:inline sm:text-sm dark:text-slate-500">
                      of {formatIDR(overallBudget.amount)}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => openEdit(overallBudget)}
                    className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
                    aria-label="Edit budget"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(overallBudget)}
                    className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                    aria-label="Delete budget"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="px-5 pb-5">
                <Progress
                  value={overallPercent}
                  indicatorClassName={toneFor(overallPercent, overallBudget.threshold)}
                />
                <div className="mt-2 flex justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{overallPercent.toFixed(0)}% used</span>
                  <span>
                    {overallSpent <= Number(overallBudget.amount)
                      ? `${formatIDR(Number(overallBudget.amount) - overallSpent)} left`
                      : `${formatIDR(overallSpent - Number(overallBudget.amount))} over`}
                  </span>
                </div>
              </div>
            </Card>
          )}

          {categoryBudgets.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              {categoryBudgets.map((budget) => {
                const spent = spentByCategory.map.get(budget.category_id ?? '') ?? 0
                const amount = Number(budget.amount)
                const percent = amount > 0 ? (spent / amount) * 100 : 0
                const over = spent > amount
                const status = statusFor(percent, budget.threshold)
                return (
                  <Card key={budget.id} className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {categoryName(budget.category_id)}
                        </p>
                        <p className="num mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {formatIDR(spent)} of {formatIDR(amount)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Badge variant={status.variant}>{Math.round(percent)}%</Badge>
                        <button
                          type="button"
                          onClick={() => openEdit(budget)}
                          className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
                          aria-label="Edit budget"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(budget)}
                          className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                          aria-label="Delete budget"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <Progress
                      className="mt-4"
                      value={percent}
                      indicatorClassName={toneFor(percent, budget.threshold)}
                    />
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      {over
                        ? `${formatIDR(spent - amount)} over budget`
                        : `${formatIDR(amount - spent)} left`}
                    </p>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      {formOpen && (
        <Suspense fallback={null}>
          <BudgetForm
            open={formOpen}
            onClose={() => setFormOpen(false)}
            periodKey={periodKeyValue}
            periodLabelText={periodLabel(period)}
            budgets={periodBudgets}
            budget={editing}
          />
        </Suspense>
      )}
    </div>
  )
}
