import type { SelectHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'flex h-10 w-full cursor-pointer appearance-none rounded-2xl border border-slate-200/80 bg-slate-100/70 py-2 pl-3.5 pr-10 text-sm text-slate-900 transition-colors hover:border-slate-300 focus-visible:border-slate-400 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-900/10 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-100 dark:hover:border-white/20 dark:focus-visible:border-white/30 dark:focus-visible:bg-white/[0.09]',
        className,
      )}
      style={{
        backgroundImage: 'var(--select-chevron)',
        backgroundPosition: 'right 0.75rem center',
        backgroundRepeat: 'no-repeat',
        backgroundSize: '18px 18px',
      }}
      {...props}
    >
      {children}
    </select>
  )
}
