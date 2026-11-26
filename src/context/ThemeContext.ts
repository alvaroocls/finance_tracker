import { createContext, useContext } from 'react'

export type Theme = 'light' | 'dark'
export type ColorTheme = 'blue' | 'emerald' | 'violet' | 'rose' | 'amber' | 'graphite'

export interface ColorThemeOption {
  id: ColorTheme
  label: string
  from: string
  to: string
}

export const COLOR_THEMES: readonly ColorThemeOption[] = [
  { id: 'blue', label: 'Ocean', from: '#3b82f6', to: '#2563eb' },
  { id: 'emerald', label: 'Emerald', from: '#10b981', to: '#059669' },
  { id: 'violet', label: 'Violet', from: '#8b5cf6', to: '#7c3aed' },
  { id: 'rose', label: 'Rose', from: '#f43f5e', to: '#e11d48' },
  { id: 'amber', label: 'Amber', from: '#f59e0b', to: '#b45309' },
  { id: 'graphite', label: 'Graphite', from: '#475569', to: '#1e293b' },
] as const

export function isColorTheme(value: string | null): value is ColorTheme {
  return COLOR_THEMES.some((item) => item.id === value)
}

export interface ThemeContextValue {
  theme: Theme
  toggleTheme: () => void
  colorTheme: ColorTheme
  setColorTheme: (next: ColorTheme) => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider')
  return ctx
}
