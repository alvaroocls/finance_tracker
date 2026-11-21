import type { SVGProps } from 'react'

export function BrandMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <rect x="3" y="13" width="4" height="8" rx="1" fill="currentColor" opacity="0.65" />
      <rect x="10" y="9" width="4" height="12" rx="1" fill="currentColor" opacity="0.85" />
      <rect x="17" y="4" width="4" height="17" rx="1" fill="currentColor" />
    </svg>
  )
}
