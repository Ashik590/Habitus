import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { GoogleSignIn } from '../components/GoogleSignIn'
import { PasswordField } from '../components/PasswordField'
import { api } from '../lib/api'
import { practiceLanguages } from '../lib/languages'
import { BENGALI_CODE } from '../lib/practice'
import './AuthPage.css'

const VALID_NAME_CHARACTERS = /^[\p{L}\p{M} .'’-]+$/u

function normalizeName(value: string) {
  return value.trim().replace(/\s+/g, ' ')
}

function isValidName(value: string) {
  const normalizedName = normalizeName(value)
  const letterCount = normalizedName.match(/\p{L}/gu)?.length ?? 0
  return letterCount >= 2
    && VALID_NAME_CHARACTERS.test(normalizedName)
    && /^\p{L}/u.test(normalizedName)
    && /[\p{L}\p{M}]$/u.test(normalizedName)
}

export function RegisterPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const entry = location.state as { from?: string } | null
  const requestedLanguage = entry?.from?.match(/^\/practice\/bn\/([^/]+)\/exercises\/\d+(?:\/study)?$/)?.[1]
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [targetLanguageCode, setTargetLanguageCode] = useState(requestedLanguage ?? 'en')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const selectedLanguage = practiceLanguages.find((language) => language.code === targetLanguageCode)
    ?? practiceLanguages[0]

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalizedName = normalizeName(name)
    const normalizedUsername = username.trim().toLowerCase()
    if (!isValidName(normalizedName)) {
      setError('Enter a valid name using letters, spaces, apostrophes, periods, or hyphens.')
      return
    }
    if (!/^[a-z][a-z0-9_]{2,29}$/.test(normalizedUsername)) {
      setError('Username must be 3–30 characters, start with a letter, and contain only English letters, numbers, or underscores.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const account = await api.register({
        name: normalizedName,
        username: normalizedUsername,
        password,
        native_language_code: BENGALI_CODE,
        target_language_code: selectedLanguage.code,
      })
      navigate('/login', { replace: true, state: { registeredUsername: account.username, from: entry?.from } })
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Registration failed.')
    } finally { setSubmitting(false) }
  }

  return (
    <section className="form-card auth-card auth-card--signup">
      <header className="auth-card-header">
        <div className="auth-header-top">
          <p className="eyebrow">Track your progress</p>
          <span className="auth-brand-pill">CEFR A1–C2</span>
        </div>
        <h1>Create account</h1>
        <p className="auth-subtitle">Start practising spoken translation with Bangla prompts and tailored AI feedback.</p>
      </header>

      <div className="auth-card-body">
        <div className="auth-required-row">
          <span className="auth-required-note">
            <span className="required-mark" aria-hidden="true">*</span> Required fields
          </span>
        </div>

        <form onSubmit={handleSubmit}>
          <label>
            <span>Full name <span className="required-mark" aria-hidden="true">*</span></span>
            <input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={100} autoComplete="name" required />
          </label>
          <label>
            <span>Username <span className="required-mark" aria-hidden="true">*</span></span>
            <input value={username} onChange={(event) => setUsername(event.target.value)} minLength={3} maxLength={30} autoComplete="username" autoCapitalize="none" spellCheck={false} aria-describedby="username-hint" required />
          </label>
          <p className="form-hint" id="username-hint">Use 3–30 English letters, numbers, or underscores. Start with a letter. Usernames are case-insensitive.</p>
          <PasswordField value={password} onChange={setPassword} autoComplete="new-password" minLength={8} showRequiredMark />

          <label>
            <span>Language to practise <span className="required-mark" aria-hidden="true">*</span></span>
            <select value={selectedLanguage.code} onChange={(event) => setTargetLanguageCode(event.target.value)} required>
              <option value="" disabled>Choose the language you want to learn</option>
              {practiceLanguages.map((language) => (
                <option value={language.code} key={language.code}>{language.name}</option>
              ))}
            </select>
          </label>
          <p className="form-hint">You can change your practice language anytime in your dashboard.</p>
          {error && <p className="form-error">{error}</p>}
          <button className="button button-sheen auth-submit-button" type="submit" disabled={submitting}>
            {submitting ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <GoogleSignIn from={entry?.from} />
      </div>

      <footer className="auth-card-footer">
        <p>
          Already registered?
          <Link className="auth-switch-link" to="/login" state={{ from: entry?.from }}>
            Log in <span aria-hidden="true">→</span>
          </Link>
        </p>
      </footer>
    </section>
  )
}
