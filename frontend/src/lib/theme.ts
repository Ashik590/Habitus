import { useCallback, useEffect, useState } from 'react'

export type ThemeMode = 'light' | 'dark'

const THEME_STORAGE_KEY = 'habitus_theme'
const THEME_CHANGE_EVENT = 'habitus-theme-change'
const LIGHT_THEME_COLOR = '#fcf9f6'
const DARK_THEME_COLOR = '#130f12'

function readStoredTheme(): ThemeMode | null {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY)
    return value === 'dark' || value === 'light' ? value : null
  } catch {
    return null
  }
}

function getSystemTheme(): ThemeMode {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function resolveInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light'
  const attr = document.documentElement.dataset.theme
  if (attr === 'dark' || attr === 'light') return attr
  return readStoredTheme() ?? getSystemTheme()
}

function applyThemeToDocument(theme: ThemeMode, animate = false) {
  const root = document.documentElement
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (animate && !prefersReduced) {
    root.classList.add('theme-transition')
    window.setTimeout(() => root.classList.remove('theme-transition'), 340)
  }

  root.dataset.theme = theme
  root.style.colorScheme = theme

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) {
    meta.content = theme === 'dark' ? DARK_THEME_COLOR : LIGHT_THEME_COLOR
  }
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(resolveInitialTheme)

  const setTheme = useCallback((next: ThemeMode, persist = true) => {
    applyThemeToDocument(next, true)
    if (persist) {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next)
      } catch {
        // Ignore storage write errors in private/restricted browsing modes.
      }
    }
    setThemeState(next)
    window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_CHANGE_EVENT, { detail: next }))
  }, [])

  const toggleTheme = useCallback(() => {
    const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
    setTheme(current === 'dark' ? 'light' : 'dark')
  }, [setTheme])

  useEffect(() => {
    applyThemeToDocument(resolveInitialTheme(), false)

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')

    function handleSystemChange(event: MediaQueryListEvent) {
      if (readStoredTheme() !== null) return
      const next: ThemeMode = event.matches ? 'dark' : 'light'
      applyThemeToDocument(next, false)
      setThemeState(next)
    }

    function handleThemeEvent(event: Event) {
      const next = (event as CustomEvent<ThemeMode>).detail
      if (next === 'dark' || next === 'light') {
        setThemeState(next)
      }
    }

    function handleStorage(event: StorageEvent) {
      if (event.key !== THEME_STORAGE_KEY) return
      const next = event.newValue === 'dark' || event.newValue === 'light'
        ? event.newValue
        : getSystemTheme()
      applyThemeToDocument(next, false)
      setThemeState(next)
    }

    mediaQuery.addEventListener('change', handleSystemChange)
    window.addEventListener(THEME_CHANGE_EVENT, handleThemeEvent)
    window.addEventListener('storage', handleStorage)

    return () => {
      mediaQuery.removeEventListener('change', handleSystemChange)
      window.removeEventListener(THEME_CHANGE_EVENT, handleThemeEvent)
      window.removeEventListener('storage', handleStorage)
    }
  }, [])

  return { theme, setTheme, toggleTheme }
}
