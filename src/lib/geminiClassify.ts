import type { Account, Category, PendingTransaction, TransactionType } from './types'

const PENDING_CATEGORY_RULES: Array<{ pattern: RegExp; categoryPattern: RegExp }> = [
  { pattern: /kopi|coffee|cafe|resto|makan|food|gofood|grabfood|warteg|bakmi|ramen|starbucks|kenangan|fore/i, categoryPattern: /food|dining|makan/i },
  { pattern: /goride|gocar|gojek|grab|bluebird|taxi|ojol|bensin|pertamina|shell|spbu|parkir|tol|kai|commuter|mrt|transjakarta/i, categoryPattern: /transport|fuel|bensin|ojol/i },
  { pattern: /listrik|pln|pdam|indihome|biznet|telkomsel|xl|indosat|wifi|internet|pulsa|paket data|tagihan|bill|bpjs/i, categoryPattern: /bill|utilit|tagihan/i },
  { pattern: /alfamart|indomaret|superindo|hypermart|ranch|transmart|grocer|mart|pasar/i, categoryPattern: /grocer|mart|belanja|shop/i },
  { pattern: /tokopedia|shopee|lazada|blibli|zalora|uniqlo|mall/i, categoryPattern: /shop|belanja|cloth/i },
  { pattern: /netflix|spotify|youtube|bioskop|cgv|xxi|cinema|steam|game|hiburan/i, categoryPattern: /entertain|hiburan/i },
  { pattern: /apotek|kimia farma|halodoc|klinik|rs |hospital|dokter|health/i, categoryPattern: /health|kesehatan|medic/i },
  { pattern: /gaji|salary|payroll/i, categoryPattern: /salary|gaji/i },
]

export function matchPendingAccount(hint: string | null | undefined, accounts: Account[]): string {
  const normalized = hint?.trim().toLowerCase()
  if (!normalized) return ''
  const exact = accounts.find((acc) => acc.name.toLowerCase() === normalized)
  if (exact) return exact.id
  const partial = accounts.find(
    (acc) =>
      acc.name.toLowerCase().includes(normalized) || normalized.includes(acc.name.toLowerCase()),
  )
  return partial?.id ?? ''
}

export function matchPendingCategory(
  pending: PendingTransaction | null | undefined,
  categories: Category[],
): string {
  if (!pending || pending.type === 'transfer') return ''
  const haystack = [pending.merchant, pending.note, pending.raw_subject, pending.raw_snippet]
    .filter(Boolean)
    .join(' ')
  if (!haystack) return ''
  const sameType = categories.filter((c) => c.type === pending.type)
  for (const rule of PENDING_CATEGORY_RULES) {
    if (!rule.pattern.test(haystack)) continue
    const match = sameType.find((c) => rule.categoryPattern.test(c.name))
    if (match) return match.id
  }
  return ''
}

const GEMINI_KEY_STORAGE_KEY = 'duitku-gemini-api-key'

export interface GeminiClassificationResult {
  type: TransactionType
  amount: number | null
  date: string | null
  account_id: string | null
  transfer_account_id: string | null
  category_id: string | null
  note: string | null
  confidence: 'high' | 'medium' | 'low'
  reason: string | null
}

export function loadGeminiApiKey(): string {
  try {
    return localStorage.getItem(GEMINI_KEY_STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveGeminiApiKey(key: string): void {
  try {
    const trimmed = key.trim()
    if (trimmed) {
      localStorage.setItem(GEMINI_KEY_STORAGE_KEY, trimmed)
    } else {
      localStorage.removeItem(GEMINI_KEY_STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

export async function checkGeminiStatus(): Promise<{
  proxyAvailable: boolean
  serverKeyConfigured: boolean
}> {
  try {
    const res = await fetch('/api/classify-transaction', { method: 'GET' })
    if (!res.ok) {
      return { proxyAvailable: false, serverKeyConfigured: false }
    }
    const contentType = res.headers.get('content-type') ?? ''
    if (!contentType.includes('application/json')) {
      return { proxyAvailable: false, serverKeyConfigured: false }
    }
    const data = (await res.json()) as { configured?: unknown }
    return {
      proxyAvailable: true,
      serverKeyConfigured: Boolean(data.configured),
    }
  } catch {
    return { proxyAvailable: false, serverKeyConfigured: false }
  }
}

function buildClassificationPrompt(
  pending: PendingTransaction,
  accounts: Account[],
  categories: Category[],
): string {
  const accountList = accounts.map((acc) => ({
    id: acc.id,
    name: acc.name,
    type: acc.type,
  }))
  const categoryList = categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    type: cat.type,
  }))

  const emailData = {
    source: pending.source,
    initial_type: pending.type,
    amount: pending.amount,
    date: pending.date,
    merchant: pending.merchant,
    note: pending.note,
    account_hint: pending.account_hint,
    raw_sender: pending.raw_sender,
    raw_subject: pending.raw_subject,
    raw_snippet: pending.raw_snippet,
  }

  return [
    'You classify Indonesian personal finance bank/e-wallet email notifications into a structured transaction JSON object.',
    'Rules:',
    '1. Only pick account_id, transfer_account_id, and category_id from the provided lists (or null if unsure).',
    '2. type must be "expense", "income", or "transfer".',
    '3. If type is "transfer", category_id MUST be null; if type is "expense" or "income", transfer_account_id MUST be null and category_id must match that type.',
    '4. amount must be a positive number in IDR (no decimals unless needed), or null if unknown.',
    '5. date must be YYYY-MM-DD, or null if unknown.',
    '6. note must be concise (merchant + short context, max 80 chars).',
    '7. Return ONLY valid JSON with keys: type, amount, date, account_id, transfer_account_id, category_id, note, confidence ("high"|"medium"|"low"), reason (short 1-sentence explanation).',
    '',
    `Accounts: ${JSON.stringify(accountList)}`,
    `Categories: ${JSON.stringify(categoryList)}`,
    `Email: ${JSON.stringify(emailData)}`,
  ].join('\n')
}

function parseModelJson(rawText: string): Record<string, unknown> {
  const stripped = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim()
  const parsed: unknown = JSON.parse(stripped)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Unexpected Gemini response format')
  }
  return parsed as Record<string, unknown>
}

function validateClassification(
  raw: Record<string, unknown>,
  accounts: Account[],
  categories: Category[],
  fallbackType: TransactionType,
): GeminiClassificationResult {
  const rawType = raw.type
  const type: TransactionType =
    rawType === 'income' || rawType === 'expense' || rawType === 'transfer' ? rawType : fallbackType

  const rawAmount = typeof raw.amount === 'number' ? raw.amount : Number(raw.amount)
  const amount = Number.isFinite(rawAmount) && rawAmount > 0 ? Math.round(rawAmount) : null

  const rawDate = typeof raw.date === 'string' ? raw.date.trim() : ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null

  const accountIds = new Set(accounts.map((acc) => acc.id))
  const rawAccountId = typeof raw.account_id === 'string' ? raw.account_id.trim() : ''
  const account_id = accountIds.has(rawAccountId) ? rawAccountId : null

  const rawTransferId =
    typeof raw.transfer_account_id === 'string' ? raw.transfer_account_id.trim() : ''
  const transfer_account_id =
    type === 'transfer' && accountIds.has(rawTransferId) && rawTransferId !== account_id
      ? rawTransferId
      : null

  const rawCategoryId = typeof raw.category_id === 'string' ? raw.category_id.trim() : ''
  const matchedCategory = categories.find(
    (cat) => cat.id === rawCategoryId && cat.type === type,
  )
  const category_id = type === 'transfer' ? null : (matchedCategory?.id ?? null)

  const rawNote = typeof raw.note === 'string' ? raw.note.trim() : ''
  const note = rawNote ? rawNote.slice(0, 120) : null

  const rawConf = raw.confidence
  const confidence: 'high' | 'medium' | 'low' =
    rawConf === 'high' || rawConf === 'medium' || rawConf === 'low' ? rawConf : 'medium'

  const rawReason = typeof raw.reason === 'string' ? raw.reason.trim() : ''
  const reason = rawReason ? rawReason.slice(0, 160) : null

  return {
    type,
    amount,
    date,
    account_id,
    transfer_account_id,
    category_id,
    note,
    confidence,
    reason,
  }
}

async function callDirectAiStudio(
  apiKey: string,
  prompt: string,
  signal?: AbortSignal,
): Promise<string> {
  const endpoint =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent'
  const res = await fetch(endpoint, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
  })

  if (!res.ok) {
    const detail = await res.text()
    throw new Error(detail.slice(0, 200) || `Gemini returned HTTP ${res.status}`)
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  }
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
  if (!text) throw new Error('Empty response from Gemini')
  return text
}

export async function classifyPendingTransaction({
  pending,
  accounts,
  categories,
  signal,
}: {
  pending: PendingTransaction
  accounts: Account[]
  categories: Category[]
  signal?: AbortSignal
}): Promise<GeminiClassificationResult> {
  const prompt = buildClassificationPrompt(pending, accounts, categories)
  const localKey = loadGeminiApiKey().trim()

  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (localKey) {
    headers['x-gemini-api-key'] = localKey
  }

  const res = await fetch('/api/classify-transaction', {
    method: 'POST',
    signal,
    headers,
    body: JSON.stringify({ prompt }),
  })

  let modelText = ''
  if (res.status === 404) {
    if (localKey) {
      modelText = await callDirectAiStudio(localKey, prompt, signal)
    } else {
      throw new Error('Classification proxy (/api/classify-transaction) is unavailable.')
    }
  } else {
    const contentType = res.headers.get('content-type') ?? ''
    if (!contentType.includes('application/json')) {
      if (localKey) {
        modelText = await callDirectAiStudio(localKey, prompt, signal)
      } else {
        throw new Error('Classification proxy returned a non-JSON response.')
      }
    } else {
      const payload = (await res.json()) as { text?: unknown; error?: unknown }
      if (!res.ok) {
        const msg = typeof payload.error === 'string' ? payload.error : `HTTP ${res.status}`
        throw new Error(msg)
      }
      modelText = typeof payload.text === 'string' ? payload.text : ''
    }
  }

  if (!modelText) {
    throw new Error('Empty classification result')
  }

  const parsed = parseModelJson(modelText)
  return validateClassification(parsed, accounts, categories, pending.type)
}
