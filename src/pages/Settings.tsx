import { lazy, Suspense, useEffect, useState } from 'react'
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  LogOut,
  Mail,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { GmailFilterEditor } from '../components/settings/GmailFilterEditor'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { Input } from '../components/ui/Input'
import { Label } from '../components/ui/Label'
import { PageHeader } from '../components/ui/PageHeader'
import { Select } from '../components/ui/Select'
import { useAuth } from '../context/AuthContext'
import { COLOR_THEMES, useTheme } from '../context/ThemeContext'
import { useAccounts } from '../hooks/useAccounts'
import { useCategories, useDeleteCategory } from '../hooks/useCategories'
import { useCustomPeriods, useDeleteCustomPeriod } from '../hooks/useCustomPeriods'
import {
  useIngestToken,
  useRotateIngestToken,
  useSendTestPending,
} from '../hooks/usePendingTransactions'
import { useProfile, useUpdateProfile } from '../hooks/useProfile'
import { cn } from '../lib/cn'
import { getDefaultAccountId, setDefaultAccountId } from '../lib/defaultAccount'
import { periodLabel, periodTotalDays, toCustomPaycheckPeriod } from '../lib/dates'
import {
  checkGeminiStatus,
  loadGeminiApiKey,
  saveGeminiApiKey,
} from '../lib/geminiClassify'
import {
  buildGmailAppsScript,
  DEFAULT_GMAIL_FILTER,
  hasActiveGmailFilter,
  loadGmailFilter,
  saveGmailFilter,
  type GmailFilterConfig,
} from '../lib/gmailAppsScript'
import { supabaseAnonKey, supabaseUrl } from '../lib/supabase'
import { ACCOUNT_TYPE_LABELS, type Category, type CustomPeriod, type CycleMode } from '../lib/types'

const CategoryForm = lazy(() =>
  import('../components/categories/CategoryForm').then((m) => ({ default: m.CategoryForm })),
)
const PeriodFormModal = lazy(() =>
  import('../components/periods/PeriodFormModal').then((m) => ({ default: m.PeriodFormModal })),
)

function CategoryList({
  title,
  categories,
  onEdit,
  onDelete,
  onAdd,
}: {
  title: string
  categories: Category[]
  onEdit: (category: Category) => void
  onDelete: (category: Category) => void
  onAdd: () => void
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-white/10 dark:text-slate-400">
            {categories.length}
          </span>
        </div>
        <Button variant="ghost" size="sm" onClick={onAdd}>
          <Plus className="h-3.5 w-3.5" /> Add
        </Button>
      </div>
      <div className="divide-y divide-slate-100 overflow-hidden rounded-[20px] border border-slate-900/[0.04] bg-white dark:divide-white/[0.08] dark:border-white/[0.07] dark:bg-white/[0.03]">
        {categories.length === 0 ? (
          <p className="px-3 py-4 text-xs text-slate-400">No categories yet.</p>
        ) : (
          categories.map((category) => (
            <div
              key={category.id}
              className="flex items-center gap-2.5 px-3 py-2.5 transition-colors hover:bg-slate-50/70 dark:hover:bg-white/5"
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white dark:ring-slate-900"
                style={{ backgroundColor: category.color }}
              />
              <span className="flex-1 truncate text-sm text-slate-700 dark:text-slate-200">
                {category.name}
              </span>
              <button
                type="button"
                onClick={() => onEdit(category)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
                aria-label="Edit category"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(category)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                aria-label="Delete category"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

const PAYDAY_DAYS = Array.from({ length: 28 }, (_, index) => index + 1)

export function Settings() {
  const { user, signOut } = useAuth()
  const { theme, toggleTheme, colorTheme, setColorTheme } = useTheme()
  const { data: profile } = useProfile()
  const updateProfile = useUpdateProfile()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const deleteCategory = useDeleteCategory()
  const { data: customPeriodData } = useCustomPeriods()
  const deleteCustomPeriod = useDeleteCustomPeriod()
  const { data: ingestTokenData } = useIngestToken()
  const rotateIngestToken = useRotateIngestToken()
  const sendTestPending = useSendTestPending()

  const activeAccounts = accounts.filter((account) => !account.archived)
  const [defaultAccountId, setDefaultAccountIdState] = useState(getDefaultAccountId)
  const selectedDefaultAccountId = activeAccounts.some((account) => account.id === defaultAccountId)
    ? defaultAccountId
    : ''

  const customPeriods = customPeriodData?.items ?? []
  const customPeriodsTableMissing = Boolean(customPeriodData?.tableMissing)
  const ingestToken = ingestTokenData?.token ?? null
  const pendingTablesMissing = Boolean(ingestTokenData?.tableMissing)

  const [displayName, setDisplayName] = useState('')
  const [cycleMode, setCycleMode] = useState<CycleMode>('auto')
  const [payday, setPayday] = useState('')
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null)
  const [defaultType, setDefaultType] = useState<'income' | 'expense'>('expense')
  const [periodModalOpen, setPeriodModalOpen] = useState(false)
  const [editingCustomPeriod, setEditingCustomPeriod] = useState<CustomPeriod | null>(null)
  const [deletingCustomPeriod, setDeletingCustomPeriod] = useState<CustomPeriod | null>(null)
  const [showIngestToken, setShowIngestToken] = useState(false)
  const [confirmRegenerateToken, setConfirmRegenerateToken] = useState(false)
  const [gmailFilter, setGmailFilter] = useState<GmailFilterConfig>(loadGmailFilter)
  const [geminiApiKey, setGeminiApiKey] = useState(loadGeminiApiKey)
  const [showGeminiKey, setShowGeminiKey] = useState(false)
  const [serverGeminiActive, setServerGeminiActive] = useState(false)

  useEffect(() => {
    let active = true
    void checkGeminiStatus().then((status) => {
      if (active) setServerGeminiActive(status.serverKeyConfigured)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (profile?.display_name) setDisplayName(profile.display_name)
    if (profile?.cycle_mode) setCycleMode(profile.cycle_mode)
    if (profile?.payday) setPayday(String(profile.payday))
    else if (profile) setPayday('')
  }, [profile])

  const incomeCategories = categories.filter((category) => category.type === 'income')
  const expenseCategories = categories.filter((category) => category.type === 'expense')

  const identity = profile?.display_name || user?.email || 'Account'
  const initials =
    identity
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'A'

  const handleSaveProfile = () => {
    updateProfile.mutate(
      { display_name: displayName.trim() },
      {
        onSuccess: () => toast.success('Profile updated'),
        onError: (error) => toast.error(error.message),
      },
    )
  }

  const handleSaveCycle = () => {
    const parsedPayday =
      cycleMode === 'calendar'
        ? null
        : payday
          ? Number(payday)
          : cycleMode === 'fixed_day'
            ? 25
            : null

    if (cycleMode === 'fixed_day' && !payday) {
      setPayday('25')
    }

    updateProfile.mutate(
      {
        display_name: displayName.trim() || profile?.display_name || '',
        cycle_mode: cycleMode,
        payday: parsedPayday,
      },
      {
        onSuccess: () => toast.success('Pay cycle updated'),
        onError: (error) => toast.error(error.message),
      },
    )
  }

  const openCategory = (category: Category | null, type: 'income' | 'expense') => {
    setEditingCategory(category)
    setDefaultType(type)
    setCategoryOpen(true)
  }

  const confirmDeleteCategory = () => {
    if (!deletingCategory) return
    deleteCategory.mutate(deletingCategory.id, {
      onSuccess: () => {
        toast.success('Category deleted')
        setDeletingCategory(null)
      },
      onError: (error) => toast.error(error.message),
    })
  }

  const confirmDeleteCustomPeriod = () => {
    if (!deletingCustomPeriod) return
    const hadSource = Boolean(deletingCustomPeriod.source_key)
    deleteCustomPeriod.mutate(
      {
        id: deletingCustomPeriod.id,
        start_date: deletingCustomPeriod.start_date,
        source_key: deletingCustomPeriod.source_key,
      },
      {
        onSuccess: () => {
          toast.success(hadSource ? 'Period reset to default' : 'Custom period deleted')
          setDeletingCustomPeriod(null)
        },
        onError: (error) => toast.error(error.message),
      },
    )
  }

  const setTheme = (next: 'light' | 'dark') => {
    if (theme !== next) toggleTheme()
  }

  const handleDefaultAccountChange = (nextId: string) => {
    setDefaultAccountIdState(nextId)
    setDefaultAccountId(nextId)
    const chosen = activeAccounts.find((account) => account.id === nextId)
    toast.success(
      chosen ? `Default account set to ${chosen.name}` : 'Default account reset to automatic',
    )
  }

  const copyToClipboard = async (value: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(successMessage)
    } catch {
      toast.error('Unable to copy to clipboard')
    }
  }

  const handleGenerateOrRotateToken = () => {
    rotateIngestToken.mutate(undefined, {
      onSuccess: () => {
        toast.success(ingestToken ? 'Webhook token regenerated' : 'Webhook token generated')
        setConfirmRegenerateToken(false)
      },
      onError: (error) => toast.error(error.message),
    })
  }

  const handleGmailFilterChange = (next: GmailFilterConfig) => {
    setGmailFilter(next)
    saveGmailFilter(next)
  }

  const handleResetGmailFilter = () => {
    setGmailFilter(DEFAULT_GMAIL_FILTER)
    saveGmailFilter(DEFAULT_GMAIL_FILTER)
    toast.success('Email filter reset to defaults')
  }

  const handleCopyAppsScript = () => {
    if (!ingestToken || !hasActiveGmailFilter(gmailFilter)) return
    const script = buildGmailAppsScript({
      supabaseUrl,
      supabaseAnonKey,
      ingestToken,
      filter: gmailFilter,
      geminiApiKey,
      accountNames: activeAccounts.map((account) => account.name),
    })
    void copyToClipboard(script, 'Google Apps Script copied to clipboard')
  }

  const handleGeminiKeyChange = (nextKey: string) => {
    setGeminiApiKey(nextKey)
    saveGeminiApiKey(nextKey)
  }

  const handleSendTestPending = () => {
    if (!ingestToken) return
    sendTestPending.mutate(ingestToken, {
      onSuccess: () => toast.success('Test item sent — check Transactions → Pending review'),
      onError: (error) => toast.error(error.message),
    })
  }

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Manage your profile, pay cycle, categories and appearance."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-950 font-display text-base font-bold text-white shadow-sm dark:bg-white dark:text-slate-950">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {identity}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {user?.email}
                </p>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="settings-email">Email</Label>
              <Input id="settings-email" value={user?.email ?? ''} disabled />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="settings-name">Display name</Label>
              <Input
                id="settings-name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Your name"
              />
            </div>
            <Button onClick={handleSaveProfile} disabled={updateProfile.isPending}>
              {updateProfile.isPending ? 'Saving…' : 'Save profile'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                Mode
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={cn(
                    'flex cursor-pointer items-center gap-2.5 rounded-2xl border p-3 text-left text-sm font-medium transition-all',
                    theme === 'light'
                      ? 'border-slate-950 bg-slate-950/[0.05] text-slate-950 ring-1 ring-slate-950/15 dark:border-white dark:bg-white/10 dark:text-white'
                      : 'border-slate-200/80 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5',
                  )}
                >
                  <Sun className="h-4 w-4" /> Light
                  {theme === 'light' && <Check className="ml-auto h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={cn(
                    'flex cursor-pointer items-center gap-2.5 rounded-2xl border p-3 text-left text-sm font-medium transition-all',
                    theme === 'dark'
                      ? 'border-slate-950 bg-slate-950/[0.05] text-slate-950 ring-1 ring-slate-950/15 dark:border-white dark:bg-white/10 dark:text-white'
                      : 'border-slate-200/80 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5',
                  )}
                >
                  <Moon className="h-4 w-4" /> Dark
                  {theme === 'dark' && <Check className="ml-auto h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-white/10">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                Color theme
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {COLOR_THEMES.map((option) => {
                  const active = colorTheme === option.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setColorTheme(option.id)}
                      className={cn(
                        'flex cursor-pointer items-center gap-2.5 rounded-2xl border p-2.5 text-left text-sm font-medium transition-all',
                        active
                          ? 'border-slate-950 bg-slate-950/[0.05] text-slate-950 ring-1 ring-slate-950/15 dark:border-white dark:bg-white/10 dark:text-white'
                          : 'border-slate-200/80 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 rounded-full ring-1 ring-inset ring-black/10 dark:ring-white/20"
                        style={{
                          background: `linear-gradient(135deg, ${option.from}, ${option.to})`,
                        }}
                      />
                      <span className="min-w-0 flex-1 truncate">{option.label}</span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-white/10">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Sign out</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sign out of this device.
                </p>
              </div>
              <Button variant="outline" onClick={() => signOut()}>
                <LogOut className="h-4 w-4" /> Sign out
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Transactions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="max-w-md space-y-1.5">
              <Label htmlFor="default-account">Default account</Label>
              <Select
                id="default-account"
                value={selectedDefaultAccountId}
                onChange={(event) => handleDefaultAccountChange(event.target.value)}
                disabled={activeAccounts.length === 0}
              >
                <option value="">First active account (automatic)</option>
                {activeAccounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name} ({ACCOUNT_TYPE_LABELS[account.type]})
                  </option>
                ))}
              </Select>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeAccounts.length === 0
                ? 'Add an active account in Accounts to choose a default.'
                : 'Pre-selected when adding a new transaction on this device.'}
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                Gmail auto-import
              </CardTitle>
              {(serverGeminiActive || geminiApiKey.trim()) && (
                <Badge variant="income">
                  <Sparkles className="h-3 w-3" />
                  {serverGeminiActive ? 'Server Gemini key active' : 'Gemini AI active'}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automatically detect bank and e-wallet emails via Google Apps Script and send them to{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Transactions → Pending review
              </span>{' '}
              before logging.
            </p>

            {pendingTablesMissing ? (
              <p className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-3 text-xs text-slate-500 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-400">
                Run <code>supabase/migrations/0006_pending_transactions.sql</code> in Supabase to
                enable Gmail auto-import and Pending review.
              </p>
            ) : !ingestToken ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/10 dark:bg-white/[0.02]">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Generate a personal webhook token to connect Google Apps Script to your account.
                </p>
                <Button
                  size="sm"
                  onClick={handleGenerateOrRotateToken}
                  disabled={rotateIngestToken.isPending}
                >
                  {rotateIngestToken.isPending ? 'Generating…' : 'Generate webhook token'}
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="ingest-token">Webhook token</Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[220px] flex-1">
                      <Input
                        id="ingest-token"
                        type={showIngestToken ? 'text' : 'password'}
                        value={ingestToken}
                        readOnly
                        className="pr-10 font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowIngestToken((prev) => !prev)}
                        aria-label={showIngestToken ? 'Hide token' : 'Show token'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        {showIngestToken ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void copyToClipboard(ingestToken, 'Webhook token copied')}
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy token
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setConfirmRegenerateToken(true)}
                      disabled={rotateIngestToken.isPending}
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                    </Button>
                  </div>
                </div>

                <GmailFilterEditor
                  value={gmailFilter}
                  onChange={handleGmailFilterChange}
                  onReset={handleResetGmailFilter}
                />

                <div className="space-y-1.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/10 dark:bg-white/[0.02]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="gemini-api-key" className="mb-0 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                      Gemini API key (optional)
                    </Label>
                    {serverGeminiActive && (
                      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        Server key configured in environment
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <Input
                      id="gemini-api-key"
                      type={showGeminiKey ? 'text' : 'password'}
                      value={geminiApiKey}
                      onChange={(event) => handleGeminiKeyChange(event.target.value)}
                      placeholder={
                        serverGeminiActive
                          ? 'Optional override (using server GEMINI_API_KEY by default)'
                          : 'Paste Gemini key (AQ. or AIza...) for AI classification'
                      }
                      className="pr-10 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGeminiKey((prev) => !prev)}
                      aria-label={showGeminiKey ? 'Hide Gemini API key' : 'Show Gemini API key'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showGeminiKey ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">
                    Stored in this browser for Review AI auto-classification and optionally included
                    when copying the Google Apps Script.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    onClick={handleCopyAppsScript}
                    disabled={!hasActiveGmailFilter(gmailFilter)}
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy Google Apps Script
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleSendTestPending}
                    disabled={sendTestPending.isPending}
                  >
                    <Send className="h-3.5 w-3.5" />
                    {sendTestPending.isPending ? 'Sending…' : 'Send test item'}
                  </Button>
                </div>

                <ol className="list-inside list-decimal space-y-1 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3 text-xs text-slate-600 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-300">
                  <li>
                    Open{' '}
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      script.google.com
                    </span>{' '}
                    and create a new project.
                  </li>
                  <li>
                    Click &ldquo;Copy Google Apps Script&rdquo; above and paste it into Code.gs
                    (re-copy if you update your filter).
                  </li>
                  <li>
                    Run <code className="font-mono">syncGmailTransactions</code> once to authorize
                    Gmail access.
                  </li>
                  <li>
                    Add a time-driven trigger (Triggers → Add Trigger → every 5 minutes) to sync
                    automatically.
                  </li>
                </ol>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Pay cycle</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cycle-mode">Period detection</Label>
                <Select
                  id="cycle-mode"
                  value={cycleMode}
                  onChange={(event) => {
                    const next = event.target.value as CycleMode
                    setCycleMode(next)
                    if (next === 'fixed_day' && !payday) setPayday('25')
                  }}
                >
                  <option value="auto">Auto (from Salary income)</option>
                  <option value="fixed_day">Fixed payday each month</option>
                  <option value="calendar">Calendar month (1st – end)</option>
                </Select>
              </div>

              {cycleMode !== 'calendar' && (
                <div className="space-y-1.5">
                  <Label htmlFor="cycle-payday">
                    {cycleMode === 'auto' ? 'Fallback payday (if no salary logged)' : 'Payday'}
                  </Label>
                  <Select
                    id="cycle-payday"
                    value={payday}
                    onChange={(event) => setPayday(event.target.value)}
                  >
                    {cycleMode === 'auto' && <option value="">Calendar month (default)</option>}
                    {PAYDAY_DAYS.map((day) => (
                      <option key={day} value={day}>
                        Day {day} of each month
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Used across Dashboard, Transactions, Budgets, and Reports.
              </p>
              <Button onClick={handleSaveCycle} disabled={updateProfile.isPending}>
                {updateProfile.isPending ? 'Saving…' : 'Save pay cycle'}
              </Button>
            </div>

            <div className="border-t border-slate-100 pt-4 dark:border-white/10">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                    Custom periods
                  </p>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-white/10 dark:text-slate-400">
                    {customPeriods.length}
                  </span>
                </div>
                {!customPeriodsTableMissing && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingCustomPeriod(null)
                      setPeriodModalOpen(true)
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add period
                  </Button>
                )}
              </div>

              {customPeriodsTableMissing ? (
                <p className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-3 text-xs text-slate-500 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-400">
                  Run <code>supabase/migrations/0005_custom_periods.sql</code> in Supabase to enable
                  customizing pay periods.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 overflow-hidden rounded-[20px] border border-slate-900/[0.04] bg-white dark:divide-white/[0.08] dark:border-white/[0.07] dark:bg-white/[0.03]">
                  {customPeriods.length === 0 ? (
                    <p className="px-3 py-4 text-xs text-slate-400">
                      No custom periods yet. Modify a period from any period picker or add one here.
                    </p>
                  ) : (
                    customPeriods.map((item) => {
                      const mapped = toCustomPaycheckPeriod(item)
                      const days = periodTotalDays(mapped)
                      return (
                        <div
                          key={item.id}
                          className="flex items-center gap-2.5 px-3 py-2.5 transition-colors hover:bg-slate-50/70 dark:hover:bg-white/5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                {periodLabel(mapped)}
                              </span>
                              {item.label && <Badge variant="transfer">{item.label}</Badge>}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {days} day{days === 1 ? '' : 's'}
                              {item.source_key ? ` · Overrides ${item.source_key}` : ''}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCustomPeriod(item)
                                setPeriodModalOpen(true)
                              }}
                              className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
                              aria-label="Edit custom period"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingCustomPeriod(item)}
                              className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                              aria-label={
                                item.source_key ? 'Reset period to default' : 'Delete custom period'
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Categories</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6 sm:grid-cols-2">
            <CategoryList
              title="Income"
              categories={incomeCategories}
              onEdit={(category) => openCategory(category, 'income')}
              onDelete={setDeletingCategory}
              onAdd={() => openCategory(null, 'income')}
            />
            <CategoryList
              title="Expense"
              categories={expenseCategories}
              onEdit={(category) => openCategory(category, 'expense')}
              onDelete={setDeletingCategory}
              onAdd={() => openCategory(null, 'expense')}
            />
          </CardContent>
        </Card>
      </div>

      {categoryOpen && (
        <Suspense fallback={null}>
          <CategoryForm
            open={categoryOpen}
            onClose={() => setCategoryOpen(false)}
            category={editingCategory}
            defaultType={defaultType}
          />
        </Suspense>
      )}

      <ConfirmDialog
        open={Boolean(deletingCategory)}
        onClose={() => setDeletingCategory(null)}
        onConfirm={confirmDeleteCategory}
        loading={deleteCategory.isPending}
        title={deletingCategory ? `Delete "${deletingCategory.name}"?` : 'Delete category?'}
        description="Existing transactions will keep their amounts without a category."
      />

      {periodModalOpen && (
        <Suspense fallback={null}>
          <PeriodFormModal
            open={periodModalOpen}
            onClose={() => {
              setPeriodModalOpen(false)
              setEditingCustomPeriod(null)
            }}
            period={editingCustomPeriod ? toCustomPaycheckPeriod(editingCustomPeriod) : null}
          />
        </Suspense>
      )}

      <ConfirmDialog
        open={Boolean(deletingCustomPeriod)}
        onClose={() => setDeletingCustomPeriod(null)}
        onConfirm={confirmDeleteCustomPeriod}
        loading={deleteCustomPeriod.isPending}
        title={
          deletingCustomPeriod?.source_key ? 'Reset period to default?' : 'Delete custom period?'
        }
        description={
          deletingCustomPeriod
            ? `${periodLabel(toCustomPaycheckPeriod(deletingCustomPeriod))}${deletingCustomPeriod.label ? ` (${deletingCustomPeriod.label})` : ''}`
            : undefined
        }
      />

      <ConfirmDialog
        open={confirmRegenerateToken}
        onClose={() => setConfirmRegenerateToken(false)}
        onConfirm={handleGenerateOrRotateToken}
        loading={rotateIngestToken.isPending}
        title="Regenerate webhook token?"
        confirmLabel="Regenerate"
        description="Your existing Google Apps Script will stop working until you update its INGEST_TOKEN."
      />
    </div>
  )
}
