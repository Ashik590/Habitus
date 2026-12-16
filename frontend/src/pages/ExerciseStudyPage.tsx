import { useEffect, useId, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { ExerciseAccessNotice } from '../components/ExerciseAccessNotice'
import { PreferredSolutions } from '../components/PreferredSolutions'
import { NextExerciseButton } from '../components/NextExerciseButton'
import { api, ApiError } from '../lib/api'
import type { ExerciseStudy } from '../types/api'

export function ExerciseStudyPage() {
  const { sourceCode = 'bn', targetCode = 'en', exerciseId } = useParams()
  const { search } = useLocation()
  const { user, accessToken } = useAuth()
  const requestKey = JSON.stringify([sourceCode, targetCode, exerciseId, user?.user_id])
  const [load, setLoad] = useState<{
    key: string
    exercise: ExerciseStudy | null
    error: string
    requiresLogin: boolean
  }>({ key: '', exercise: null, error: '', requiresLogin: false })
  const listPath = `/practice/${sourceCode}/${targetCode}/exercises`
  const practicePath = `${listPath}/${exerciseId}`

  useEffect(() => {
    if (!exerciseId) return
    let cancelled = false
    api.studyExercise(sourceCode, targetCode, exerciseId, accessToken)
      .then((exercise) => {
        if (!cancelled) setLoad({ key: requestKey, exercise, error: '', requiresLogin: false })
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoad({
          key: requestKey,
          exercise: null,
          error: error instanceof Error ? error.message : 'Could not load this exercise.',
          requiresLogin: error instanceof ApiError && error.status === 401,
        })
      })
    return () => { cancelled = true }
  }, [sourceCode, targetCode, exerciseId, accessToken, requestKey])

  if (load.key !== requestKey) return <p className="status-message">Loading study exercise…</p>
  if (load.requiresLogin) return (
    <section className="practice-card">
      <ExerciseAccessNotice exercisePath={`${practicePath}/study${search}`} />
      <Link className="back-link" to={listPath + search}>← All exercises</Link>
    </section>
  )
  if (load.error || !load.exercise) return (
    <section className="practice-card">
      <p className="status-message error">{load.error || 'Exercise unavailable.'}</p>
      <Link className="back-link" to={listPath + search}>← All exercises</Link>
    </section>
  )
  return (
    <StudyContent key={requestKey} exercise={load.exercise} sourceCode={sourceCode} targetCode={targetCode} listPath={listPath + search} practicePath={practicePath + search} />
  )
}

function StudyContent({ exercise, sourceCode, targetCode, listPath, practicePath }: {
  exercise: ExerciseStudy
  sourceCode: string
  targetCode: string
  listPath: string
  practicePath: string
}) {
  const [showSolutions, setShowSolutions] = useState(false)
  const { search } = useLocation()
  const solutionsId = useId()
  const toggleId = useId()

  return (
    <section className="practice-card saved-result">
      <div className="practice-card-top">
        <Link className="back-link" to={listPath}>← All exercises</Link>
        <div className="practice-meta">
          <span className={`level-badge level-${exercise.level.toLowerCase()}`}>{exercise.level}</span>
          {exercise.topic_name && <span className="exercise-topic-badge">{exercise.topic_name}</span>}
        </div>
      </div>
      <p className="exercise-topic" lang={sourceCode}>#{exercise.exercise_id} · {exercise.title}</p>
      <h1>Exercise overview</h1>
      <div className="recognized-answer saved-result-source">
        <span>Question</span>
        <strong lang={sourceCode}>{exercise.source_text}</strong>
      </div>
      <div className="saved-result-accordion">
        <button
          id={toggleId}
          className="saved-result-toggle result-toggle"
          type="button"
          aria-expanded={showSolutions}
          aria-controls={solutionsId}
          onClick={() => setShowSolutions((visible) => !visible)}
        >
          Preferred solutions
          <span className="result-toggle-chevron" aria-hidden="true" />
        </button>
        <div
          id={solutionsId}
          className={`result-disclosure${showSolutions ? ' is-open' : ''}`}
          role="region"
          aria-labelledby={toggleId}
          aria-hidden={!showSolutions}
          inert={!showSolutions}
        >
          <div className="result-disclosure-content">
            <div className="translations">
              <PreferredSolutions solutions={exercise.preferred_solutions} solutionLevels={exercise.preferred_solution_levels} language={targetCode} />
            </div>
          </div>
        </div>
      </div>
      <p className="form-hint saved-result-note">The {exercise.time_limit_seconds}-second timer starts when you select Start timed practice.</p>
      <div className="button-row action-footer">
        <Link className="button" to={practicePath}>Start timed practice <span aria-hidden="true">→</span></Link>
        <NextExerciseButton key={search} sourceCode={sourceCode} targetCode={targetCode} exerciseId={exercise.exercise_id} />
        <Link className="button secondary" to={listPath}>All exercises</Link>
      </div>
    </section>
  )
}
