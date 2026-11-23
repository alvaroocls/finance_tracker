import type { ReactNode } from 'react'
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
}: StatCardProps) {
  return (
    <Card
      className={cn(
        'relative min-w-0 overflow-hidden p-5',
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
        {icon && (
          <div
            className={cn(
              'absolute right-0 top-0 flex h-9 w-9 items-center justify-center rounded-xl',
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
        <div className="min-w-0">
          <p
            className={cn(
              'text-[11px] font-semibold uppercase tracking-[0.12em]',
              icon && 'pr-11',
              emphasis ? 'text-blue-100/90' : 'text-slate-500 dark:text-slate-400',
            )}
          >
            {label}
          </p>
          <p
            title={value}
            className={cn(
              'num mt-2 truncate font-display text-lg font-semibold tracking-tight sm:text-xl xl:text-2xl',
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
