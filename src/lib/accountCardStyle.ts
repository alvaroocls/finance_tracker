import { useEffect, useState, type CSSProperties } from 'react'

export type AccountCardPreset =
  | 'gradient'
  | 'bca-xpresi'
  | 'jago-pro'
  | 'obsidian'
  | 'aurora'
  | 'custom'

export interface AccountCardStyle {
  preset: AccountCardPreset
  imageDataUrl?: string
}

export function getCardSurfaceStyle(style: AccountCardStyle, baseColor: string): CSSProperties {
  switch (style.preset) {
    case 'bca-xpresi':
      return {
        background: 'linear-gradient(135deg, #0b143b 0%, #0e1742 52%, #080e2a 100%)',
      }
    case 'jago-pro':
      return {
        background: 'linear-gradient(180deg, #1b0633 0%, #09080f 34%, #060609 100%)',
      }
    case 'obsidian':
      return {
        background: 'linear-gradient(135deg, #1a1e28 0%, #0d1017 55%, #050608 100%)',
      }
    case 'aurora':
      return {
        background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 45%, #0f4c5c 100%)',
      }
    case 'custom':
      if (style.imageDataUrl) {
        return {
          backgroundImage: `url("${style.imageDataUrl}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundColor: '#0b1020',
        }
      }
      return {
        background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
      }
    case 'gradient':
    default:
      return {
        background: `linear-gradient(135deg, ${baseColor} 0%, color-mix(in srgb, ${baseColor} 62%, #090d16) 100%)`,
      }
  }
}

export interface AccountCardPresetMeta {
  id: AccountCardPreset
  label: string
  description: string
}

export const ACCOUNT_CARD_PRESETS: AccountCardPresetMeta[] = [
  { id: 'gradient', label: 'Classic', description: 'Uses accent color' },
  { id: 'bca-xpresi', label: 'BCA Xpresi', description: 'Navy contour waves' },
  { id: 'jago-pro', label: 'Jago Pro', description: 'Obsidian violet glow' },
  { id: 'obsidian', label: 'Obsidian', description: 'Matte carbon dark' },
  { id: 'aurora', label: 'Aurora', description: 'Teal & violet mesh' },
  { id: 'custom', label: 'Custom photo', description: 'Upload your own' },
]

const VALID_PRESETS = new Set<AccountCardPreset>(ACCOUNT_CARD_PRESETS.map((p) => p.id))
const STORAGE_KEY = 'fin-account-card-styles-v1'
const CHANGE_EVENT = 'fin-account-card-style-change'

const MAX_IMAGE_FILE_BYTES = 15 * 1024 * 1024
const MAX_CANVAS_WIDTH = 720
const MAX_CANVAS_HEIGHT = 450

function readStyleMap(): Record<string, AccountCardStyle> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as Record<string, AccountCardStyle>
  } catch {
    return {}
  }
}

function writeStyleMap(map: Record<string, AccountCardStyle>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  } catch {
    throw new Error('Card image is too large to save locally. Try a smaller image.')
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function getDefaultCardPresetForAccount(accountName: string): AccountCardPreset {
  if (/\bbca\b/i.test(accountName)) return 'bca-xpresi'
  if (/\bjago\b/i.test(accountName)) return 'jago-pro'
  return 'gradient'
}

export function hasSavedAccountCardStyle(accountId: string): boolean {
  const map = readStyleMap()
  const entry = map[accountId]
  return Boolean(entry && VALID_PRESETS.has(entry.preset))
}

export function getAccountCardStyle(
  accountId: string | undefined,
  accountName: string,
): AccountCardStyle {
  const fallback: AccountCardStyle = { preset: getDefaultCardPresetForAccount(accountName) }
  if (!accountId) return fallback

  const map = readStyleMap()
  const entry = map[accountId]
  if (!entry || !VALID_PRESETS.has(entry.preset)) return fallback
  if (entry.preset === 'custom' && !entry.imageDataUrl) return fallback

  return {
    preset: entry.preset,
    imageDataUrl: entry.imageDataUrl,
  }
}

export function setAccountCardStyle(accountId: string, style: AccountCardStyle): void {
  const map = readStyleMap()
  map[accountId] =
    style.preset === 'custom' && style.imageDataUrl
      ? { preset: 'custom', imageDataUrl: style.imageDataUrl }
      : { preset: style.preset }
  writeStyleMap(map)
}

export function deleteAccountCardStyle(accountId: string): void {
  const map = readStyleMap()
  if (!(accountId in map)) return
  delete map[accountId]
  writeStyleMap(map)
}

export function useAccountCardStyleVersion(): number {
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1)
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === STORAGE_KEY) bump()
    }
    window.addEventListener(CHANGE_EVENT, bump)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(CHANGE_EVENT, bump)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  return version
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not read the selected image.'))
    img.src = src
  })
}

export async function compressCardImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select an image file (JPG, PNG, or WebP).')
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error('Image must be smaller than 15 MB.')
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await loadImageElement(objectUrl)
    const scale = Math.min(1, MAX_CANVAS_WIDTH / img.naturalWidth, MAX_CANVAS_HEIGHT / img.naturalHeight)
    const width = Math.max(1, Math.round(img.naturalWidth * scale))
    const height = Math.max(1, Math.round(img.naturalHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas is unavailable in this browser.')
    }
    ctx.drawImage(img, 0, 0, width, height)

    const webp = canvas.toDataURL('image/webp', 0.82)
    if (webp.startsWith('data:image/webp')) return webp
    return canvas.toDataURL('image/jpeg', 0.82)
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
