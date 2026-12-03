import { useEffect, useId, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { PreferredSolutions } from '../components/PreferredSolutions'
import { api } from '../lib/api'
import { BENGALI_CODE, hasBengaliPractice, practiceExercisesPath } from '../lib/practice'
import type { SavedEvaluation } from '../types/api'

const metrics = [
  ['accuracy_score', 'Accuracy'],
  ['grammar_score', 'Grammar'],
  ['naturalness_score', 'Naturalness'],
  ['fluency_score', 'Fluency'],
] as const

function ResultDisclosure({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="saved-result-accordion">
        <button className="saved-result-toggle result-toggle" type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>
          {label}
          <span className="result-toggle-chevron" aria-hidden="true" />
        </button>
      <div id={id} className={`result-disclosure${open ? ' is-open' : ''}`} aria-hidden={!open} inert={!open}>
        <div className="result-disclosure-content">{children}</div>
      </div>
    </div>
  )
}

export function ExerciseResultPage() {
  const { sourceCode = 'bn', targetCode = 'en', exerciseId } = useParams()
  const { accessToken, user } = useAuth()
  const key = JSON.stringify([sourceCode, targetCode, exerciseId, user?.user_id])
  const [load, setLoad] = useState<{ key: string; result: SavedEvaluation | null; error: string }>({ key: '', result: null, error: '' })
  const canPractiseAgain = user && hasBengaliPractice(user) && sourceCode === BENGALI_CODE && targetCode !== BENGALI_CODE
  const listPath = canPractiseAgain ? practiceExercisesPath(targetCode) : '/profile'
  const listLabel = canPractiseAgain ? 'All exercises' : 'Dashboard'
  const exercisePath = canPractiseAgain ? `${listPath}/${exerciseId}` : null

  useEffect(() => {
    if (!exerciseId || !accessToken) return
    let cancelled = false
    api.getSavedResult(sourceCode, targetCode, exerciseId, accessToken)
      .then((result) => { if (!cancelled) setLoad({ key, result, error: '' }) })
      .catch((error: unknown) => {
        if (!cancelled) setLoad({ key, result: null, error: error instanceof Error ? error.message : 'Could not load your saved result.' })
      })
    return () => { cancelled = true }
  }, [sourceCode, targetCode, exerciseId, accessToken, key])

  if (load.key !== key) return <p className="status-message">Loading saved result…</p>
  if (load.error || !load.result) return (
    <section className="practice-card">
      <h1>Saved result unavailable</h1>
      <p className="status-message error">{load.error || 'No saved result found.'}</p>
      <Link className="back-link" to={listPath}>← {listLabel}</Link>
    </section>
  )
  return <SavedResult key={key} result={load.result} sourceCode={sourceCode} targetCode={targetCode} exercisePath={exercisePath} listPath={listPath} listLabel={listLabel} />
}

function SavedResult({ result, sourceCode, targetCode, exercisePath, listPath, listLabel }: {
  result: SavedEvaluation; sourceCode: string; targetCode: string; exercisePath: string | null; listPath: string; listLabel: string
}) {
  const completedDate = result.completed_at ? new Date(result.completed_at) : null
  return (
    <section className="practice-card saved-result">
      <div className="practice-card-top">
        <Link className="back-link" to={listPath}>← {listLabel}</Link>
        <div className="practice-meta">
          <span className={`level-badge level-${result.level.toLowerCase()}`}>{result.level}</span>
          {result.topic_name && <span className="exercise-topic-badge">{result.topic_name}</span>}
          <span>{result.time_limit_seconds}s limit</span>
        </div>
      </div>
      <p className="exercise-topic" lang={sourceCode}>#{result.exercise_id} · {result.title}</p>
      <p className="eyebrow">Latest completed attempt</p>
      <h1>Exercise overview</h1>
      <p className="form-hint">
        {completedDate ? (
          <>Completed <time dateTime={result.completed_at ?? undefined}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'long' }).format(completedDate)}</time></>
        ) : 'Completion time was not recorded for this older result.'}
      </p>
      <div className="recognized-answer saved-result-source">
        <span>Exercise prompt</span>
        <strong lang={sourceCode}>{result.source_text}</strong>
      </div>
      <div className="evaluation-result">
        <div className="overall-score">
          <span>Overall score</span><strong>{result.overall_score.toFixed(1)}</strong><small>Out of 100</small>
        </div>
        <div className="recognized-answer">
          <span>Detected speech</span>
          {result.recognized_translation !== null
            ? <strong lang={targetCode}>“{result.recognized_translation}”</strong>
            : <p className="form-hint">Speech was not saved with this older result.</p>}
        </div>
        <div className="score-grid">
          {metrics.map(([metric, label]) => <div key={metric}><span>{label}</span><strong>{result[metric]}</strong></div>)}
        </div>
        <ResultDisclosure label="Feedback">
          <div className="feedback-box">
            <h2>Feedback</h2>
            {result.feedback === null ? <p>Feedback was not saved with this older result.</p>
              : result.feedback.length ? <ul>{result.feedback.map((item, index) => <li key={index}>{item}</li>)}</ul>
                : <p>No significant problems detected.</p>}
          </div>
        </ResultDisclosure>
        <ResultDisclosure label="Preferred solutions">
          <div className="translations">
            <h2>Preferred solutions</h2>
            <PreferredSolutions solutions={result.preferred_solutions} solutionLevels={result.preferred_solution_levels} language={targetCode} />
          </div>
        </ResultDisclosure>
        {exercisePath && <p className="form-hint saved-result-note">Your next completed attempt replaces this saved result.</p>}
        <div className="button-row action-footer">
          {exercisePath && <Link className="button" to={exercisePath}>Practise again</Link>}
          <Link className="button secondary" to={listPath}>{listLabel}</Link>
        </div>
      </div>
    </section>
  )
}
