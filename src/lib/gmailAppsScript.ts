export const SYNCED_GMAIL_LABEL = 'duitku-synced'
const GMAIL_FILTER_STORAGE_KEY = 'duitku-gmail-filter-v1'

export interface GmailSenderPreset {
  id: string
  label: string
  domains: string[]
}

export const GMAIL_SENDER_PRESETS: GmailSenderPreset[] = [
  { id: 'bca', label: 'BCA', domains: ['bca.co.id', 'klikbca.com'] },
  { id: 'mandiri', label: 'Mandiri', domains: ['bankmandiri.co.id'] },
  { id: 'bni', label: 'BNI', domains: ['bni.co.id'] },
  { id: 'bri', label: 'BRI', domains: ['bri.co.id'] },
  { id: 'jago', label: 'Jago', domains: ['jago.com'] },
  { id: 'blu', label: 'blu', domains: ['bcadigital.co.id'] },
  { id: 'seabank', label: 'SeaBank', domains: ['seabank.co.id'] },
  { id: 'gopay', label: 'GoPay / Gojek', domains: ['gojek.com', 'gopay.co.id'] },
  { id: 'ovo', label: 'OVO', domains: ['ovo.id'] },
  { id: 'dana', label: 'DANA', domains: ['dana.id'] },
  { id: 'shopeepay', label: 'ShopeePay', domains: ['shopeepay.co.id', 'shopee.co.id'] },
  { id: 'grab', label: 'Grab', domains: ['grab.com'] },
  { id: 'tokopedia', label: 'Tokopedia', domains: ['tokopedia.com'] },
]

export type GmailFilterMatchMode = 'all' | 'any'

export interface GmailFilterConfig {
  presetIds: string[]
  customSenders: string
  subjectKeywords: string
  matchMode: GmailFilterMatchMode
  excludeKeywords: string
  requiredLabel: string
  lookbackDays: number
}

export const DEFAULT_GMAIL_FILTER: GmailFilterConfig = {
  presetIds: GMAIL_SENDER_PRESETS.map((preset) => preset.id),
  customSenders: '',
  subjectKeywords: 'transaksi, pembayaran, transfer, qris, debit, kredit, receipt, struk',
  matchMode: 'all',
  excludeKeywords: 'otp, promo, verification, kode',
  requiredLabel: '',
  lookbackDays: 7,
}

const VALID_PRESET_IDS = new Set(GMAIL_SENDER_PRESETS.map((preset) => preset.id))

function splitTerms(raw: string): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const part of raw.split(/[,;\n]/)) {
    const cleaned = part.trim().replace(/^["']+|["']+$/g, '').trim()
    if (!cleaned) continue
    const key = cleaned.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(cleaned)
  }
  return result
}

function quoteTerm(term: string): string {
  return /\s/.test(term) ? `"${term.replace(/"/g, '')}"` : term
}

function resolveSenders(filter: GmailFilterConfig): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  const selectedPresets = new Set(filter.presetIds)
  for (const preset of GMAIL_SENDER_PRESETS) {
    if (!selectedPresets.has(preset.id)) continue
    for (const domain of preset.domains) {
      const key = domain.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        result.push(domain)
      }
    }
  }
  for (const custom of splitTerms(filter.customSenders)) {
    const cleaned = custom.replace(/^from:\s*/i, '').trim()
    if (!cleaned) continue
    const key = cleaned.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      result.push(cleaned)
    }
  }
  return result
}

export function loadGmailFilter(): GmailFilterConfig {
  try {
    const raw = localStorage.getItem(GMAIL_FILTER_STORAGE_KEY)
    if (!raw) return DEFAULT_GMAIL_FILTER
    const parsed = JSON.parse(raw) as Partial<GmailFilterConfig> | null
    if (!parsed || typeof parsed !== 'object') return DEFAULT_GMAIL_FILTER

    const presetIds = Array.isArray(parsed.presetIds)
      ? parsed.presetIds.filter((id): id is string => typeof id === 'string' && VALID_PRESET_IDS.has(id))
      : DEFAULT_GMAIL_FILTER.presetIds

    const matchMode: GmailFilterMatchMode =
      parsed.matchMode === 'any' || parsed.matchMode === 'all'
        ? parsed.matchMode
        : DEFAULT_GMAIL_FILTER.matchMode

    const lookbackDays =
      typeof parsed.lookbackDays === 'number' &&
      Number.isFinite(parsed.lookbackDays) &&
      parsed.lookbackDays >= 1 &&
      parsed.lookbackDays <= 90
        ? Math.round(parsed.lookbackDays)
        : DEFAULT_GMAIL_FILTER.lookbackDays

    return {
      presetIds,
      customSenders:
        typeof parsed.customSenders === 'string'
          ? parsed.customSenders
          : DEFAULT_GMAIL_FILTER.customSenders,
      subjectKeywords:
        typeof parsed.subjectKeywords === 'string'
          ? parsed.subjectKeywords
          : DEFAULT_GMAIL_FILTER.subjectKeywords,
      matchMode,
      excludeKeywords:
        typeof parsed.excludeKeywords === 'string'
          ? parsed.excludeKeywords
          : DEFAULT_GMAIL_FILTER.excludeKeywords,
      requiredLabel:
        typeof parsed.requiredLabel === 'string'
          ? parsed.requiredLabel
          : DEFAULT_GMAIL_FILTER.requiredLabel,
      lookbackDays,
    }
  } catch {
    return DEFAULT_GMAIL_FILTER
  }
}

export function saveGmailFilter(filter: GmailFilterConfig): void {
  try {
    localStorage.setItem(GMAIL_FILTER_STORAGE_KEY, JSON.stringify(filter))
  } catch {
    // ignore storage errors
  }
}

export function hasActiveGmailFilter(filter: GmailFilterConfig): boolean {
  return (
    resolveSenders(filter).length > 0 ||
    splitTerms(filter.subjectKeywords).length > 0 ||
    filter.requiredLabel.trim().length > 0
  )
}

export function buildGmailQuery(
  filter: GmailFilterConfig,
  options: { includeSyncedExclusion?: boolean } = {},
): string {
  const includeSyncedExclusion = options.includeSyncedExclusion !== false
  const days =
    Number.isFinite(filter.lookbackDays) && filter.lookbackDays >= 1
      ? Math.round(filter.lookbackDays)
      : DEFAULT_GMAIL_FILTER.lookbackDays

  const parts: string[] = [`newer_than:${days}d`]

  if (includeSyncedExclusion) {
    parts.push(`-label:${SYNCED_GMAIL_LABEL}`)
  }

  const requiredLabel = filter.requiredLabel.trim().replace(/^label:\s*/i, '').trim()
  if (requiredLabel) {
    parts.push(`label:${quoteTerm(requiredLabel)}`)
  }

  const senders = resolveSenders(filter).map(quoteTerm)
  const subjects = splitTerms(filter.subjectKeywords)
    .map((term) => quoteTerm(term.replace(/^subject:\s*/i, '').trim()))
    .filter(Boolean)

  const fromClause =
    senders.length === 1
      ? `from:${senders[0]}`
      : senders.length > 1
        ? `from:(${senders.join(' OR ')})`
        : ''

  const subjectClause =
    subjects.length === 1
      ? `subject:${subjects[0]}`
      : subjects.length > 1
        ? `subject:(${subjects.join(' OR ')})`
        : ''

  if (fromClause && subjectClause) {
    if (filter.matchMode === 'any') {
      parts.push(`(${fromClause} OR ${subjectClause})`)
    } else {
      parts.push(fromClause, subjectClause)
    }
  } else if (fromClause) {
    parts.push(fromClause)
  } else if (subjectClause) {
    parts.push(subjectClause)
  }

  const excludes = splitTerms(filter.excludeKeywords).map(quoteTerm)
  if (excludes.length === 1) {
    parts.push(`-${excludes[0]}`)
  } else if (excludes.length > 1) {
    parts.push(`-(${excludes.join(' OR ')})`)
  }

  return parts.join(' ')
}

export function buildGmailSearchUrl(filter: GmailFilterConfig): string {
  const query = buildGmailQuery(filter, { includeSyncedExclusion: false })
  return `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(query)}`
}

export interface GmailAppsScriptConfig {
  supabaseUrl: string
  supabaseAnonKey: string
  ingestToken: string
  filter?: GmailFilterConfig
  geminiApiKey?: string
  accountNames?: string[]
}

/**
 * Builds a ready-to-paste Google Apps Script (`Code.gs`) that polls Gmail
 * for bank/e-wallet transaction notifications and sends parsed items to the
 * Supabase `ingest_pending_transaction` RPC for Pending Review.
 */
export function buildGmailAppsScript({
  supabaseUrl,
  supabaseAnonKey,
  ingestToken,
  filter = DEFAULT_GMAIL_FILTER,
  geminiApiKey = '',
  accountNames = [],
}: GmailAppsScriptConfig): string {
  const url = JSON.stringify(supabaseUrl.trim().replace(/\/+$/, ''))
  const anonKey = JSON.stringify(supabaseAnonKey.trim())
  const token = JSON.stringify(ingestToken.trim())
  const syncedLabel = JSON.stringify(SYNCED_GMAIL_LABEL)
  const gmailQuery = JSON.stringify(buildGmailQuery(filter, { includeSyncedExclusion: true }))
  const geminiKey = JSON.stringify(geminiApiKey.trim())
  const accountsJson = JSON.stringify(accountNames.slice(0, 30))

  const lookbackDays =
    Number.isFinite(filter.lookbackDays) && filter.lookbackDays >= 1
      ? Math.round(filter.lookbackDays)
      : DEFAULT_GMAIL_FILTER.lookbackDays
  const senders = resolveSenders(filter)
  const subjects = splitTerms(filter.subjectKeywords)
    .map((term) => term.replace(/^subject:\s*/i, '').trim())
    .filter(Boolean)
  const excludes = splitTerms(filter.excludeKeywords)
  const requiredLabel = filter.requiredLabel.trim().replace(/^label:\s*/i, '').trim()
  const filterConfigJson = JSON.stringify({
    lookbackDays,
    senders,
    subjects,
    matchMode: filter.matchMode,
    excludes,
    requiredLabel,
  })

  return `// Duitku — Gmail Auto-Import (Google Apps Script)
// Paste into https://script.google.com, run syncGmailTransactions once to grant
// Gmail access, then add a time-driven trigger (e.g. every 5 minutes).
// Tip: run previewFilter() anytime to log which recent emails are included or filtered out without syncing.

const SUPABASE_URL = ${url};
const SUPABASE_ANON_KEY = ${anonKey};
const INGEST_TOKEN = ${token};
const SYNCED_LABEL = ${syncedLabel};
const GEMINI_API_KEY = ${geminiKey};
const ACCOUNT_NAMES = ${accountsJson};
const LOG_FILTERED_EMAILS = true;
const FILTER_CONFIG = ${filterConfigJson};

// Generated from your Settings → Gmail auto-import filter. Already-synced threads are skipped via -label.
const GMAIL_QUERY = ${gmailQuery};

function syncGmailTransactions() {
  const label = getOrCreateLabel_(SYNCED_LABEL);
  const threads = GmailApp.search(GMAIL_QUERY, 0, 25);

  if (LOG_FILTERED_EMAILS) {
    logFilterAudit_(threads);
  }

  let syncedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < threads.length; i++) {
    const thread = threads[i];
    const messages = thread.getMessages();
    let allOk = true;

    for (let j = 0; j < messages.length; j++) {
      const msg = messages[j];
      const msgDate = formatLogDate_(msg.getDate());
      const subject = collapseText_(msg.getSubject() || '(no subject)').slice(0, 80);
      const payload = buildPayloadFromMessage_(msg);
      if (payload === null) {
        skippedCount++;
        Logger.log('[SKIPPED (AI)] ' + msgDate + ' | From: ' + collapseText_(msg.getFrom() || '') + ' | Subject: ' + subject);
        continue;
      }
      const ok = postPendingTransaction_(payload);
      if (!ok) {
        failedCount++;
        Logger.log('[FAILED] ' + msgDate + ' | From: ' + collapseText_(msg.getFrom() || '') + ' | Subject: ' + subject);
        allOk = false;
        break;
      }
      syncedCount++;
      Logger.log(
        '[SYNCED] ' +
          msgDate +
          ' | ' +
          payload.p_type +
          ' | Rp ' +
          (payload.p_amount !== null ? payload.p_amount : '?') +
          ' | ' +
          (payload.p_merchant || '-') +
          ' | Account: ' +
          (payload.p_account_hint || '-') +
          ' | Subject: ' +
          subject
      );
    }

    if (allOk) {
      thread.addLabel(label);
    }
  }

  Logger.log(
    'Sync complete — matched threads: ' +
      threads.length +
      ', synced: ' +
      syncedCount +
      ', skipped: ' +
      skippedCount +
      ', failed: ' +
      failedCount
  );
}

function previewFilter() {
  const matched = GmailApp.search(GMAIL_QUERY, 0, 25);
  logFilterAudit_(matched);
}

function logFilterAudit_(matchedThreads) {
  const matchedIds = {};
  for (let i = 0; i < matchedThreads.length; i++) {
    matchedIds[matchedThreads[i].getId()] = true;
  }

  const recentThreads = GmailApp.search('newer_than:' + FILTER_CONFIG.lookbackDays + 'd', 0, 25);
  Logger.log('Query: ' + GMAIL_QUERY);
  Logger.log(
    'Filter audit — ' +
      matchedThreads.length +
      ' matched out of ' +
      recentThreads.length +
      ' recent thread(s) (last ' +
      FILTER_CONFIG.lookbackDays +
      'd):'
  );

  for (let i = 0; i < recentThreads.length; i++) {
    const thread = recentThreads[i];
    const msgs = thread.getMessages();
    const msg = msgs[msgs.length - 1];
    if (!msg) continue;

    const when = formatLogDate_(msg.getDate());
    const from = collapseText_(msg.getFrom() || '').slice(0, 60);
    const subject = collapseText_(msg.getSubject() || '(no subject)').slice(0, 80);

    if (matchedIds[thread.getId()]) {
      Logger.log('[INCLUDED] ' + when + ' | From: ' + from + ' | Subject: ' + subject);
    } else {
      Logger.log(
        '[FILTERED] ' +
          when +
          ' | From: ' +
          from +
          ' | Subject: ' +
          subject +
          ' | Reason: ' +
          explainFilterOut_(thread, msg)
      );
    }
  }
}

function explainFilterOut_(thread, msg) {
  const reasons = [];
  const labels = thread.getLabels().map(function (l) {
    return l.getName();
  });

  if (labels.indexOf(SYNCED_LABEL) !== -1) {
    reasons.push('already labeled ' + SYNCED_LABEL);
  }
  if (FILTER_CONFIG.requiredLabel && labels.indexOf(FILTER_CONFIG.requiredLabel) === -1) {
    reasons.push('missing label ' + FILTER_CONFIG.requiredLabel);
  }

  const fromLower = String(msg.getFrom() || '').toLowerCase();
  const subjectLower = String(msg.getSubject() || '').toLowerCase();
  const haystack = (subjectLower + ' ' + String(msg.getPlainBody() || '')).toLowerCase();

  for (let i = 0; i < FILTER_CONFIG.excludes.length; i++) {
    const kw = FILTER_CONFIG.excludes[i];
    if (kw && haystack.indexOf(kw.toLowerCase()) !== -1) {
      reasons.push('excluded keyword "' + kw + '"');
    }
  }

  const hasSenders = FILTER_CONFIG.senders.length > 0;
  const hasSubjects = FILTER_CONFIG.subjects.length > 0;
  const senderOk =
    !hasSenders ||
    FILTER_CONFIG.senders.some(function (s) {
      return fromLower.indexOf(s.toLowerCase()) !== -1;
    });
  const subjectOk =
    !hasSubjects ||
    FILTER_CONFIG.subjects.some(function (s) {
      return subjectLower.indexOf(s.toLowerCase()) !== -1;
    });

  if (FILTER_CONFIG.matchMode === 'any') {
    if ((hasSenders && !senderOk) && (hasSubjects && !subjectOk)) {
      reasons.push('neither sender nor subject matched');
    } else if (hasSenders && !hasSubjects && !senderOk) {
      reasons.push('sender not in filter');
    } else if (hasSubjects && !hasSenders && !subjectOk) {
      reasons.push('subject missing keyword');
    }
  } else {
    if (hasSenders && !senderOk) {
      reasons.push('sender not in filter');
    }
    if (hasSubjects && !subjectOk) {
      reasons.push('subject missing keyword');
    }
  }

  return reasons.length > 0 ? reasons.join('; ') : 'did not match GMAIL_QUERY';
}

function formatLogDate_(date) {
  return Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
}

function testConnection() {
  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const ok = postPendingTransaction_({
    p_token: INGEST_TOKEN,
    p_external_id: 'apps-script-test-' + Date.now(),
    p_source: 'gmail',
    p_type: 'expense',
    p_amount: 45000,
    p_date: today,
    p_merchant: 'Test Coffee Shop',
    p_note: 'Test item from Google Apps Script',
    p_account_hint: 'BCA',
    p_raw_sender: 'apps-script@google.com',
    p_raw_subject: 'Test connection — Rp 45.000',
    p_raw_snippet: 'If you see this in Duitku Pending Review, your Gmail bridge works.',
  });
  Logger.log(ok ? 'Connection test succeeded!' : 'Connection test failed — check logs.');
}

function buildPayloadFromMessage_(msg) {
  const sender = msg.getFrom() || '';
  const subject = msg.getSubject() || '';
  const body = msg.getPlainBody() || '';
  const combined = subject + '\\n' + body;
  const fallbackDate = Utilities.formatDate(msg.getDate(), Session.getScriptTimeZone(), 'yyyy-MM-dd');

  const ai = classifyWithGemini_(sender, subject, body, fallbackDate);
  if (ai && ai.is_transaction === false) {
    return null;
  }

  return {
    p_token: INGEST_TOKEN,
    p_external_id: msg.getId(),
    p_source: 'gmail',
    p_type: (ai && ai.type) || detectType_(combined),
    p_amount: ai && ai.amount !== null ? ai.amount : extractAmount_(combined),
    p_date: (ai && ai.date) || fallbackDate,
    p_merchant: (ai && ai.merchant) || extractMerchant_(sender, subject, body),
    p_note: (ai && ai.note) || (subject ? subject.slice(0, 140) : null),
    p_account_hint: sanitizeAccountHint_(
      (ai && ai.account_hint) || detectAccountHint_(sender, combined)
    ),
    p_raw_sender: sender.slice(0, 160),
    p_raw_subject: subject.slice(0, 200),
    p_raw_snippet: collapseText_(body).slice(0, 240),
  };
}

function classifyWithGemini_(sender, subject, body, fallbackDate) {
  const geminiApiKey = String(GEMINI_API_KEY || '').replace(/[^\\x21-\\x7E]+/g, '');
  if (!geminiApiKey) return null;
  try {
    const endpoint =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';

    const prompt = [
      'Extract a personal finance transaction from this Indonesian bank/e-wallet email.',
      'Return ONLY valid JSON with keys: is_transaction (boolean), type ("expense"|"income"|"transfer"), amount (positive integer IDR or null), date (YYYY-MM-DD or null), merchant (string or null), note (short string <= 80 chars or null), account_hint (exact name from User accounts ONLY if explicitly the source account, otherwise null).',
      'User accounts: ' + JSON.stringify(ACCOUNT_NAMES),
      'Default date: ' + fallbackDate,
      'From: ' + sender.slice(0, 160),
      'Subject: ' + subject.slice(0, 200),
      'Body: ' + collapseText_(body).slice(0, 1800),
    ].join('\\n');

    const res = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': geminiApiKey },
      payload: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
      muteHttpExceptions: true,
    });

    if (res.getResponseCode() < 200 || res.getResponseCode() >= 300) {
      return null;
    }

    const outer = JSON.parse(res.getContentText());
    const text =
      outer &&
      outer.candidates &&
      outer.candidates[0] &&
      outer.candidates[0].content &&
      outer.candidates[0].content.parts &&
      outer.candidates[0].content.parts[0] &&
      outer.candidates[0].content.parts[0].text;
    if (!text) return null;

    const cleaned = String(text)
      .trim()
      .replace(/^\\x60{3}json\\s*/i, '')
      .replace(/^\\x60{3}\\s*/i, '')
      .replace(/\\x60{3}\\s*$/i, '');
    const parsed = JSON.parse(cleaned);
    const validType =
      parsed.type === 'income' || parsed.type === 'expense' || parsed.type === 'transfer'
        ? parsed.type
        : null;
    const amt = typeof parsed.amount === 'number' && parsed.amount > 0 ? Math.round(parsed.amount) : null;
    const validDate =
      typeof parsed.date === 'string' && /^\\d{4}-\\d{2}-\\d{2}$/.test(parsed.date)
        ? parsed.date
        : null;

    return {
      is_transaction: parsed.is_transaction !== false,
      type: validType,
      amount: amt,
      date: validDate,
      merchant: typeof parsed.merchant === 'string' ? parsed.merchant.slice(0, 80) : null,
      note: typeof parsed.note === 'string' ? parsed.note.slice(0, 120) : null,
      account_hint: typeof parsed.account_hint === 'string' ? parsed.account_hint.slice(0, 60) : null,
    };
  } catch (err) {
    Logger.log('Gemini classification fallback: ' + err);
    return null;
  }
}

function postPendingTransaction_(payload) {
  const baseUrl = String(SUPABASE_URL || '').trim().replace(/\\/+$/, '');
  const apiKey = String(SUPABASE_ANON_KEY || '').replace(/[^\\x21-\\x7E]+/g, '');
  if (!baseUrl || !apiKey) {
    Logger.log('Duitku ingest failed: missing SUPABASE_URL or SUPABASE_ANON_KEY.');
    return false;
  }

  const endpoint = baseUrl + '/rest/v1/rpc/ingest_pending_transaction';
  const headers = { apikey: apiKey };
  // Legacy JWT anon keys (3 dot-separated segments) also require Bearer Authorization; sb_publishable_ keys only use apikey.
  if (apiKey.split('.').length === 3) {
    headers.Authorization = 'Bearer ' + apiKey;
  }

  const response = UrlFetchApp.fetch(endpoint, {
    method: 'post',
    contentType: 'application/json',
    headers: headers,
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });

  const code = response.getResponseCode();
  if (code >= 200 && code < 300) {
    return true;
  }

  Logger.log('Duitku ingest failed (' + code + '): ' + response.getContentText());
  return false;
}

function getOrCreateLabel_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

function collapseText_(text) {
  return String(text || '').replace(/\\s+/g, ' ').trim();
}

function detectType_(text) {
  const lower = String(text || '').toLowerCase();
  if (/\\b(gaji|salary|payroll|uang masuk|dana masuk|kredit masuk|cashback|refund|dividen|bunga)\\b/.test(lower)) {
    return 'income';
  }
  if (/\\b(transfer ke|transfer antar|top up|top-up|topup|pindah dana|mutasi antar)\\b/.test(lower)) {
    return 'transfer';
  }
  return 'expense';
}

function escapeRegex_(value) {
  return String(value || '').replace(/[.*+?^$(){}|[\\]\\\\]/g, '\\\\$&');
}

function sanitizeAccountHint_(hint) {
  const value = String(hint || '').trim();
  if (!value) return null;
  if (!ACCOUNT_NAMES || ACCOUNT_NAMES.length === 0) return value;
  const lower = value.toLowerCase();
  const hintPattern = new RegExp('(^|[^a-z0-9])' + escapeRegex_(lower) + '($|[^a-z0-9])', 'i');
  for (let i = 0; i < ACCOUNT_NAMES.length; i++) {
    const name = String(ACCOUNT_NAMES[i] || '').trim().toLowerCase();
    if (!name) continue;
    if (name === lower) return value;
    if (lower.length >= 3 && hintPattern.test(name)) return value;
    if (name.length >= 3) {
      const namePattern = new RegExp('(^|[^a-z0-9])' + escapeRegex_(name) + '($|[^a-z0-9])', 'i');
      if (namePattern.test(lower)) return value;
    }
  }
  return null;
}

function detectAccountHint_(sender, text) {
  const senderLower = String(sender || '').toLowerCase();
  const textLower = String(text || '').toLowerCase();
  const rules = [
    [/\\b(bca|klikbca|mybca|tahapan)\\b/, 'BCA'],
    [/\\b(mandiri|livin)\\b/, 'Mandiri'],
    [/\\bbni\\b/, 'BNI'],
    [/\\b(bri|brimo)\\b/, 'BRI'],
    [/\\bjago\\b/, 'Jago'],
    [/\\b(blu|bca digital)\\b/, 'blu'],
    [/\\bseabank\\b/, 'SeaBank'],
    [/\\b(gopay|gojek)\\b/, 'GoPay'],
    [/\\bovo\\b/, 'OVO'],
    [/\\bdana\\b/, 'DANA'],
    [/\\bshopeepay\\b/, 'ShopeePay'],
  ];
  for (let i = 0; i < rules.length; i++) {
    if (rules[i][0].test(senderLower)) return sanitizeAccountHint_(rules[i][1]);
  }
  for (let i = 0; i < rules.length; i++) {
    if (rules[i][0].test(textLower)) return sanitizeAccountHint_(rules[i][1]);
  }
  return null;
}

function extractMerchant_(sender, subject, body) {
  const text = String(subject || '') + '\\n' + String(body || '');
  const match = text.match(
    /(?:merchant|toko|kepada|penerima|tujuan|di|at)\\s*[:\\-]\\s*([^\\n\\r,;]{2,60})/i
  );
  if (match && match[1]) {
    return collapseText_(match[1]).slice(0, 80);
  }
  const senderName = String(sender || '').replace(/<[^>]+>/g, '').replace(/["']/g, '').trim();
  if (senderName) return senderName.slice(0, 80);
  return subject ? collapseText_(subject).slice(0, 80) : null;
}

function extractAmount_(text) {
  const matches = String(text || '').match(/(?:rp\\.?|idr)\\s*([0-9][0-9.,]*)/gi);
  if (!matches || matches.length === 0) return null;

  for (let i = 0; i < matches.length; i++) {
    const rawNum = matches[i].replace(/^(?:rp\\.?|idr)\\s*/i, '').replace(/[.,\\-]+$/, '');
    const parsed = parseCurrencyNumber_(rawNum);
    if (parsed !== null && parsed > 0) {
      return parsed;
    }
  }
  return null;
}

function parseCurrencyNumber_(raw) {
  if (!raw) return null;
  let s = String(raw).trim();

  // Strip trailing ,00 or .00 decimal cents when preceded by the opposite separator or 1-2 digits
  if (/,[0-9]{1,2}$/.test(s) && s.indexOf('.') !== -1) {
    s = s.replace(/,[0-9]{1,2}$/, '');
  } else if (/\\.[0-9]{1,2}$/.test(s) && s.indexOf(',') !== -1) {
    s = s.replace(/\\.[0-9]{1,2}$/, '');
  } else if (/,[0-9]{2}$/.test(s) && !/,[0-9]{3}/.test(s)) {
    s = s.replace(/,[0-9]{2}$/, '');
  }

  const digits = s.replace(/[^0-9]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) ? n : null;
}
`
}
