import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { AlertCircle, BarChart3, CheckCircle2, Eye, EyeOff, Sparkles, Target, Wallet } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { BrandMark } from '../components/BrandMark'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Label } from '../components/ui/Label'
import { Spinner } from '../components/ui/Spinner'

type Mode = 'signin' | 'signup'

const HIGHLIGHTS = [
  { icon: Wallet, text: 'Every account and balance in one clear view' },
  { icon: Target, text: 'Budgets that warn you before you overspend' },
  { icon: BarChart3, text: 'Simple reports that reveal your spending trends' },
]

export function Login() {
  const { user, loading, signIn, signUp, signInDemo } = useAuth()
  const location = useLocation()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (!loading && user) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from ?? '/'} replace />
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setNotice(null)

    if (!email.trim() || password.length < 6) {
      setError('Enter a valid email and a password of at least 6 characters.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'signin') {
        const result = await signIn(email.trim(), password)
        if (result.error) setError(result.error)
      } else {
        const result = await signUp(email.trim(), password)
        if (result.error) {
          setError(result.error)
        } else if (result.needsConfirmation) {
          setNotice('Account created. Check your email to confirm, then sign in.')
          setMode('signin')
        }
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4 sm:p-6">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-white/60 bg-white/80 shadow-2xl shadow-slate-900/10 backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/70 lg:min-h-[560px] lg:grid-cols-2">
        <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-blue-600 via-blue-600 to-blue-700 p-8 text-white lg:flex">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-blue-400/20 blur-3xl"
          />

          <div className="relative flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              <BrandMark className="h-[18px] w-[18px]" />
            </div>
            <div className="leading-tight">
              <p className="font-display text-sm font-bold tracking-tight">Finance Tracker</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-100/70">
                Personal
              </p>
            </div>
          </div>

          <div className="relative">
            <p className="font-display text-[28px] font-semibold leading-tight tracking-tight">
              Your money,
              <br />
              in focus.
            </p>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-blue-100/80">
              Track balances, plan budgets and understand your spending without the spreadsheets.
            </p>
            <ul className="mt-8 space-y-3">
              {HIGHLIGHTS.map((item) => (
                <li key={item.text} className="flex items-center gap-3 text-sm text-blue-50/90">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
                    <item.icon className="h-4 w-4" />
                  </span>
                  {item.text}
                </li>
              ))}
            </ul>
          </div>

          <p className="relative text-xs text-blue-100/60">
            Private by design. Your data stays yours.
          </p>
        </div>

        <div className="min-w-0 p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-lg shadow-blue-600/30">
              <BrandMark className="h-[18px] w-[18px]" />
            </div>
            <p className="font-display text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Finance Tracker
            </p>
          </div>

          <div className="mb-6">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {mode === 'signin' ? 'Welcome back' : 'Create your account'}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {mode === 'signin'
                ? 'Sign in to pick up where you left off.'
                : 'Start tracking your money in a few seconds.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  placeholder="At least 6 characters"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-xs text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {error}
              </p>
            )}
            {notice && (
              <p className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {notice}
              </p>
            )}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting && <Spinner className="h-4 w-4 text-white" />}
              {mode === 'signin' ? 'Sign in' : 'Create account'}
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200/80 dark:bg-white/10" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              or
            </span>
            <div className="h-px flex-1 bg-slate-200/80 dark:bg-white/10" />
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => signInDemo()}
          >
            <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            Try Demo Account
          </Button>
          <p className="mt-2 text-center text-[11px] text-slate-400 dark:text-slate-500">
            Explore sample accounts, transactions, budgets, and savings locally.
          </p>

          <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
            {mode === 'signin' ? "Don't have an account?" : 'Already have an account?'}{' '}
            <button
              type="button"
              className="cursor-pointer font-semibold text-blue-600 hover:underline dark:text-blue-400"
              onClick={() => {
                setMode(mode === 'signin' ? 'signup' : 'signin')
                setError(null)
                setNotice(null)
              }}
            >
              {mode === 'signin' ? 'Sign up' : 'Sign in'}
            </button>
          </p>
        </div>
      </div>
    </div>
  )
}
