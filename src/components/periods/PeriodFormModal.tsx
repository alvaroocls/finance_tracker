import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { addDays, addMonths } from 'date-fns'
import { RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Label } from '../ui/Label'
import { Modal } from '../ui/Modal'
import {
  useCustomPeriods,
  useDeleteCustomPeriod,
  useSaveCustomPeriod,
} from '../../hooks/useCustomPeriods'
import { cn } from '../../lib/cn'
import {
  isoDate,
  periodKey,
  periodLabel,
  periodTotalDays,
  todayISO,
  type PaycheckPeriod,
} from '../../lib/dates'

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const schema = z
  .object({
    start_date: z.string().regex(ISO_DATE_RE, 'Choose a valid start date'),
    end_date: z.string().regex(ISO_DATE_RE, 'Choose a valid end date'),
    label: z.string().max(40, 'Label must be 40 characters or less'),
  })
  .refine((data) => data.end_date >= data.start_date, {
    path: ['end_date'],
    message: 'End date must be on or after start date',
  })

type FormValues = z.infer<typeof schema>

interface PeriodFormModalProps {
  open: boolean
  onClose: () => void
  period?: PaycheckPeriod | null
  allowCreateTab?: boolean
  onSaved?: (newKey: string) => void
  onDeleted?: (fallbackKey: string) => void
}

function defaultCreateRange(period?: PaycheckPeriod | null): FormValues {
  const startDate = period
    ? isoDate(addDays(new Date(`${period.end}T00:00:00`), 1))
    : todayISO()
  const endDate = isoDate(addDays(addMonths(new Date(`${startDate}T00:00:00`), 1), -1))
  return {
    start_date: startDate,
    end_date: endDate,
    label: '',
  }
}

export function PeriodFormModal({
  open,
  onClose,
  period,
  allowCreateTab = false,
  onSaved,
  onDeleted,
}: PeriodFormModalProps) {
  const [mode, setMode] = useState<'edit' | 'create'>(period ? 'edit' : 'create')
  const { data: customPeriodData } = useCustomPeriods()
  const savePeriod = useSaveCustomPeriod()
  const deletePeriod = useDeleteCustomPeriod()

  const customPeriods = customPeriodData?.items ?? []
  const tableMissing = Boolean(customPeriodData?.tableMissing)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { start_date: '', end_date: '', label: '' },
  })

  useEffect(() => {
    if (!open) return
    setMode(period ? 'edit' : 'create')
  }, [open, period])

  const isEditMode = mode === 'edit' && Boolean(period)

  useEffect(() => {
    if (!open) return
    if (isEditMode && period) {
      reset({
        start_date: period.start,
        end_date: period.end,
        label: period.label ?? '',
      })
    } else {
      reset(defaultCreateRange(period))
    }
  }, [open, isEditMode, period, reset])

  const startValue = watch('start_date')
  const endValue = watch('end_date')
  const validPreview =
    ISO_DATE_RE.test(startValue) && ISO_DATE_RE.test(endValue) && endValue >= startValue
  const previewPeriod: PaycheckPeriod | null = validPreview
    ? { start: startValue, end: endValue, isFallback: false }
    : null

  const editingCustomId = isEditMode ? period?.customId : undefined
  const isBusy = savePeriod.isPending || deletePeriod.isPending
  const showStartShiftHint = Boolean(isEditMode && period && startValue && startValue !== period.start)

  const onSubmit = handleSubmit((values) => {
    const duplicate = customPeriods.some(
      (item) => item.start_date === values.start_date && item.id !== editingCustomId,
    )
    if (duplicate) {
      setError('start_date', { message: 'A custom period already starts on this date' })
      return
    }

    const sourceKey =
      isEditMode && period
        ? period.isCustom
          ? (period.sourceKey ?? null)
          : periodKey(period)
        : null
    const previousKey = isEditMode && period ? periodKey(period) : undefined

    savePeriod.mutate(
      {
        id: editingCustomId,
        source_key: sourceKey,
        start_date: values.start_date,
        end_date: values.end_date,
        label: values.label,
        previousKey,
      },
      {
        onSuccess: (newKey) => {
          toast.success(isEditMode ? 'Period updated' : 'Custom period added')
          onSaved?.(newKey)
          onClose()
        },
        onError: (error) => toast.error(error.message),
      },
    )
  })

  const handleDelete = () => {
    if (!isEditMode || !period?.isCustom || !period.customId) return
    const hadSourceKey = Boolean(period.sourceKey)
    deletePeriod.mutate(
      {
        id: period.customId,
        start_date: period.start,
        source_key: period.sourceKey ?? null,
      },
      {
        onSuccess: (fallbackKey) => {
          toast.success(hadSourceKey ? 'Period reset to default' : 'Custom period deleted')
          onDeleted?.(fallbackKey)
          onClose()
        },
        onError: (error) => toast.error(error.message),
      },
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditMode ? 'Modify pay period' : 'New custom period'}
      description={
        isEditMode
          ? 'Adjust the start date, end date, or label for this period.'
          : 'Create a custom period with your own start and end dates.'
      }
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <div>
            {isEditMode && period?.isCustom && period.customId && (
              <Button
                type="button"
                variant="outline"
                onClick={handleDelete}
                disabled={isBusy}
                className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10"
              >
                {period.sourceKey ? (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" /> Reset to default
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </>
                )}
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={onClose} disabled={isBusy}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="period-form"
              disabled={isBusy || tableMissing}
            >
              {savePeriod.isPending ? 'Saving…' : 'Save period'}
            </Button>
          </div>
        </div>
      }
    >
      <form id="period-form" onSubmit={onSubmit} className="space-y-4">
        {allowCreateTab && period && (
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
            <button
              type="button"
              onClick={() => setMode('edit')}
              className={cn(
                'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                mode === 'edit'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200',
              )}
            >
              Edit selected
            </button>
            <button
              type="button"
              onClick={() => setMode('create')}
              className={cn(
                'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                mode === 'create'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200',
              )}
            >
              New period
            </button>
          </div>
        )}

        {tableMissing && (
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/80 p-3 text-xs text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
            Run <code>supabase/migrations/0005_custom_periods.sql</code> in Supabase to enable
            customizing pay periods.
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="period-start-date">Start date</Label>
            <Input id="period-start-date" type="date" {...register('start_date')} />
            {errors.start_date && (
              <p className="text-xs text-rose-500">{errors.start_date.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="period-end-date">End date</Label>
            <Input id="period-end-date" type="date" {...register('end_date')} />
            {errors.end_date && (
              <p className="text-xs text-rose-500">{errors.end_date.message}</p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="period-label">Label (optional)</Label>
          <Input
            id="period-label"
            placeholder="e.g. November Bonus Cycle"
            maxLength={40}
            {...register('label')}
          />
          {errors.label && <p className="text-xs text-rose-500">{errors.label.message}</p>}
        </div>

        {previewPeriod && (
          <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 text-xs dark:border-white/10 dark:bg-white/[0.03]">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {periodLabel(previewPeriod)}
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              {periodTotalDays(previewPeriod)} day
              {periodTotalDays(previewPeriod) === 1 ? '' : 's'}
            </span>
          </div>
        )}

        {showStartShiftHint && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Budgets linked to this period will move to the new start date.
          </p>
        )}
      </form>
    </Modal>
  )
}
