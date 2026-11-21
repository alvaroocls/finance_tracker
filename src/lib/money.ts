const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

const idrCompactFormatter = new Intl.NumberFormat('id-ID', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

const numberFormatter = new Intl.NumberFormat('id-ID')

export function formatIDR(value: number | null | undefined): string {
  return idrFormatter.format(Number(value ?? 0))
}

export function formatCompact(value: number | null | undefined): string {
  return `Rp ${idrCompactFormatter.format(Number(value ?? 0))}`
}

export function formatNumber(value: number | null | undefined): string {
  return numberFormatter.format(Number(value ?? 0))
}

export function parseAmount(input: string | number): number {
  if (typeof input === 'number') return Number.isFinite(input) ? input : 0

  let value = input.trim().replace(/[^\d,.-]/g, '')
  if (!value) return 0

  const negative = value.startsWith('-')
  value = value.replace(/-/g, '')

  if (/^\d{1,3}(\.\d{3})+$/.test(value)) {
    value = value.replace(/\./g, '')
  } else if (value.includes(',') && value.includes('.')) {
    value = value.replace(/\./g, '').replace(',', '.')
  } else {
    value = value.replace(/,/g, '.')
    const firstDot = value.indexOf('.')
    if (firstDot !== -1) {
      value = value.slice(0, firstDot + 1) + value.slice(firstDot + 1).replace(/\./g, '')
    }
  }

  const parsed = Number.parseFloat(value)
  if (!Number.isFinite(parsed)) return 0
  return negative ? -parsed : parsed
}
