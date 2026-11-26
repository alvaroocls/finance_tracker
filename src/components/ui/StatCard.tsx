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
        'relative min-w-0 overflow-hidden p-3.5 sm:p-5',
        onClick &&
          'cursor-pointer transition-all hover:border-slate-300/90 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:hover:border-white/20',
        emphasis &&
          'border-transparent bg-gradient-to-br from-blue-600 via-blue-600 to-blue-700 shadow-lg shadow-blue-600/25 dark:border-transparent dark:from-blue-600 dark:via-blue-700 dark:to-blue-800',
        className,
      )}
    >
      {emphasis && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/15 blur-2xl"
        />
      )}
      <div className="relative">
        <div className="flex items-start justify-between gap-2">
          <p
            className={cn(
              'min-w-0 text-[10px] font-semibold uppercase leading-snug tracking-[0.08em] sm:text-[11px] sm:tracking-[0.12em]',
              emphasis ? 'text-blue-100/90' : 'text-slate-500 dark:text-slate-400',
            )}
          >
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
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-9 sm:w-9 sm:rounded-xl',
                emphasis && 'bg-white/15 text-white ring-1 ring-white/20',
                !emphasis &&
                  tone === 'income' &&
                  'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
                !emphasis &&
                  tone === 'expense' &&
                  'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400',
                !emphasis &&
                  tone === 'default' &&
                  'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300',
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
              'num mt-2 truncate font-display text-base font-semibold tracking-tight sm:text-xl xl:text-2xl',
              emphasis
                ? 'text-white'
                : tone === 'income'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : tone === 'expense'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white',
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
            <p
              className={cn(
                'mt-1 text-xs',
                emphasis ? 'text-blue-100/70' : 'text-slate-400 dark:text-slate-500',
              )}
            >
              {hint}
            </p>
          )}
        </div>
      </div>
    </Card>
  )
}
