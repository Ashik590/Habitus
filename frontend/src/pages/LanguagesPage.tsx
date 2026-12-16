import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { hasBengaliPractice, practiceExercisesPath } from '../lib/practice'

// Keep these codes aligned with the language catalog used by the backend.
const practiceLanguages = [
  { code: 'en', name: 'English', flag: '🇬🇧' },
  { code: 'de', name: 'German', flag: '🇩🇪' },
  { code: 'es', name: 'Spanish', flag: '🇪🇸' },
]

export function LanguagesPage() {
  const navigate = useNavigate()
  const { search } = useLocation()
  const { user, isInitializing } = useAuth()
  const [targetCode, setTargetCode] = useState('en')

  if (isInitializing) return <p className="status-message">Loading your practice preferences…</p>
  if (user) {
    const destination = hasBengaliPractice(user) ? practiceExercisesPath(user.target_language.code) : '/profile'
    return <Navigate to={`${destination}${search}`} replace />
  }

  function beginPractice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    navigate(`${practiceExercisesPath(targetCode)}${search}`)
  }

  return (
    <section className="practice-setup-page">
      <div className="practice-setup-heading">
        <p className="eyebrow">Spoken translation practice</p>
        <h1>Choose a language to practise</h1>
        <p>Read a prompt in Bangla and say it in the language you’re learning.</p>
      </div>

      <form className="practice-setup-panel" onSubmit={beginPractice}>
        <div className="practice-language-flow">
          <label className="practice-language-picker">
            <strong>I want to practise</strong>
            <span className="picker-control">
              <select value={targetCode} onChange={(event) => setTargetCode(event.target.value)}>
                {practiceLanguages.map((language) => (
                  <option value={language.code} key={language.code}>{language.flag} {language.name}</option>
                ))}
              </select>
              <span className="picker-chevron" aria-hidden="true">⌄</span>
            </span>
          </label>
        </div>

        <div className="practice-setup-action">
          <button className="button" type="submit">
            Browse exercises <span aria-hidden="true">→</span>
          </button>
          <small>Your progress is saved automatically when you are signed in.</small>
        </div>
      </form>
    </section>
  )
}
