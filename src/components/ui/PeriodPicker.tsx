import { lazy, Suspense, useState } from 'react'
import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react'
import { Button } from './Button'
import { cn } from '../../lib/cn'
import { periodKey, periodOptionLabel, type PaycheckPeriod } from '../../lib/dates'

const PeriodFormModal = lazy(() =>
  import('../periods/PeriodFormModal').then((m) => ({ default: m.PeriodFormModal })),
)

interface PeriodPickerProps {
  periods: PaycheckPeriod[]
  value: string
  onChange: (key: string) => void
  ariaLabel?: string
  editable?: boolean
  className?: string
}

export function PeriodPicker({
  periods,
  value,
  onChange,
  ariaLabel = 'Pay period',
  editable = true,
  className,
}: PeriodPickerProps) {
  const [modalOpen, setModalOpen] = useState(false)

  const index = periods.findIndex((period) => periodKey(period) === value)
  const currentIndex = index === -1 ? Math.max(0, periods.length - 1) : index
  const selectedPeriodObj = periods[currentIndex]
  const selectValue = selectedPeriodObj ? periodKey(selectedPeriodObj) : value

  const shift = (delta: number) => {
    const next = periods[currentIndex + delta]
    if (next) onChange(periodKey(next))
  }

  return (
    <>
      <div
        className={cn(
          'flex max-w-full items-center gap-1 rounded-xl border border-slate-200/80 bg-white/95 p-1 shadow-xs dark:border-white/10 dark:bg-white/5',
          className,
        )}
      >
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0"
          onClick={() => shift(-1)}
          disabled={currentIndex <= 0}
          aria-label="Previous pay period"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <select
          value={selectValue}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 min-w-0 flex-1 cursor-pointer rounded-lg border-0 bg-transparent px-2 text-sm font-medium text-slate-700 focus:outline-none dark:text-slate-200 sm:max-w-56 sm:flex-none"
          aria-label={ariaLabel}
        >
          {periods.map((period) => {
            const key = periodKey(period)
            return (
              <option key={key} value={key}>
                {periodOptionLabel(period)}
              </option>
            )
          })}
        </select>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0"
          onClick={() => shift(1)}
          disabled={currentIndex >= periods.length - 1}
          aria-label="Next pay period"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
        {editable && selectedPeriodObj && (
          <>
            <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-slate-200 dark:bg-white/10" />
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                'h-8 w-8 shrink-0',
                selectedPeriodObj.isCustom &&
                  'text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300',
              )}
              onClick={() => setModalOpen(true)}
              aria-label="Modify period"
              title="Modify period"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </>
        )}
      </div>

      {modalOpen && selectedPeriodObj && (
        <Suspense fallback={null}>
          <PeriodFormModal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            period={selectedPeriodObj}
            allowCreateTab
            onSaved={onChange}
            onDeleted={onChange}
          />
        </Suspense>
      )}
    </>
  )
}
