import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { api } from '../lib/api'
import { BENGALI_CODE, hasBengaliPractice, practiceExercisesPath } from '../lib/practice'
import type { Language } from '../types/api'

const flags: Record<string, string> = { bn: '🇧🇩', en: '🇬🇧', de: '🇩🇪', es: '🇪🇸' }

function languageOption(language: Language) {
  return `${flags[language.code] ?? '🌐'}  ${language.name}`
}

export function LanguagesPage() {
  const navigate = useNavigate()
  const { search } = useLocation()
  const { user, isInitializing } = useAuth()
  const [languages, setLanguages] = useState<Language[] | null>(null)
  const [targetCode, setTargetCode] = useState('en')
  const [error, setError] = useState('')

  useEffect(() => {
    if (isInitializing || user) return
    api.getLanguages().then(setLanguages).catch((requestError: unknown) => {
      setError(requestError instanceof Error ? requestError.message : 'Could not load languages.')
    })
  }, [isInitializing, user])

  const targetLanguages = languages?.filter((language) => language.code !== BENGALI_CODE) ?? []
  const selectedTargetCode = targetLanguages.some((language) => language.code === targetCode)
    ? targetCode
    : targetLanguages[0]?.code ?? ''

  if (isInitializing) return <p className="status-message">Loading your practice preferences…</p>
  if (user) {
    const destination = hasBengaliPractice(user) ? practiceExercisesPath(user.target_language.code) : '/profile'
    return <Navigate to={`${destination}${search}`} replace />
  }

  function beginPractice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (selectedTargetCode) navigate(`${practiceExercisesPath(selectedTargetCode)}${search}`)
  }

  return (
    <section className="practice-setup-page">
      <div className="practice-setup-heading">
        <p className="eyebrow">Spoken translation practice</p>
        <h1>Choose a language to practise</h1>
        <p>Read a prompt in Bangla and say it in the language you’re learning.</p>
      </div>

      {error && <p className="status-message error">{error}</p>}
      {!error && !languages && (
        <p className="status-message">Loading languages…</p>
      )}
      {languages && targetLanguages.length === 0 && <p className="status-message">No practice languages are available right now.</p>}

      {targetLanguages.length > 0 && (
        <form className="practice-setup-panel" onSubmit={beginPractice}>
          <div className="practice-language-flow">
            <label className="practice-language-picker">
              <strong>I want to practise</strong>
              <span className="picker-control">
                <select value={selectedTargetCode} onChange={(event) => setTargetCode(event.target.value)}>
                  {targetLanguages.map((language) => (
                    <option value={language.code} key={language.code}>{languageOption(language)}</option>
                  ))}
                </select>
                <span className="picker-chevron" aria-hidden="true">⌄</span>
              </span>
            </label>
          </div>

          <div className="practice-setup-action">
            <button className="button" type="submit" disabled={targetLanguages.length === 0}>
              Browse exercises <span aria-hidden="true">→</span>
            </button>
            <small>Your progress is saved automatically when you are signed in.</small>
          </div>
        </form>
      )}
    </section>
  )
}
