import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  description?: string
  action?: ReactNode
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="font-display text-[30px] font-extrabold leading-none tracking-[-0.03em] text-slate-950 dark:text-white sm:text-[34px]">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 text-[13px] font-medium text-slate-500 dark:text-slate-400">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  )
}
