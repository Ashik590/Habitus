import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { api } from '../lib/api'
import { loadGoogleIdentityServices, type GoogleIdentityServices } from '../lib/google'
import { loginDestination } from '../lib/practice'
import { useTheme } from '../lib/theme'
import type { GoogleLoginRequest, GoogleSetupResponse } from '../types/api'
import './GoogleSignIn.css'

export function GoogleSignIn({ from }: { from?: string }) {
  const { loginWithGoogle } = useAuth()
  const { theme } = useTheme()
  const navigate = useNavigate()
  const hintId = useId()
  const buttonRef = useRef<HTMLDivElement>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const mountedRef = useRef(false)
  const submittingRef = useRef(false)
  const credentialRef = useRef('')
  const [ready, setReady] = useState<{ sdk: GoogleIdentityServices; nonce: string } | null>(null)
  const [enabled, setEnabled] = useState(false)
  const [restart, setRestart] = useState(0)
  const [buttonWidth, setButtonWidth] = useState(360)
  const [setup, setSetup] = useState<GoogleSetupResponse | null>(null)
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      credentialRef.current = ''
    }
  }, [])

  useLayoutEffect(() => {
    const slot = slotRef.current
    if (!slot) return
    const updateWidth = () => {
      const next = Math.min(400, Math.max(220, Math.floor(slot.clientWidth || 320)))
      setButtonWidth((prev) => (Math.abs(next - prev) >= 4 ? next : prev))
    }
    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(slot)
    return () => observer.disconnect()
  }, [enabled])

  const submitGoogle = useCallback(async (submission: GoogleLoginRequest) => {
    if (submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setError('')
    try {
      const result = await loginWithGoogle(submission)
      if (!mountedRef.current) return
      if (result.status === 'authenticated') {
        credentialRef.current = ''
        navigate(loginDestination(result.user, from), { replace: true })
      } else {
        setSetup(result)
        setName(result.name)
      }
    } catch (requestError) {
      if (mountedRef.current) setError(requestError instanceof Error ? requestError.message : 'Google sign-in failed. Please try again.')
    } finally {
      submittingRef.current = false
      if (mountedRef.current) setSubmitting(false)
    }
  }, [from, loginWithGoogle, navigate])

  useEffect(() => {
    let cancelled = false
    async function initialize() {
      try {
        const config = await api.getGoogleSignInConfig()
        if (cancelled) return
        if (!config.client_id || !config.nonce) {
          setEnabled(false)
          return
        }
        setEnabled(true)
        const sdk = await loadGoogleIdentityServices()
        if (cancelled) return
        sdk.initialize({
          client_id: config.client_id,
          nonce: config.nonce,
          auto_select: false,
          ux_mode: 'popup',
          callback: ({ credential }) => {
            if (cancelled) return
            credentialRef.current = credential
            void submitGoogle({ credential })
          },
        })
        setReady({ sdk, nonce: config.nonce })
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load Google sign-in.')
      }
    }
    void initialize()
    return () => { cancelled = true }
  }, [restart, submitGoogle])

  useEffect(() => {
    const container = buttonRef.current
    if (!ready || !container) return
    container.replaceChildren()
    ready.sdk.renderButton(container, {
      type: 'standard',
      theme: theme === 'dark' ? 'filled_black' : 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      width: buttonWidth,
    })
    return () => { container.replaceChildren() }
  }, [buttonWidth, ready, theme])

  function chooseGoogleAccountAgain() {
    credentialRef.current = ''
    setSetup(null)
    setReady(null)
    setError('')
    setRestart((value) => value + 1)
  }

  function finishSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const credential = credentialRef.current
    void submitGoogle({ credential, registration: { name: name.trim(), username: username.trim() } })
  }

  if (!enabled && !error) return null

  return (
    <div className="google-sign-in" aria-busy={submitting}>
      <div className="google-sign-in-divider"><span>or continue with</span></div>
      <div className="google-sign-in-slot" ref={slotRef} hidden={Boolean(setup)} inert={submitting}>
        {!ready && !error && <p className="google-loading-pill" role="status">Loading Google sign-in…</p>}
        <div className="google-sign-in-button" ref={buttonRef} hidden={!ready} />
      </div>
      {submitting && <p className="google-status-pill" role="status">Signing you in…</p>}
      {setup && (
        <form className="google-account-setup" onSubmit={finishSetup}>
          <div className="google-setup-header">
            <p className="eyebrow">Google account</p>
            <h2>Finish setting up your account</h2>
            <p className="google-account-email">{setup.email}</p>
          </div>
          <label>
            <span>Full name <span className="required-mark" aria-hidden="true">*</span></span>
            <input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={100} autoComplete="name" required disabled={submitting} />
          </label>
          <label>
            <span>Username <span className="required-mark" aria-hidden="true">*</span></span>
            <input value={username} onChange={(event) => setUsername(event.target.value)} minLength={3} maxLength={30} autoComplete="username" autoCapitalize="none" spellCheck={false} required disabled={submitting} aria-describedby={hintId} />
          </label>
          <p className="form-hint" id={hintId}>Use 3–30 English letters, numbers, or underscores. Start with a letter. Your practice language starts as English.</p>
          <button className="button button-sheen google-setup-submit" type="submit" disabled={submitting}>{submitting ? 'Please wait…' : 'Create account'}</button>
        </form>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {(setup || error) && (
        <button className="google-secondary-action" type="button" disabled={submitting} onClick={chooseGoogleAccountAgain}>
          Choose your Google account again
        </button>
      )}
    </div>
  )
}
