import { cva, type VariantProps } from 'class-variance-authority'
import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

const badgeVariants = cva(
  'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
  {
    variants: {
      variant: {
        default:
          'bg-slate-100 text-slate-700 ring-slate-900/5 dark:bg-white/10 dark:text-slate-200 dark:ring-white/10',
        income:
          'bg-emerald-100 text-emerald-700 ring-emerald-600/10 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/20',
        expense:
          'bg-rose-100 text-rose-700 ring-rose-600/10 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/20',
        transfer:
          'bg-sky-100 text-sky-700 ring-sky-600/10 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-400/20',
        warning:
          'bg-amber-100 text-amber-700 ring-amber-600/10 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/20',
        outline:
          'border border-slate-200 text-slate-600 ring-transparent dark:border-white/15 dark:text-slate-300',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
