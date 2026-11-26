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

export function formatAmountInput(
  raw: string,
  options?: { allowNegative?: boolean },
): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''

  const allowNegative = Boolean(options?.allowNegative)
  const isNegative = allowNegative && trimmed.startsWith('-')
  const unsigned = trimmed.replace(/-/g, '')
  const commaIndex = unsigned.indexOf(',')
  const hasComma = commaIndex !== -1

  const rawInt = hasComma ? unsigned.slice(0, commaIndex) : unsigned
  const intDigits = rawInt.replace(/\D/g, '')

  if (!intDigits) {
    if (hasComma) {
      const decDigits = unsigned
        .slice(commaIndex + 1)
        .replace(/\D/g, '')
        .slice(0, 2)
      return `${isNegative ? '-' : ''}0,${decDigits}`
    }
    return isNegative ? '-' : ''
  }

  const normalizedInt = intDigits.replace(/^0+(?=\d)/, '') || '0'
  const formattedInt = normalizedInt.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

  if (!hasComma) {
    return `${isNegative ? '-' : ''}${formattedInt}`
  }

  const decDigits = unsigned
    .slice(commaIndex + 1)
    .replace(/\D/g, '')
    .slice(0, 2)
  return `${isNegative ? '-' : ''}${formattedInt},${decDigits}`
}

export function formatAmountElement(
  input: HTMLInputElement,
  options?: { allowNegative?: boolean },
): string {
  const raw = input.value
  const selectionStart = input.selectionStart ?? raw.length
  const meaningfulBefore = raw.slice(0, selectionStart).replace(/[^\d,-]/g, '').length

  const formatted = formatAmountInput(raw, options)
  if (formatted !== raw) {
    input.value = formatted
    if (typeof document !== 'undefined' && document.activeElement === input) {
      let nextPos = 0
      let seen = 0
      while (nextPos < formatted.length && seen < meaningfulBefore) {
        if (/[\d,-]/.test(formatted[nextPos])) {
          seen += 1
        }
        nextPos += 1
      }
      input.setSelectionRange(nextPos, nextPos)
    }
  }
  return formatted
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
