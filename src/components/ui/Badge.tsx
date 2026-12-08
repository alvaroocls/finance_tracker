import { cva, type VariantProps } from 'class-variance-authority'
import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

const badgeVariants = cva(
  'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold',
  {
    variants: {
      variant: {
        default: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200',
        income:
          'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/18 dark:text-emerald-300',
        expense: 'bg-rose-500/12 text-rose-600 dark:bg-rose-500/18 dark:text-rose-300',
        transfer: 'bg-blue-500/12 text-blue-600 dark:bg-blue-500/18 dark:text-blue-300',
        warning: 'bg-amber-500/14 text-amber-700 dark:bg-amber-500/18 dark:text-amber-300',
        outline:
          'border border-slate-200 text-slate-600 dark:border-white/15 dark:text-slate-300',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
