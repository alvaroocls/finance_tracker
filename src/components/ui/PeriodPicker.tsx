import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from './Button'
import { periodKey, periodLabel, type PaycheckPeriod } from '../../lib/dates'

interface PeriodPickerProps {
  periods: PaycheckPeriod[]
  value: string
  onChange: (key: string) => void
  ariaLabel?: string
}

export function PeriodPicker({ periods, value, onChange, ariaLabel = 'Pay period' }: PeriodPickerProps) {
  const index = periods.findIndex((period) => periodKey(period) === value)
  const currentIndex = index === -1 ? periods.length - 1 : index

  const shift = (delta: number) => {
    const next = periods[currentIndex + delta]
    if (next) onChange(periodKey(next))
  }

  return (
    <div className="flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white/80 p-1 shadow-xs backdrop-blur dark:border-white/10 dark:bg-white/5">
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        onClick={() => shift(-1)}
        disabled={currentIndex <= 0}
        aria-label="Previous pay period"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 max-w-56 cursor-pointer rounded-lg border-0 bg-transparent px-2 text-sm font-medium text-slate-700 focus:outline-none dark:text-slate-200"
        aria-label={ariaLabel}
      >
        {periods.map((period) => {
          const key = periodKey(period)
          return (
            <option key={key} value={key}>
              {periodLabel(period)}
            </option>
          )
        })}
      </select>
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        onClick={() => shift(1)}
        disabled={currentIndex >= periods.length - 1}
        aria-label="Next pay period"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  )
}
