import type { ImgHTMLAttributes } from 'react'
import logoUrl from '../assets/duitku-logo.png'
import { cn } from '../lib/cn'

export function BrandMark({ className, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  return (
    <img
      src={logoUrl}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn('select-none object-contain', className)}
      {...props}
    />
  )
}
