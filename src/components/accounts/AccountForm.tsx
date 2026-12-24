import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Banknote, CreditCard, Landmark, Smartphone, Upload, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Label } from '../ui/Label'
import { Modal } from '../ui/Modal'
import { Select } from '../ui/Select'
import {
  AccountCardBackground,
  AccountCardMiddleMarks,
  AccountCardSwatch,
  EmvChip,
} from './AccountCardArtwork'
import { useSaveAccount } from '../../hooks/useAccounts'
import {
  ACCOUNT_CARD_PRESETS,
  compressCardImage,
  getAccountCardStyle,
  getCardSurfaceStyle,
  getDefaultCardPresetForAccount,
  hasSavedAccountCardStyle,
  setAccountCardStyle,
  type AccountCardPreset,
  type AccountCardStyle,
} from '../../lib/accountCardStyle'
import { cn } from '../../lib/cn'
import { formatAmountElement, formatIDR, formatNumber, parseAmount } from '../../lib/money'
import { ACCOUNT_TYPE_LABELS, type Account, type AccountType } from '../../lib/types'

const schema = z.object({
  name: z.string().min(1, 'Enter an account name'),
  type: z.enum(['cash', 'bank', 'ewallet', 'credit_card']),
  opening_balance: z.string(),
  color: z.string(),
})

type FormValues = z.infer<typeof schema>

const EMPTY_VALUES: FormValues = {
  name: '',
  type: 'cash',
  opening_balance: '0',
  color: '#3b82f6',
}

const ACCOUNT_ICONS: Record<AccountType, LucideIcon> = {
  cash: Banknote,
  bank: Landmark,
  ewallet: Smartphone,
  credit_card: CreditCard,
}

interface AccountFormProps {
  open: boolean
  onClose: () => void
  account?: Account | null
}

export function AccountForm({ open, onClose, account }: AccountFormProps) {
  const save = useSaveAccount()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [cardStyle, setCardStyle] = useState<AccountCardStyle>({ preset: 'gradient' })
  const [manualPresetTouched, setManualPresetTouched] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES })

  const watchedName = watch('name')
  const watchedType = watch('type')
  const watchedColor = watch('color') || '#3b82f6'
  const watchedOpeningBalance = watch('opening_balance')

  useEffect(() => {
    if (!open) return
    if (account) {
      reset({
        name: account.name,
        type: account.type,
        opening_balance: formatNumber(Number(account.opening_balance)),
        color: account.color,
      })
      setCardStyle(getAccountCardStyle(account.id, account.name))
      setManualPresetTouched(hasSavedAccountCardStyle(account.id))
    } else {
      reset(EMPTY_VALUES)
      setCardStyle({ preset: 'gradient' })
      setManualPresetTouched(false)
    }
    setUploadingImage(false)
  }, [open, account, reset])

  useEffect(() => {
    if (!open || manualPresetTouched) return
    setCardStyle((current) => {
      if (current.preset === 'custom') return current
      const nextPreset = getDefaultCardPresetForAccount(watchedName ?? '')
      if (current.preset === nextPreset) return current
      return { ...current, preset: nextPreset }
    })
  }, [open, manualPresetTouched, watchedName])

  const openingBalanceField = register('opening_balance')

  const handleSelectPreset = (preset: AccountCardPreset) => {
    setManualPresetTouched(true)
    setCardStyle((current) => ({
      preset,
      imageDataUrl: current.imageDataUrl,
    }))
  }

  const handleImageUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setUploadingImage(true)
    try {
      const dataUrl = await compressCardImage(file)
      setManualPresetTouched(true)
      setCardStyle({ preset: 'custom', imageDataUrl: dataUrl })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load image')
    } finally {
      setUploadingImage(false)
    }
  }

  const handleRemoveImage = () => {
    setCardStyle((current) => ({ ...current, imageDataUrl: undefined }))
  }

  const onSubmit = handleSubmit((values) => {
    if (cardStyle.preset === 'custom' && !cardStyle.imageDataUrl) {
      toast.error('Please upload a card photo or pick another card design')
      return
    }

    save.mutate(
      {
        id: account?.id,
        name: values.name.trim(),
        type: values.type,
        opening_balance: parseAmount(values.opening_balance),
        color: values.color,
        archived: account?.archived ?? false,
      },
      {
        onSuccess: (savedId) => {
          try {
            setAccountCardStyle(savedId, cardStyle)
          } catch (error) {
            toast.error(
              error instanceof Error ? error.message : 'Could not save card design locally',
            )
          }
          toast.success(account ? 'Account updated' : 'Account created')
          onClose()
        },
        onError: (error) => toast.error(error.message),
      },
    )
  })

  const PreviewIcon = ACCOUNT_ICONS[watchedType]
  const showEmv =
    watchedType === 'bank' ||
    watchedType === 'credit_card' ||
    cardStyle.preset === 'bca-xpresi' ||
    cardStyle.preset === 'jago-pro'
  const chipTone =
    cardStyle.preset === 'bca-xpresi' ||
    cardStyle.preset === 'jago-pro' ||
    cardStyle.preset === 'obsidian'
      ? 'silver'
      : 'gold'
  const previewOpening = parseAmount(watchedOpeningBalance || '0')

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={account ? 'Edit account' : 'Add account'}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="account-form" disabled={save.isPending || uploadingImage}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <form id="account-form" onSubmit={onSubmit} className="space-y-4">
        <div
          style={getCardSurfaceStyle(cardStyle, watchedColor)}
          className="relative flex min-h-[152px] flex-col justify-between overflow-hidden rounded-[20px] p-4 text-white shadow-lg ring-1 ring-inset ring-white/20"
        >
          <AccountCardBackground style={cardStyle} />

          <div className="relative flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/18 ring-1 ring-white/20">
                <PreviewIcon className="h-4 w-4 text-white" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold leading-tight tracking-tight text-white">
                  {watchedName?.trim() || 'Account name'}
                </p>
                <p className="text-[11px] font-medium text-white/75">
                  {ACCOUNT_TYPE_LABELS[watchedType]}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-black/45 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white/85 ring-1 ring-white/15">
              Preview
            </span>
          </div>

          <div className="relative my-2 flex items-center justify-between gap-2">
            {showEmv ? <EmvChip tone={chipTone} /> : <span />}
            <AccountCardMiddleMarks preset={cardStyle.preset} />
          </div>

          <div className="relative flex items-end justify-between">
            <p className="text-[11px] font-medium text-white/80">
              Opening:{' '}
              <span className="num font-semibold text-white">
                {formatIDR(Number.isFinite(previewOpening) ? previewOpening : 0)}
              </span>
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Card design</Label>
          <div className="grid grid-cols-3 gap-2">
            {ACCOUNT_CARD_PRESETS.map((preset) => {
              const active = cardStyle.preset === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset.id)}
                  aria-pressed={active}
                  className={cn(
                    'group cursor-pointer rounded-2xl border p-1.5 text-left transition-all',
                    active
                      ? 'border-slate-900 bg-slate-900/5 ring-2 ring-slate-900 dark:border-white dark:bg-white/10 dark:ring-white'
                      : 'border-slate-200 hover:border-slate-300 dark:border-white/10 dark:hover:border-white/25',
                  )}
                >
                  <AccountCardSwatch
                    preset={preset.id}
                    baseColor={watchedColor}
                    imageDataUrl={preset.id === 'custom' ? cardStyle.imageDataUrl : undefined}
                  />
                  <p className="mt-1.5 truncate px-0.5 text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                    {preset.label}
                  </p>
                </button>
              )
            })}
          </div>

          {cardStyle.preset === 'custom' && (
            <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageUpload}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadingImage}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingImage
                    ? 'Processing…'
                    : cardStyle.imageDataUrl
                      ? 'Change photo'
                      : 'Upload image'}
                </Button>
                {cardStyle.imageDataUrl && (
                  <Button type="button" variant="ghost" size="sm" onClick={handleRemoveImage}>
                    <X className="h-3.5 w-3.5" />
                    Remove
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                JPG, PNG, or WebP · saved locally on this device
              </p>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="account-name">Name</Label>
          <Input id="account-name" placeholder="e.g. BCA Savings" {...register('name')} />
          {errors.name && <p className="text-xs text-rose-500">{errors.name.message}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="account-type">Type</Label>
            <Select id="account-type" {...register('type')}>
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
              <option value="ewallet">E-Wallet</option>
              <option value="credit_card">Credit Card</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="account-color">Accent color</Label>
            <input
              id="account-color"
              type="color"
              className="h-10 w-full cursor-pointer rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-white/5"
              {...register('color')}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="opening-balance">Opening balance</Label>
          <Input
            id="opening-balance"
            inputMode="decimal"
            placeholder="0"
            {...openingBalanceField}
            onChange={(event) => {
              formatAmountElement(event.currentTarget, { allowNegative: true })
              openingBalanceField.onChange(event)
            }}
          />
          <p className="text-xs text-slate-400">Current balance = opening balance + transactions.</p>
        </div>
      </form>
    </Modal>
  )
}
