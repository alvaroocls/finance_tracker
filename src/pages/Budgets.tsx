import { lazy, Suspense, useMemo, useState } from 'react'
import { Copy, Pencil, Plus, Target, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { PeriodPicker } from '../components/ui/PeriodPicker'
import { Progress } from '../components/ui/Progress'
import { Spinner } from '../components/ui/Spinner'
import { useBudgets, useCopyBudgets, useDeleteBudget } from '../hooks/useBudgets'
import { useCategories } from '../hooks/useCategories'
import { usePaycheckPeriods } from '../hooks/usePaycheckPeriods'
import { useTransactions } from '../hooks/useTransactions'
import { formatIDR } from '../lib/money'
import { getCategoryIcon } from '../lib/categoryIcons'
import { periodKey, periodLabel, shortPeriodLabel } from '../lib/dates'
import type { Budget } from '../lib/types'

const BudgetForm = lazy(() =>
  import('../components/budgets/BudgetForm').then((m) => ({ default: m.BudgetForm })),
)

function toneFor(percent: number, threshold: number) {
  if (percent >= 100) return 'bg-gradient-to-r from-rose-500 to-rose-600'
  if (percent >= threshold) return 'bg-gradient-to-r from-amber-400 to-amber-500'
  return 'bg-gradient-to-r from-emerald-400 to-emerald-500'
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
  const [deleting, setDeleting] = useState<Budget | null>(null)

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
  const copyBudgets = useCopyBudgets()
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
  const categoryBudgets = periodBudgets.filter((budget) => Boolean(budget.category_id))
  const legacyOverallBudget = periodBudgets.find((budget) => !budget.category_id) ?? null

  const copySource = useMemo(() => {
    const existingCategories = new Set(
      categoryBudgets.map((budget) => budget.category_id).filter((id): id is string => Boolean(id)),
    )
    const currentIndex = periods.findIndex((item) => periodKey(item) === periodKeyValue)
    const searchLimit = currentIndex === -1 ? periods.length : currentIndex

    for (let index = searchLimit - 1; index >= 0; index -= 1) {
      const prevPeriod = periods[index]
      const prevKey = periodKey(prevPeriod)
      const prevCategoryBudgets = budgets.filter(
        (budget) => budget.period === prevKey && Boolean(budget.category_id),
      )
      if (prevCategoryBudgets.length === 0) continue

      const missingItems = prevCategoryBudgets
        .filter((budget) => budget.category_id && !existingCategories.has(budget.category_id))
        .map((budget) => ({
          category_id: budget.category_id!,
          amount: Number(budget.amount),
          threshold: budget.threshold,
        }))

      if (missingItems.length > 0) {
        return { period: prevPeriod, missingItems }
      }
      return null
    }
    return null
  }, [budgets, categoryBudgets, periods, periodKeyValue])

  const categoryInfo = (id: string | null) =>
    categories.find((category) => category.id === id) ?? null
  const categoryName = (id: string | null) => categoryInfo(id)?.name ?? 'Category'

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (budget: Budget) => {
    setEditing(budget)
    setFormOpen(true)
  }

  const handleCopyFromPrevious = () => {
    if (!copySource) return
    copyBudgets.mutate(
      { targetPeriod: periodKeyValue, items: copySource.missingItems },
      {
        onSuccess: () =>
          toast.success(
            `Copied ${copySource.missingItems.length} budget${copySource.missingItems.length === 1 ? '' : 's'}`,
          ),
        onError: (error) => toast.error(error.message),
      },
    )
  }

  const confirmDelete = () => {
    if (!deleting) return
    deleteBudget.mutate(deleting.id, {
      onSuccess: (result) => {
        if (result?.queued) {
          toast.info('Saved offline — will sync when online')
        } else {
          toast.success('Budget deleted')
        }
        setDeleting(null)
      },
      onError: (error) => toast.error(error.message),
    })
  }

  const totalBudgeted = categoryBudgets.reduce((sum, budget) => sum + Number(budget.amount), 0)
  const totalBudgetedSpent = categoryBudgets.reduce(
    (sum, budget) => sum + (spentByCategory.map.get(budget.category_id ?? '') ?? 0),
    0,
  )
  const unbudgetedSpent = Math.max(0, spentByCategory.total - totalBudgetedSpent)
  const totalPercent = totalBudgeted > 0 ? (totalBudgetedSpent / totalBudgeted) * 100 : 0
  const totalStatus = statusFor(totalPercent, 80)

  return (
    <div>
      <PageHeader
        title="Budgets"
        description="Set category limits for each pay period and keep spending in check."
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
          className="w-full sm:w-auto"
        />
        {copySource && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyFromPrevious}
            disabled={copyBudgets.isPending}
          >
            <Copy className="h-3.5 w-3.5" />
            Copy from {shortPeriodLabel(copySource.period)}
          </Button>
        )}
      </div>

      {legacyOverallBudget && (
        <Card className="mb-4 border-amber-200/80 bg-amber-50/70 p-4 dark:border-amber-500/25 dark:bg-amber-500/10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-200">
                Legacy overall budget ({formatIDR(legacyOverallBudget.amount)})
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Total budgets now sum your category budgets automatically. You can remove this old entry.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setDeleting(legacyOverallBudget)}>
              <Trash2 className="h-3.5 w-3.5" /> Remove
            </Button>
          </div>
        </Card>
      )}

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner className="h-6 w-6" />
        </div>
      ) : categoryBudgets.length === 0 ? (
        <EmptyState
          icon={<Target className="h-6 w-6" />}
          title="No category budgets for this period"
          description="Set spending limits per category, or copy them from your previous period."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {copySource && (
                <Button
                  variant="outline"
                  onClick={handleCopyFromPrevious}
                  disabled={copyBudgets.isPending}
                >
                  <Copy className="h-4 w-4" />
                  Copy from {shortPeriodLabel(copySource.period)}
                </Button>
              )}
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Set budget
              </Button>
            </div>
          }
        />
      ) : (
        <div className="space-y-4">
          <Card className="overflow-hidden p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                    Total budgeted ({categoryBudgets.length} categor
                    {categoryBudgets.length === 1 ? 'y' : 'ies'})
                  </p>
                  <Badge variant={totalStatus.variant}>{totalStatus.label}</Badge>
                </div>
                <p className="num mt-1.5 font-display text-[28px] font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-[32px]">
                  {formatIDR(totalBudgetedSpent)}
                  <span className="mt-0.5 block text-xs font-medium text-slate-400 sm:ml-2 sm:mt-0 sm:inline sm:text-sm dark:text-slate-500">
                    of {formatIDR(totalBudgeted)}
                  </span>
                </p>
                {unbudgetedSpent > 0 && (
                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                    +{formatIDR(unbudgetedSpent)} spent in unbudgeted categories
                  </p>
                )}
              </div>
            </div>
            <div className="mt-4">
              <Progress
                value={totalPercent}
                indicatorClassName={toneFor(totalPercent, 80)}
              />
              <div className="mt-2 flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>{totalPercent.toFixed(0)}% used</span>
                <span>
                  {totalBudgetedSpent <= totalBudgeted
                    ? `${formatIDR(totalBudgeted - totalBudgetedSpent)} left`
                    : `${formatIDR(totalBudgetedSpent - totalBudgeted)} over`}
                </span>
              </div>
            </div>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2">
            {categoryBudgets.map((budget) => {
              const spent = spentByCategory.map.get(budget.category_id ?? '') ?? 0
              const amount = Number(budget.amount)
              const percent = amount > 0 ? (spent / amount) * 100 : 0
              const over = spent > amount
              const status = statusFor(percent, budget.threshold)
              const cat = categoryInfo(budget.category_id)
              const CatIcon = getCategoryIcon(cat?.name ?? 'Category', 'expense')
              const catColor = cat?.color || '#64748b'
              return (
                <Card key={budget.id} className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
                        style={{ backgroundColor: `${catColor}1c`, color: catColor }}
                      >
                        <CatIcon className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold leading-snug text-slate-950 dark:text-slate-100">
                          {cat?.name ?? 'Category'}
                        </p>
                        <p className="num mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {formatIDR(spent)} of {formatIDR(amount)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Badge variant={status.variant}>{Math.round(percent)}%</Badge>
                      <button
                        type="button"
                        onClick={() => openEdit(budget)}
                        className="cursor-pointer rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                        aria-label="Edit budget"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(budget)}
                        className="cursor-pointer rounded-full p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                        aria-label="Delete budget"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <Progress
                    className="mt-4"
                    value={percent}
                    marker={budget.threshold < 100 ? budget.threshold : undefined}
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
        </div>
      )}

      {formOpen && (
        <Suspense fallback={null}>
          <BudgetForm
            open={formOpen}
            onClose={() => setFormOpen(false)}
            periodKey={periodKeyValue}
            periodLabelText={periodLabel(period)}
            budgets={categoryBudgets}
            budget={editing}
          />
        </Suspense>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={deleteBudget.isPending}
        title="Delete budget?"
        description={
          deleting
            ? `Remove the ${deleting.category_id ? categoryName(deleting.category_id) : 'overall'} budget for ${periodLabel(period)}.`
            : undefined
        }
      />
    </div>
  )
}
