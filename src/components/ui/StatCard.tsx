import type { KeyboardEvent, ReactNode } from 'react'
import { Info } from 'lucide-react'
import { cn } from '../../lib/cn'
import { Card } from './Card'

interface StatCardProps {
  label: string
  value: string
  compactValue?: string
  hint?: string
  icon?: ReactNode
  tone?: 'default' | 'income' | 'expense'
  emphasis?: boolean
  className?: string
  valueClassName?: string
  onClick?: () => void
}

export function StatCard({
  label,
  value,
  compactValue,
  hint,
  icon,
  tone = 'default',
  emphasis = false,
  className,
  valueClassName,
  onClick,
}: StatCardProps) {
  const handleKeyDown = onClick
    ? (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onClick()
        }
      }
    : undefined

  return (
    <Card
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className={cn(
        'relative min-w-0 overflow-hidden p-4 sm:p-5',
        onClick &&
          'cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/20 dark:hover:border-white/15',
        emphasis && 'ring-1 ring-slate-900/[0.04] dark:ring-white/[0.08]',
        className,
      )}
    >
      <div className="relative">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 text-[12px] font-medium leading-snug text-slate-500 dark:text-slate-400 sm:text-[13px]">
            {label}
            {onClick && (
              <Info
                className="ml-1 inline-block h-3 w-3 -translate-y-px opacity-60"
                aria-hidden="true"
              />
            )}
          </p>
          {icon && (
            <div
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full sm:h-9 sm:w-9',
                emphasis && 'bg-slate-950 text-white dark:bg-white dark:text-slate-950',
                !emphasis &&
                  tone === 'income' &&
                  'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400',
                !emphasis &&
                  tone === 'expense' &&
                  'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400',
                !emphasis &&
                  tone === 'default' &&
                  'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300',
              )}
            >
              {icon}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <p
            title={value}
            className={cn(
              'num mt-2 truncate font-display text-lg font-bold tracking-tight sm:text-xl xl:text-2xl',
              emphasis
                ? 'text-slate-950 dark:text-white'
                : tone === 'income'
                  ? 'text-blue-600 dark:text-blue-400'
                  : tone === 'expense'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-950 dark:text-white',
              valueClassName,
            )}
          >
            {compactValue ? (
              <>
                <span className="md:hidden">{compactValue}</span>
                <span className="hidden md:inline">{value}</span>
              </>
            ) : (
              value
            )}
          </p>
          {hint && (
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{hint}</p>
          )}
        </div>
      </div>
    </Card>
  )
}
