import { cn } from '../../lib/cn'

interface ProgressProps {
  value: number
  marker?: number
  className?: string
  indicatorClassName?: string
}

export function Progress({ value, marker, className, indicatorClassName }: ProgressProps) {
  const clamped = Math.min(100, Math.max(0, value))
  const showMarker = typeof marker === 'number' && marker > 1 && marker < 99

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={cn(
        'relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.08]',
        className,
      )}
    >
      <div
        className={cn(
          'h-full rounded-full bg-blue-500 transition-[width] duration-500 ease-out',
          indicatorClassName,
        )}
        style={{ width: `${clamped}%` }}
      />
      {showMarker && (
        <span
          aria-hidden="true"
          style={{ left: `${marker}%` }}
          className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-slate-900/20 dark:bg-white/30"
        />
      )}
    </div>
  )
}
