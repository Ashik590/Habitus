import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { matchPath, NavLink, Outlet, useLocation, useNavigationType } from 'react-router-dom'
import defaultProfileAvatar from '../assets/default-profile-avatar.svg'
import footerFlowers from '../assets/white-cosmos-balanced.png'
import { useAuth } from '../auth/useAuth'
import { resolveMediaUrl } from '../lib/api'
import { practiceEntryPath } from '../lib/practice'
import { useTheme } from '../lib/theme'
import { MoonIcon, SunIcon } from './EditorialIcons'

function HabitusLogo() {
  return (
    <img
      className="brand-logo"
      src="/habitus-mark.svg"
      width="32"
      height="32"
      alt=""
      aria-hidden="true"
    />
  )
}

export function Layout() {
  const { user, logout, isInitializing } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { pathname, key } = useLocation()
  const navigationType = useNavigationType()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [logoutConfirmState, setLogoutConfirmState] = useState<'closed' | 'open' | 'closing'>('closed')
  const [isScrolled, setIsScrolled] = useState(() => window.scrollY > 48)
  const [isMobileView, setIsMobileView] = useState(() => window.matchMedia('(max-width: 720px)').matches)
  const headerRef = useRef<HTMLElement | null>(null)
  const menuButtonRef = useRef<HTMLButtonElement | null>(null)
  const logoutTriggerRef = useRef<HTMLButtonElement | null>(null)
  const cancelLogoutRef = useRef<HTMLButtonElement | null>(null)
  const previousPath = useRef('')
  const currentPractice = matchPath('/practice/:sourceCode/:targetCode/exercises/*', pathname)
  const practicePath = practiceEntryPath(user)

  useEffect(() => {
    const header = headerRef.current
    if (!header) return

    const updateHeaderHeight = () => {
      header.parentElement?.style.setProperty('--site-header-height', `${header.getBoundingClientRect().height}px`)
    }

    updateHeaderHeight()
    const observer = new ResizeObserver(updateHeaderHeight)
    observer.observe(header)
    return () => { observer.disconnect() }
  }, [])

  useEffect(() => {
    let scrolled = window.scrollY > 36
    let frameId = 0

    function applyScrollMetrics() {
      frameId = 0
      const scrollY = window.scrollY
      const next = scrollY > (scrolled ? 14 : 36)
      if (next !== scrolled) {
        scrolled = next
        setIsScrolled(next)
      }

      const maxScroll = document.documentElement.scrollHeight - window.innerHeight
      const progress = maxScroll > 24 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0
      headerRef.current?.style.setProperty('--scroll-progress', progress.toFixed(4))
    }

    function scheduleScrollUpdate() {
      if (!frameId) {
        frameId = window.requestAnimationFrame(applyScrollMetrics)
      }
    }

    applyScrollMetrics()
    window.addEventListener('scroll', scheduleScrollUpdate, { passive: true })
    window.addEventListener('resize', scheduleScrollUpdate, { passive: true })
    return () => {
      window.removeEventListener('scroll', scheduleScrollUpdate)
      window.removeEventListener('resize', scheduleScrollUpdate)
      if (frameId) window.cancelAnimationFrame(frameId)
    }
  }, [pathname])

  useLayoutEffect(() => {
    if (pathname !== previousPath.current && navigationType !== 'POP') window.scrollTo(0, 0)
    previousPath.current = pathname
  }, [key, navigationType, pathname])

  useEffect(() => {
    const query = window.matchMedia('(max-width: 720px)')
    function updateViewport(event: MediaQueryListEvent) {
      setIsMobileView(event.matches)
      if (!event.matches) setMobileMenuOpen(false)
    }
    query.addEventListener('change', updateViewport)
    return () => query.removeEventListener('change', updateViewport)
  }, [])

  useEffect(() => {
    if (!mobileMenuOpen) return

    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) {
        setMobileMenuOpen(false)
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setMobileMenuOpen(false)
        menuButtonRef.current?.focus()
      }
    }

    function closeOnHistoryNavigation() {
      setMobileMenuOpen(false)
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    window.addEventListener('popstate', closeOnHistoryNavigation)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('popstate', closeOnHistoryNavigation)
    }
  }, [mobileMenuOpen])

  function closeLogoutConfirm() {
    if (logoutConfirmState !== 'open') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setLogoutConfirmState('closed')
      ;(isMobileView ? menuButtonRef : logoutTriggerRef).current?.focus()
      return
    }
    setLogoutConfirmState('closing')
  }

  useEffect(() => {
    if (logoutConfirmState !== 'open') return

    cancelLogoutRef.current?.focus()

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          setLogoutConfirmState('closed')
          ;(isMobileView ? menuButtonRef : logoutTriggerRef).current?.focus()
          return
        }
        setLogoutConfirmState('closing')
      }
    }

    function closeOnHistoryNavigation() {
      setLogoutConfirmState('closed')
    }

    document.addEventListener('keydown', closeOnEscape)
    window.addEventListener('popstate', closeOnHistoryNavigation)
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('popstate', closeOnHistoryNavigation)
    }
  }, [isMobileView, logoutConfirmState])

  useEffect(() => {
    if (logoutConfirmState !== 'closing') return
    const timer = window.setTimeout(() => {
      setLogoutConfirmState('closed')
      ;(isMobileView ? menuButtonRef : logoutTriggerRef).current?.focus()
    }, 220)
    return () => { window.clearTimeout(timer) }
  }, [isMobileView, logoutConfirmState])

  return (
    <div className="app-shell">
      <header className={`site-header${isScrolled ? ' is-scrolled' : ''}`} ref={headerRef}>
        <NavLink className="brand" to="/" onClick={() => setMobileMenuOpen(false)}>
          <HabitusLogo />
          <span className="brand-wordmark">
            <span>Habitus</span>
          </span>
        </NavLink>
        <div className="site-header-right">
          <div
            className={`mobile-nav-panel${mobileMenuOpen ? ' is-open' : ''}`}
            inert={isMobileView && !mobileMenuOpen}
            aria-hidden={isMobileView && !mobileMenuOpen ? true : undefined}
          >
            <div className="mobile-nav-content">
              <nav
                id="primary-navigation"
                className="site-nav"
                aria-label="Main navigation"
                onClick={(event) => {
                  if (event.target instanceof Element && event.target.closest('a, button')) {
                    setMobileMenuOpen(false)
                  }
                }}
              >
                <div className="nav-primary-rail">
                  <NavLink className="nav-item" to="/" end>Home</NavLink>
                  <NavLink className="nav-item" to={practicePath}>Practice</NavLink>
                  <NavLink className="nav-item" to="/topics" state={currentPractice?.params}>Topics</NavLink>
                  <NavLink className="nav-item" to="/about">About</NavLink>
                  <NavLink className="nav-item" to="/feedback">Feedback</NavLink>
                </div>
                <span className="nav-divider" aria-hidden="true" />
                {isInitializing ? null : user ? (
                  <div className="nav-account-group">
                    <NavLink className="nav-item nav-dashboard-link" to="/profile">
                      <span className="nav-user-chip" aria-hidden="true">
                        <img
                          src={user.profile_picture_url ? resolveMediaUrl(user.profile_picture_url) : defaultProfileAvatar}
                          width={22}
                          height={22}
                          decoding="async"
                          fetchPriority="low"
                          alt=""
                        />
                      </span>
                      <span>Dashboard</span>
                    </NavLink>
                    <button
                      ref={logoutTriggerRef}
                      className="nav-item nav-logout-btn"
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => setLogoutConfirmState('open')}
                    >
                      Log out
                    </button>
                  </div>
                ) : (
                  <div className="nav-account-group">
                    <NavLink className="nav-item" to="/login">Log in</NavLink>
                    <NavLink className="button small nav-cta-btn button-sheen" to="/register">Create account</NavLink>
                  </div>
                )}
              </nav>
            </div>
          </div>
          <div className="site-header-tools">
            <button
              className="theme-toggle-btn"
              type="button"
              aria-pressed={theme === 'dark'}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to night mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to night mode'}
              onClick={toggleTheme}
            >
              <span className="theme-toggle-icon" aria-hidden="true">
                {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
              </span>
            </button>
            <button
              className="mobile-menu-toggle"
              type="button"
              ref={menuButtonRef}
              aria-expanded={mobileMenuOpen}
              aria-controls="primary-navigation"
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              <span className="mobile-menu-icon" aria-hidden="true"><span /><span /><span /></span>
              {mobileMenuOpen ? 'Close' : 'Menu'}
            </button>
          </div>
        </div>
        <span className="nav-scroll-progress" aria-hidden="true" />
      </header>
      <main className={pathname === '/' ? 'home-main' : 'page-container'}><Outlet /></main>
      <footer className="site-footer">
        <img
          className="footer-landscape"
          src={footerFlowers}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          fetchPriority="low"
          width="2172"
          height="724"
        />
        <span className="footer-top-glow" aria-hidden="true" />
        <div className="site-footer-inner">
          <div className="footer-top">
            <div className="footer-brand-block">
              <NavLink className="brand" to="/">
                <HabitusLogo />
                <span>Habitus</span>
              </NavLink>
              <p className="footer-statement">
                Build the confidence to speak a new language, one thoughtful response at a time.
              </p>
              <div className="footer-pills" aria-label="Supported languages and levels">
                <span className="footer-pill">বাংলা → EN · DE · ES</span>
                <span className="footer-pill footer-pill--muted">CEFR A1–C2 Speaking</span>
              </div>
              <NavLink className="button small button-sheen footer-practice-btn" to={practicePath}>
                Start practising <span className="footer-link-arrow" aria-hidden="true">→</span>
              </NavLink>
            </div>
            <div className="footer-column">
              <p className="footer-heading">Explore</p>
              <nav className="footer-nav" aria-label="Footer navigation">
                <NavLink to="/" end>Home</NavLink>
                <NavLink to={practicePath}>Practice</NavLink>
                <NavLink to="/topics" state={currentPractice?.params}>Topics</NavLink>
                <NavLink to="/about">About Habitus</NavLink>
                <NavLink to="/feedback">Feedback</NavLink>
              </nav>
            </div>
            <div className="footer-column">
              <p className="footer-heading">Practice Hub</p>
              <nav className="footer-nav" aria-label="Language practice shortcuts">
                <NavLink to="/practice/bn/en/exercises">English Speaking</NavLink>
                <NavLink to="/practice/bn/de/exercises">German Speaking</NavLink>
                <NavLink to="/practice/bn/es/exercises">Spanish Speaking</NavLink>
                {user ? (
                  <NavLink to="/profile">Dashboard</NavLink>
                ) : (
                  <NavLink to="/login">Log in</NavLink>
                )}
              </nav>
            </div>
            <div className="footer-column footer-developer">
              <div className="footer-developer-card">
                <p className="footer-heading">Created by</p>
                <p className="footer-developer-name">MD. Azizul Hakim</p>
                <p className="footer-developer-meta">
                  BSc Student<br />
                  Institute of Information Technology<br />
                  University of Dhaka
                </p>
                <a className="footer-mail-pill" href="mailto:bsse1634@iit.du.ac.bd">
                  <span aria-hidden="true">✉</span>
                  <span>bsse1634@iit.du.ac.bd</span>
                </a>
              </div>
            </div>
          </div>
          <div className="footer-bottom">
            <p>© {new Date().getFullYear()} Habitus · Spoken translation practice for Bengali learners</p>
            <div className="footer-bottom-actions">
              <p className="footer-origin"><span aria-hidden="true">⌖</span> Originated in Dhaka, Bangladesh</p>
              <button
                className="footer-top-btn"
                type="button"
                onClick={() => {
                  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
                  window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' })
                }}
              >
                Top <span aria-hidden="true">↑</span>
              </button>
            </div>
          </div>
        </div>
      </footer>
      {user && logoutConfirmState !== 'closed' && (
        <div
          className={`modal-backdrop logout-modal-backdrop${logoutConfirmState === 'closing' ? ' is-closing' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeLogoutConfirm()
          }}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget && logoutConfirmState === 'closing') {
              setLogoutConfirmState('closed')
              ;(isMobileView ? menuButtonRef : logoutTriggerRef).current?.focus()
            }
          }}
        >
          <div className="modal-card logout-modal">
            <div className="modal-header">
              <p className="eyebrow">Account session</p>
            </div>
            <h2 id="logout-modal-title">Log out of Habitus?</h2>
            <div className="modal-body">
              <p>
                You are currently signed in as <strong>{user.name || user.username}</strong>. Any unsubmitted voice recording in progress will be lost.
              </p>
            </div>
            <div className="modal-actions">
              <button
                ref={cancelLogoutRef}
                className="button secondary"
                type="button"
                onClick={closeLogoutConfirm}
              >
                Stay signed in
              </button>
              <button
                className="button button-sheen"
                type="button"
                onClick={() => {
                  setLogoutConfirmState('closed')
                  void logout()
                }}
              >
                Log out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
