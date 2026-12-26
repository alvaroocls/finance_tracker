import { useId } from 'react'
import { ImagePlus } from 'lucide-react'
import { cn } from '../../lib/cn'
import {
  getCardSurfaceStyle,
  type AccountCardPreset,
  type AccountCardStyle,
} from '../../lib/accountCardStyle'

export function EmvChip({ tone = 'gold' }: { tone?: 'silver' | 'gold' }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'h-7 w-9 rounded-md border shadow-inner',
        tone === 'silver'
          ? 'border-white/40 bg-gradient-to-br from-slate-100/95 via-slate-300/90 to-slate-400/85'
          : 'border-white/30 bg-gradient-to-br from-amber-100/90 via-slate-200/85 to-slate-400/80',
      )}
    >
      <div className="grid h-full w-full grid-cols-3 gap-px p-1 opacity-45">
        <div className="rounded-[1px] border border-slate-700/60" />
        <div className="rounded-[1px] border border-slate-700/60" />
        <div className="rounded-[1px] border border-slate-700/60" />
      </div>
    </div>
  )
}

const BCA_WAVE_COUNT = 16

function BcaXpresiBackground() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const glowId = `${uid}-bca-glow`
  const waveId = `${uid}-bca-wave`

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 200"
      className="pointer-events-none absolute inset-0 h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <radialGradient id={glowId} cx="20%" cy="48%" r="60%">
          <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.28" />
          <stop offset="55%" stopColor="#1d4ed8" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#0b143b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={waveId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="45%" stopColor="#06b6d4" />
          <stop offset="78%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
      </defs>

      <rect width="360" height="200" fill={`url(#${glowId})`} />

      <g fill="none" stroke={`url(#${waveId})`} strokeLinecap="round">
        {Array.from({ length: BCA_WAVE_COUNT }, (_, i) => {
          const t = i / (BCA_WAVE_COUNT - 1)
          const startX = -32 + i * 3.5
          const startY = 18 - i * 4.5
          const cp1x = 46 + i * 11.2
          const cp1y = 32 + i * 1.4
          const cp2x = 68 + i * 10.6
          const cp2y = 148 + i * 4.5
          const endX = -22 + i * 9.8
          const endY = 228 + i * 2.2
          const strokeOpacity = 0.24 + (1 - Math.abs(t - 0.35)) * 0.56
          const strokeWidth = 1.15 + (1 - t) * 0.9

          return (
            <path
              key={i}
              d={`M ${startX} ${startY} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${endX} ${endY}`}
              strokeWidth={strokeWidth}
              strokeOpacity={strokeOpacity}
            />
          )
        })}
      </g>

      <g fill="none" stroke="#38bdf8" strokeOpacity="0.16" strokeWidth="1">
        <path d="M -25 -10 C 120 12, 162 128, 132 215" />
        <path d="M -10 -15 C 145 10, 188 124, 158 218" />
      </g>
    </svg>
  )
}

function JagoProBackground() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const horizonGlowId = `${uid}-jago-horizon`
  const amberLineId = `${uid}-jago-amber`
  const dotGlowId = `${uid}-jago-dots`

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 200"
      className="pointer-events-none absolute inset-0 h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <radialGradient id={horizonGlowId} cx="50%" cy="-12%" rx="68%" ry="46%">
          <stop offset="0%" stopColor="#9333ea" stopOpacity="0.72" />
          <stop offset="38%" stopColor="#6d28d9" stopOpacity="0.48" />
          <stop offset="72%" stopColor="#3b0764" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#060609" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={amberLineId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#f59e0b" stopOpacity="0" />
          <stop offset="28%" stopColor="#f59e0b" stopOpacity="0.48" />
          <stop offset="50%" stopColor="#fde68a" stopOpacity="0.88" />
          <stop offset="72%" stopColor="#f59e0b" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={dotGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#7c3aed" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="360" height="200" fill={`url(#${horizonGlowId})`} />

      {/* Subtle amber horizon ribbon dissolving into obsidian */}
      <path
        d="M -10 26 Q 180 62 370 26"
        fill="none"
        stroke={`url(#${amberLineId})`}
        strokeWidth="6"
        strokeOpacity="0.3"
      />
      <path
        d="M -10 26 Q 180 62 370 26"
        fill="none"
        stroke={`url(#${amberLineId})`}
        strokeWidth="1.4"
      />

      {/* Soft dark-glass 3-dot geometric watermark */}
      <g opacity="0.2">
        <circle cx="192" cy="132" r="26" fill={`url(#${dotGlowId})`} />
        <circle cx="176" cy="126" r="6" fill="#a78bfa" />
        <circle cx="198" cy="116" r="5" fill="#fbbf24" fillOpacity="0.7" />
        <circle cx="206" cy="138" r="6" fill="#7c3aed" />
      </g>
    </svg>
  )
}

function ObsidianBackground() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const sheenId = `${uid}-obs-sheen`
  const specId = `${uid}-obs-spec`

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 200"
      className="pointer-events-none absolute inset-0 h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id={sheenId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.1" />
          <stop offset="42%" stopColor="#94a3b8" stopOpacity="0.03" />
          <stop offset="56%" stopColor="#ffffff" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={specId} cx="16%" cy="14%" r="55%">
          <stop offset="0%" stopColor="#e2e8f0" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="360" height="200" fill={`url(#${specId})`} />
      <rect width="360" height="200" fill={`url(#${sheenId})`} />
      <g stroke="#ffffff" strokeOpacity="0.045" strokeWidth="1">
        {Array.from({ length: 10 }, (_, i) => (
          <line key={i} x1={-40 + i * 48} y1="210" x2={90 + i * 48} y2="-10" />
        ))}
      </g>
    </svg>
  )
}

function AuroraBackground() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const cyanId = `${uid}-aur-cyan`
  const indigoId = `${uid}-aur-indigo`
  const fuchsiaId = `${uid}-aur-fuchsia`

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 200"
      className="pointer-events-none absolute inset-0 h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <radialGradient id={cyanId} cx="82%" cy="22%" r="52%">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={indigoId} cx="18%" cy="76%" r="58%">
          <stop offset="0%" stopColor="#6366f1" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={fuchsiaId} cx="52%" cy="48%" r="44%">
          <stop offset="0%" stopColor="#c084fc" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#c084fc" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="360" height="200" fill={`url(#${indigoId})`} />
      <rect width="360" height="200" fill={`url(#${cyanId})`} />
      <rect width="360" height="200" fill={`url(#${fuchsiaId})`} />
    </svg>
  )
}

export function AccountCardBackground({ style }: { style: AccountCardStyle }) {
  switch (style.preset) {
    case 'bca-xpresi':
      return <BcaXpresiBackground />
    case 'jago-pro':
      return <JagoProBackground />
    case 'obsidian':
      return <ObsidianBackground />
    case 'aurora':
      return <AuroraBackground />
    case 'custom':
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/55 via-slate-950/15 to-slate-950/70"
        />
      )
    case 'gradient':
    default:
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 360 200"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
          preserveAspectRatio="none"
        >
          <path
            d="M-30 155 C 70 40, 210 210, 390 45"
            fill="none"
            stroke="white"
            strokeWidth="44"
            strokeLinecap="round"
          />
          <circle cx="315" cy="165" r="78" fill="white" fillOpacity="0.14" />
        </svg>
      )
  }
}

export function AccountCardMiddleMarks({ preset }: { preset: AccountCardPreset }) {
  if (preset === 'bca-xpresi') {
    return (
      <div aria-hidden="true" className="flex shrink-0 items-center gap-2.5 text-white">
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 text-white/80"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M6.5 9.2a4.8 4.8 0 0 1 0 5.6" />
          <path d="M10.2 6.8a8.5 8.5 0 0 1 0 10.4" />
          <path d="M14 4.5a12.2 12.2 0 0 1 0 15" />
        </svg>
        <div className="relative h-6 w-4 shrink-0">
          <span className="absolute left-0.5 top-0 h-3.5 w-3.5 rounded-full bg-amber-400/95" />
          <span className="absolute bottom-0 left-0.5 h-3.5 w-3.5 rounded-full bg-rose-500/90" />
        </div>
        <div className="leading-none">
          <p className="text-[13px] font-semibold tracking-tight text-white/95">Xpresi</p>
          <p className="text-[9px] font-medium tracking-wider text-cyan-200/85">debit</p>
        </div>
      </div>
    )
  }

  if (preset === 'jago-pro') {
    return (
      <div aria-hidden="true" className="flex shrink-0 items-center gap-2">
        <span className="rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-amber-200/95 ring-1 ring-amber-200/25">
          Pro
        </span>
        <span className="text-[15px] font-black italic tracking-tight text-white/90">VISA</span>
      </div>
    )
  }

  return null
}

export function AccountCardSwatch({
  preset,
  baseColor,
  imageDataUrl,
}: {
  preset: AccountCardPreset
  baseColor: string
  imageDataUrl?: string
}) {
  const style: AccountCardStyle = { preset, imageDataUrl }

  return (
    <div
      style={getCardSurfaceStyle(style, baseColor)}
      className="relative flex h-11 w-full items-center justify-center overflow-hidden rounded-xl ring-1 ring-inset ring-white/20"
    >
      <AccountCardBackground style={style} />
      {preset === 'custom' && !imageDataUrl && (
        <ImagePlus className="relative h-4 w-4 text-white/80" />
      )}
    </div>
  )
}
