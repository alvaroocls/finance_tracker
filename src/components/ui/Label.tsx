import type { LabelHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn('text-xs font-semibold text-slate-600 dark:text-slate-300', className)}
      {...props}
    />
  )
}
