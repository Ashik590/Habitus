import { useEffect, useState, type CSSProperties } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { ExerciseAccessNotice, ExerciseLockIcon } from '../components/ExerciseAccessNotice'
import { api } from '../lib/api'
import { BENGALI_CODE, practiceExercisesPath, practiceLevels, readExerciseFilters } from '../lib/practice'
import { topics } from '../lib/topics'
import type { CefrLevel, ExerciseSummary, Language } from '../types/api'

const levels = ['All', ...practiceLevels] as const
const languageNames: Record<string, string> = {
  en: 'English',
  de: 'German',
  es: 'Spanish',
}

export function ExercisesPage() {
  const { sourceCode = 'bn', targetCode = 'en' } = useParams()
  const { user, isInitializing, updateTargetLanguage } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { level, topics: selectedTopics, completed } = readExerciseFilters(searchParams)
  const selectedLevel = level ?? 'All'
  const selectedCompletion = user ? completed : undefined
  const [topicsOpen, setTopicsOpen] = useState(false)
  const [practiceLanguages, setPracticeLanguages] = useState<Language[]>([])
  const [savingLanguage, setSavingLanguage] = useState(false)
  const [languageError, setLanguageError] = useState('')

  useEffect(() => {
    let cancelled = false
    api.getLanguages()
      .then((languages) => {
        if (!cancelled) {
          setPracticeLanguages(languages.filter((language) => language.code !== BENGALI_CODE))
        }
      })
      .catch(() => {
        if (!cancelled) setLanguageError('Could not load practice languages.')
      })
    return () => { cancelled = true }
  }, [])

  async function changePracticeLanguage(code: string) {
    if (savingLanguage || code === targetCode || !practiceLanguages.some((language) => language.code === code)) return
    setLanguageError('')
    navigate({ pathname: practiceExercisesPath(code), search: searchParams.toString() })
    if (!user || user.target_language.code === code) return

    setSavingLanguage(true)
    try {
      await updateTargetLanguage(code)
    } catch {
      setLanguageError('Could not save this language as your preference.')
    } finally {
      setSavingLanguage(false)
    }
  }

  function updateTopics(slugs: string[]) {
    const next = new URLSearchParams(searchParams)
    next.delete('topic')
    for (const slug of slugs) next.append('topic', slug)
    setSearchParams(next, { replace: true })
  }

  function updateLevel(level: CefrLevel | 'All') {
    const next = new URLSearchParams(searchParams)
    if (level === 'All') next.delete('level')
    else next.set('level', level)
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true })
  }

  function updateCompletion(value: string) {
    const next = new URLSearchParams(searchParams)
    if (value === 'all') next.delete('completed')
    else next.set('completed', value)
    setSearchParams(next, { replace: true })
  }

  const targetLanguageName = practiceLanguages.find((language) => language.code === targetCode)?.name
    ?? languageNames[targetCode]
    ?? targetCode.toUpperCase()
  const filterKey = JSON.stringify([sourceCode, targetCode, user?.user_id, selectedLevel, selectedTopics, selectedCompletion])

  return (
    <section className="exercise-catalog">
      <div className="page-heading exercise-page-heading">
        <div>
          <Link className="back-link" to={user ? '/profile' : { pathname: '/practice', search: searchParams.toString() }}>
            {user ? '← Language preferences' : '← Change languages'}
          </Link>
          <p className="eyebrow page-kicker">{targetLanguageName} practice</p>
          <h1>Exercises</h1>
          <p className="heading-copy">Select an exercise to test your spoken translation under calibrated time limits.</p>
          {!user && <p className="form-hint">Try the public samples, or sign in to unlock all exercises.</p>}
        </div>
        <div className="exercise-language-settings">
          <label className="dashboard-language-control exercise-language-control">
            <span>Practice language</span>
            <select value={targetCode} onChange={(event) => void changePracticeLanguage(event.target.value)} disabled={savingLanguage || practiceLanguages.length === 0}>
              {!practiceLanguages.some((language) => language.code === targetCode) && (
                <option value={targetCode}>{targetLanguageName}</option>
              )}
              {practiceLanguages.map((language) => (
                <option value={language.code} key={language.code}>{language.name}</option>
              ))}
            </select>
          </label>
          {languageError && <p className="form-hint exercise-language-error" role="status">{languageError}</p>}
        </div>
      </div>
      <div className="exercise-browser">
        <aside className="topic-filter" aria-label="Exercise filters">
          <div className="exercise-filter-levels">
            <p className="exercise-filter-label">Level</p>
            <div className="level-filter" aria-label="Filter by CEFR level">
              {levels.map((level) => (
                <button className={level === selectedLevel ? 'active' : ''} key={level} type="button" aria-pressed={level === selectedLevel} onClick={() => updateLevel(level)}>{level}</button>
              ))}
            </div>
          </div>
          <div className={`exercise-filter-controls${user ? '' : ' guest'}`}>
            {user && (
              <label className="exercise-filter-progress">
                <span className="exercise-filter-label">Progress</span>
                <select value={selectedCompletion === undefined ? 'all' : String(selectedCompletion)} onChange={(event) => updateCompletion(event.target.value)}>
                  <option value="all">All exercises</option>
                  <option value="true">Completed</option>
                  <option value="false">Not completed</option>
                </select>
              </label>
            )}
            <button className="button secondary topic-filter-toggle" type="button" aria-expanded={topicsOpen} aria-controls="exercise-topic-filters" onClick={() => setTopicsOpen((open) => !open)}>
              Topics{selectedTopics.length ? ` (${selectedTopics.length})` : ''}
            </button>
          </div>
          <div id="exercise-topic-filters" className={topicsOpen ? 'topic-filter-panel is-open' : 'topic-filter-panel'}>
            <div className="topic-filter-content">
              <fieldset>
                <legend>Filter by topic</legend>
                {selectedTopics.length > 0 && (
                  <button className="back-link topic-clear" type="button" onClick={() => updateTopics([])}>Clear topics</button>
                )}
                {topics.map((topic) => (
                  <label className="topic-option" key={topic.slug}>
                    <input
                      type="checkbox"
                      checked={selectedTopics.includes(topic.slug)}
                      onChange={(event) => updateTopics(event.target.checked
                        ? [...selectedTopics, topic.slug]
                        : selectedTopics.filter((slug) => slug !== topic.slug))}
                    />
                    {topic.name}
                  </label>
                ))}
              </fieldset>
            </div>
          </div>
        </aside>
        <div className="exercise-browser-results">
          {isInitializing ? <p className="status-message" role="status">Loading exercises…</p> : (
            <ExerciseResults key={filterKey} sourceCode={sourceCode} targetCode={targetCode} level={selectedLevel} completed={selectedCompletion} topicQuery={new URLSearchParams(selectedTopics.map((slug) => ['topic', slug])).toString()} clearTopics={() => updateTopics([])} />
          )}
        </div>
      </div>
    </section>
  )
}

function ExerciseResults({ sourceCode, targetCode, level, completed, topicQuery, clearTopics }: {
  sourceCode: string
  targetCode: string
  level: CefrLevel | 'All'
  completed?: boolean
  topicQuery: string
  clearTopics: () => void
}) {
  const { accessToken, user } = useAuth()
  const { search } = useLocation()
  const selectedLevel = level === 'All' ? undefined : level
  const pageSize = user ? 50 : 20
  const [exercises, setExercises] = useState<ExerciseSummary[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [loadMoreError, setLoadMoreError] = useState('')

  useEffect(() => {
    let cancelled = false
    const topics = new URLSearchParams(topicQuery).getAll('topic')
    api.getExercises(sourceCode, targetCode, accessToken, selectedLevel, 0, pageSize, topics, completed)
      .then((response) => {
        if (!cancelled) {
          setExercises(response.items)
          setTotal(response.total)
          setError('')
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load exercises.')
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [accessToken, pageSize, selectedLevel, sourceCode, targetCode, topicQuery, completed])

  async function handleLoadMore() {
    if (loadingMore || exercises.length >= total) return
    setLoadingMore(true)
    setLoadMoreError('')
    try {
      const response = await api.getExercises(
        sourceCode,
        targetCode,
        accessToken,
        selectedLevel,
        exercises.length,
        pageSize,
        new URLSearchParams(topicQuery).getAll('topic'),
        completed,
      )
      setExercises((prev) => [...prev, ...response.items])
      setTotal(response.total)
    } catch (err: unknown) {
      setLoadMoreError(err instanceof Error ? err.message : 'Could not load more exercises.')
    } finally {
      setLoadingMore(false)
    }
  }

  const [pendingExercise, setPendingExercise] = useState<ExerciseSummary | null>(null)
  const pendingIsLocked = pendingExercise !== null && !user
    && (pendingExercise.is_locked || !pendingExercise.is_public)

  return (
    <>
      {loading && <p className="status-message" role="status">Loading exercises…</p>}
      {error && <p className="status-message error">{error}</p>}
      {!loading && !error && exercises.length === 0 && (
        <div className="status-message">
          No exercises match these filters for this language.
          {topicQuery && <button className="back-link topic-clear" type="button" onClick={clearTopics}>Clear topics</button>}
        </div>
      )}
      <div className="exercise-list">
        {exercises.map((exercise, index) => {
          const isLocked = !user && (exercise.is_locked || !exercise.is_public)
          return (
            <button
              className={`exercise-row exercise-row-btn ${user && exercise.completed ? 'completed' : ''} ${isLocked ? 'locked' : ''}`}
              key={exercise.exercise_id}
              type="button"
              style={{ '--stagger': `${Math.min(index, 10) * 28}ms` } as CSSProperties}
              onClick={() => setPendingExercise(exercise)}
              aria-label={isLocked ? `Exercise #${exercise.exercise_id}: ${exercise.title}, ${exercise.level}, log in to unlock` : undefined}
            >
              <span className={`level-badge level-${exercise.level.toLowerCase()}`}>{exercise.level}</span>
              <span className="exercise-title">
                <span className="exercise-name" lang={sourceCode}>#{exercise.exercise_id} · {exercise.title}</span>
                <small>
                  {exercise.time_limit_seconds}s limit
                  {isLocked && <span className="exercise-unlock-hint"> · Log in to unlock</span>}
                </small>
              </span>
              {user && (exercise.completed ? (
                <span className="exercise-progress completed-badge">
                  ✓ {exercise.overall_score}%
                </span>
              ) : (
                <span className="exercise-progress">Not started</span>
              ))}
              <span className="row-arrow" aria-hidden="true">{isLocked ? <ExerciseLockIcon /> : '→'}</span>
            </button>
          )
        })}
      </div>

      {exercises.length < total && (
        <div className="load-more-container">
          <button
            className="button secondary load-more-btn"
            type="button"
            onClick={handleLoadMore}
            disabled={loadingMore}
          >
            {loadingMore ? 'Loading more exercises…' : `Show more exercises (${exercises.length} of ${total})`}
          </button>
          {loadMoreError && <p className="status-message error load-more-error">{loadMoreError}</p>}
        </div>
      )}

      {pendingExercise && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div className="modal-card exercise-modal">
            {pendingIsLocked ? (
              <>
                <ExerciseAccessNotice
                  headingId="modal-title"
                  exercisePath={`/practice/${sourceCode}/${targetCode}/exercises/${pendingExercise.exercise_id}${search}`}
                />
                <div className="modal-actions">
                  <button className="button secondary" type="button" onClick={() => setPendingExercise(null)}>Back to exercises</button>
                </div>
              </>
            ) : (
              <>
                <div className="modal-header">
                  <span className={`level-badge level-${pendingExercise.level.toLowerCase()}`}>{pendingExercise.level}</span>
                  <p className="eyebrow">{user && pendingExercise.completed ? 'Completed exercise' : 'Timed Practice Session'}</p>
                </div>
                <h2 id="modal-title" className="exercise-topic" lang={sourceCode}>#{pendingExercise.exercise_id} · {pendingExercise.title}</h2>
                <div className="modal-body">
                  {user && pendingExercise.completed && (
                    <p>Your latest score is <strong>{pendingExercise.overall_score}%</strong>. Review your saved result or practise again. A new valid result replaces the previous one.</p>
                  )}
                  <p>
                    Starting timed practice begins the <strong>{pendingExercise.time_limit_seconds}-second countdown</strong>.
                  </p>
                  <p className="modal-hint">
                    Submit your spoken translation before the clock reaches zero, or study the question and preferred solutions first.
                  </p>
                </div>
                <div className="modal-actions">
                  <button className="button secondary" type="button" onClick={() => setPendingExercise(null)}>
                    Cancel
                  </button>
                  <Link
                    className="button secondary"
                    to={`/practice/${sourceCode}/${targetCode}/exercises/${pendingExercise.exercise_id}/${user && pendingExercise.completed ? 'result' : 'study'}${search}`}
                    onClick={() => setPendingExercise(null)}
                  >
                    Study exercise
                  </Link>
                  <Link
                    className="button button-sheen"
                    to={`/practice/${sourceCode}/${targetCode}/exercises/${pendingExercise.exercise_id}${search}`}
                    onClick={() => setPendingExercise(null)}
                  >
                    {user && pendingExercise.completed ? 'Practise again' : "I'm Ready · Start"}
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
