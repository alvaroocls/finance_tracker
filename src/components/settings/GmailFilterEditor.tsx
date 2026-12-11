import { ExternalLink, Filter, RotateCcw } from 'lucide-react'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Label } from '../ui/Label'
import { Select } from '../ui/Select'
import { cn } from '../../lib/cn'
import {
  buildGmailQuery,
  buildGmailSearchUrl,
  GMAIL_SENDER_PRESETS,
  hasActiveGmailFilter,
  type GmailFilterConfig,
  type GmailFilterMatchMode,
} from '../../lib/gmailAppsScript'

interface GmailFilterEditorProps {
  value: GmailFilterConfig
  onChange: (next: GmailFilterConfig) => void
  onReset: () => void
}

const LOOKBACK_OPTIONS = [1, 3, 7, 14, 30]

export function GmailFilterEditor({ value, onChange, onReset }: GmailFilterEditorProps) {
  const selectedPresetSet = new Set(value.presetIds)
  const hasSenders = value.presetIds.length > 0 || value.customSenders.trim().length > 0
  const hasSubjects = value.subjectKeywords.trim().length > 0
  const filterActive = hasActiveGmailFilter(value)
  const queryPreview = buildGmailQuery(value, { includeSyncedExclusion: true })

  const togglePreset = (id: string) => {
    const nextIds = selectedPresetSet.has(id)
      ? value.presetIds.filter((item) => item !== id)
      : [...value.presetIds, id]
    onChange({ ...value, presetIds: nextIds })
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/10 dark:bg-white/[0.02]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Filter className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Email filter
          </p>
        </div>
        <Button type="button" size="sm" variant="ghost" onClick={onReset}>
          <RotateCcw className="h-3.5 w-3.5" /> Reset defaults
        </Button>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label className="mb-0">Banks &amp; e-wallets</Label>
          <div className="flex items-center gap-2 text-[11px] font-medium">
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...value,
                  presetIds: GMAIL_SENDER_PRESETS.map((preset) => preset.id),
                })
              }
              className="cursor-pointer text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              Select all
            </button>
            <span className="text-slate-300 dark:text-white/20">·</span>
            <button
              type="button"
              onClick={() => onChange({ ...value, presetIds: [] })}
              className="cursor-pointer text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              Clear
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {GMAIL_SENDER_PRESETS.map((preset) => {
            const active = selectedPresetSet.has(preset.id)
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => togglePreset(preset.id)}
                className={cn(
                  'cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'border-slate-950 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                    : 'border-slate-200/90 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/10',
                )}
              >
                {preset.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="gmail-custom-senders">Additional senders</Label>
          <Input
            id="gmail-custom-senders"
            value={value.customSenders}
            onChange={(event) => onChange({ ...value, customSenders: event.target.value })}
            placeholder="e.g. alerts@bank.com, jenius.com"
          />
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            Comma-separated email addresses or domains.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="gmail-subject-keywords">Subject keywords</Label>
          <Input
            id="gmail-subject-keywords"
            value={value.subjectKeywords}
            onChange={(event) => onChange({ ...value, subjectKeywords: event.target.value })}
            placeholder="e.g. transaksi, qris, receipt"
          />
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            Comma-separated words or phrases to match in email subjects.
          </p>
        </div>
      </div>

      {hasSenders && hasSubjects && (
        <div className="max-w-sm space-y-1.5">
          <Label htmlFor="gmail-match-mode">Match rule</Label>
          <Select
            id="gmail-match-mode"
            value={value.matchMode}
            onChange={(event) =>
              onChange({ ...value, matchMode: event.target.value as GmailFilterMatchMode })
            }
          >
            <option value="all">Sender AND subject (recommended)</option>
            <option value="any">Sender OR subject (broader)</option>
          </Select>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="gmail-exclude-keywords">Exclude keywords</Label>
          <Input
            id="gmail-exclude-keywords"
            value={value.excludeKeywords}
            onChange={(event) => onChange({ ...value, excludeKeywords: event.target.value })}
            placeholder="e.g. otp, promo, kode"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="gmail-required-label">Only from Gmail label (optional)</Label>
          <Input
            id="gmail-required-label"
            value={value.requiredLabel}
            onChange={(event) => onChange({ ...value, requiredLabel: event.target.value })}
            placeholder="e.g. finance/receipts"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="gmail-lookback-days">Lookback window</Label>
          <Select
            id="gmail-lookback-days"
            value={String(value.lookbackDays)}
            onChange={(event) =>
              onChange({ ...value, lookbackDays: Number(event.target.value) || 7 })
            }
          >
            {LOOKBACK_OPTIONS.map((days) => (
              <option key={days} value={days}>
                Last {days} {days === 1 ? 'day' : 'days'}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="space-y-1.5 border-t border-slate-200/70 pt-3 dark:border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
            Gmail query preview
          </p>
          {filterActive && (
            <a
              href={buildGmailSearchUrl(value)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              Test in Gmail <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
        {filterActive ? (
          <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-xl border border-slate-200/80 bg-white px-3 py-2 font-mono text-[11px] text-slate-700 dark:border-white/10 dark:bg-[#0f121a] dark:text-slate-300">
            {queryPreview}
          </pre>
        ) : (
          <p className="rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
            Select at least one sender, subject keyword, or Gmail label so the script does not scan
            unrelated emails.
          </p>
        )}
      </div>
    </div>
  )
}
