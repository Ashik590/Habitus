import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { PreferredSolutions } from '../components/PreferredSolutions'
import { ResultDisclosure } from '../components/ResultDisclosure'
import { ScoreBar } from '../components/ScoreBar'
import { NextExerciseButton } from '../components/NextExerciseButton'
import { api } from '../lib/api'
import { BENGALI_CODE, hasBengaliPractice, practiceExercisesPath } from '../lib/practice'
import type { SavedEvaluation } from '../types/api'

const metrics = [
  ['accuracy_score', 'Accuracy', 'rose'],
  ['grammar_score', 'Grammar', 'gold'],
  ['naturalness_score', 'Naturalness', 'gold'],
  ['fluency_score', 'Fluency', 'purple'],
] as const

export function ExerciseResultPage() {
  const { sourceCode = 'bn', targetCode = 'en', exerciseId } = useParams()
  const { search } = useLocation()
  const { accessToken, user } = useAuth()
  const key = JSON.stringify([sourceCode, targetCode, exerciseId, user?.user_id])
  const [load, setLoad] = useState<{ key: string; result: SavedEvaluation | null; error: string }>({ key: '', result: null, error: '' })
  const canPractiseAgain = user && hasBengaliPractice(user) && sourceCode === BENGALI_CODE && targetCode !== BENGALI_CODE
  const practicePath = practiceExercisesPath(targetCode)
  const listPath = canPractiseAgain ? practicePath + search : '/profile'
  const listLabel = canPractiseAgain ? 'All exercises' : 'Dashboard'
  const exercisePath = canPractiseAgain ? `${practicePath}/${exerciseId}${search}` : null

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
  const { search } = useLocation()
  return (
    <section className="practice-card saved-result saved-result--overview">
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
      <div className="saved-result-comparison">
        <div className="recognized-answer saved-result-source">
          <span>Exercise prompt</span>
          <strong lang={sourceCode}>{result.source_text}</strong>
        </div>
        <div className="recognized-answer">
          <span>Detected speech</span>
          {result.recognized_translation !== null
            ? <strong lang={targetCode}>“{result.recognized_translation}”</strong>
            : <p className="form-hint">Speech was not saved with this older result.</p>}
        </div>
      </div>
      <div className="saved-result-layout">
        <div className="saved-result-scoreboard">
          <div className="overall-score">
            <span>Overall score</span>
            <div><strong>{result.overall_score.toFixed(1)}</strong> <small>/ 100</small></div>
          </div>
          <div className="saved-result-metrics">
            {metrics.map(([metric, label, tone]) => (
              <ScoreBar key={metric} label={label} tone={tone} score={result[metric]} />
            ))}
          </div>
        </div>
        <div className="saved-result-review">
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
        </div>
      </div>
      <div className="saved-result-footer">
        {exercisePath && <p className="form-hint saved-result-note">Your next completed attempt replaces this saved result.</p>}
        <div className="button-row action-footer">
          {exercisePath && <Link className="button" to={exercisePath}>Practise again</Link>}
          {exercisePath && <NextExerciseButton key={search} sourceCode={sourceCode} targetCode={targetCode} exerciseId={result.exercise_id} />}
          <Link className="button secondary" to={listPath}>{listLabel}</Link>
        </div>
      </div>
    </section>
  )
}
