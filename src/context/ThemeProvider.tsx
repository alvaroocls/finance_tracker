import { useEffect, useState, type ReactNode } from 'react'
import { isColorTheme, ThemeContext, type ColorTheme, type Theme } from './ThemeContext'

function getInitialTheme(): Theme {
  const stored = localStorage.getItem('fin-theme')
  if (stored === 'light' || stored === 'dark') return stored
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function getInitialColorTheme(): ColorTheme {
  const stored = localStorage.getItem('fin-color-theme')
  return isColorTheme(stored) ? stored : 'blue'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const [colorTheme, setColorTheme] = useState<ColorTheme>(getInitialColorTheme)

  useEffect(() => {
    const root = document.documentElement
    const isDark = theme === 'dark'
    root.classList.toggle('dark', isDark)
    localStorage.setItem('fin-theme', theme)
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', isDark ? '#070b14' : '#f8fafc')
  }, [theme])

  useEffect(() => {
    const root = document.documentElement
    if (colorTheme === 'blue') {
      root.removeAttribute('data-color-theme')
    } else {
      root.dataset.colorTheme = colorTheme
    }
    localStorage.setItem('fin-color-theme', colorTheme)
  }, [colorTheme])

  const toggleTheme = () => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, colorTheme, setColorTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}
