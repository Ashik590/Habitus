import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { GoogleSignIn } from '../components/GoogleSignIn'
import { PasswordField } from '../components/PasswordField'
import { loginDestination } from '../lib/practice'
import './AuthPage.css'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const registration = location.state as { registeredUsername?: string; from?: string } | null
  const [username, setUsername] = useState(registration?.registeredUsername ?? '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      const account = await login(username.trim(), password)
      navigate(loginDestination(account, registration?.from), { replace: true })
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Login failed.')
    } finally { setSubmitting(false) }
  }

  return (
    <section className="form-card auth-card">
      <header className="auth-card-header">
        <div className="auth-header-top">
          <p className="eyebrow">Welcome back</p>
          <span className="auth-brand-pill">বাংলা → Speaking</span>
        </div>
        <h1>Log in</h1>
        <p className="auth-subtitle">Continue your spoken translation sessions and review saved feedback.</p>
      </header>

      <div className="auth-card-body">
        {registration?.registeredUsername && (
          <p className="auth-status-banner" role="status">
            <span className="auth-status-icon" aria-hidden="true">✓</span>
            <span>Your account is ready. Log in to start practising.</span>
          </p>
        )}

        <form onSubmit={handleSubmit}>
          <label>
            Username
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              minLength={3}
              maxLength={30}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
            />
          </label>
          <PasswordField value={password} onChange={setPassword} autoComplete="current-password" />
          {error && <p className="form-error">{error}</p>}
          <button className="button button-sheen auth-submit-button" type="submit" disabled={submitting}>
            {submitting ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <GoogleSignIn from={registration?.from} />
      </div>

      <footer className="auth-card-footer">
        <p>
          New here?
          <Link className="auth-switch-link" to="/register" state={{ from: registration?.from }}>
            Create an account <span aria-hidden="true">→</span>
          </Link>
        </p>
      </footer>
    </section>
  )
}
