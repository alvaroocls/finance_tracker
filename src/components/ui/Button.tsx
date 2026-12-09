import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

const buttonVariants = cva(
  'inline-flex cursor-pointer select-none items-center justify-center gap-2 rounded-full text-sm font-semibold transition-[color,background-color,border-color,transform,opacity] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f3f5f8] disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] dark:focus-visible:ring-white/30 dark:focus-visible:ring-offset-[#0b0d12]',
  {
    variants: {
      variant: {
        default:
          'bg-slate-950 text-white shadow-xs hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200',
        secondary:
          'bg-slate-100/90 text-slate-800 hover:bg-slate-200/80 dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/15',
        outline:
          'glass-pill text-slate-800 hover:bg-white dark:text-slate-100 dark:hover:bg-[#222736]',
        ghost:
          'text-slate-600 hover:bg-slate-900/5 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white',
        danger:
          'bg-rose-600 text-white shadow-xs hover:bg-rose-500',
      },
      size: {
        sm: 'h-8 gap-1.5 px-3.5 text-xs',
        md: 'h-10 px-4.5',
        lg: 'h-11 px-6',
        icon: 'h-9 w-9 rounded-full',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'md',
    },
  },
)

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}
