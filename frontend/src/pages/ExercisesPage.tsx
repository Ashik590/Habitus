import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { TimerPulseIcon } from '../components/EditorialIcons'
import { ExerciseAccessNotice, ExerciseLockIcon } from '../components/ExerciseAccessNotice'
import { api } from '../lib/api'
import { BENGALI_CODE, practiceExercisesPath, practiceLevels, readExerciseFilters } from '../lib/practice'
import { topics } from '../lib/topics'
import type { CefrLevel, ExerciseSummary, Language } from '../types/api'

const levels = ['All', ...practiceLevels] as const
const topicNameBySlug = new Map<string, string>(topics.map((topic) => [topic.slug, topic.name]))

const languageNames: Record<string, string> = {
  en: 'English',
  de: 'German',
  es: 'Spanish',
}

const progressOptions = [
  { value: 'all', label: 'All' },
  { value: 'true', label: 'Completed' },
  { value: 'false', label: 'To do' },
] as const

export function ExercisesPage() {
  const { sourceCode = 'bn', targetCode = 'en' } = useParams()
  const { user, isInitializing, updateTargetLanguage } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { level, topics: selectedTopics, completed } = readExerciseFilters(searchParams)
  const selectedLevel = level ?? 'All'
  const selectedCompletion = user ? completed : undefined
  const [topicsOpen, setTopicsOpen] = useState(false)
  const [topicSearch, setTopicSearch] = useState('')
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

  function updateLevel(nextLevel: CefrLevel | 'All') {
    const next = new URLSearchParams(searchParams)
    if (nextLevel === 'All') next.delete('level')
    else next.set('level', nextLevel)
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true })
  }

  function updateCompletion(value: string) {
    const next = new URLSearchParams(searchParams)
    if (value === 'all') next.delete('completed')
    else next.set('completed', value)
    setSearchParams(next, { replace: true })
  }

  function resetAllFilters() {
    const next = new URLSearchParams(searchParams)
    next.delete('level')
    next.delete('topic')
    next.delete('completed')
    setTopicSearch('')
    setSearchParams(next, { replace: true })
  }

  const targetLanguageName = practiceLanguages.find((language) => language.code === targetCode)?.name
    ?? languageNames[targetCode]
    ?? targetCode.toUpperCase()
  const activeFilterCount = (selectedLevel !== 'All' ? 1 : 0)
    + selectedTopics.length
    + (selectedCompletion !== undefined ? 1 : 0)
  const normalizedTopicSearch = topicSearch.trim().toLowerCase()
  const visibleTopics = normalizedTopicSearch
    ? topics.filter((topic) => topic.name.toLowerCase().includes(normalizedTopicSearch))
    : topics
  const currentCompletionValue = selectedCompletion === undefined ? 'all' : String(selectedCompletion)

  return (
    <section className="exercise-catalog">
      <Link className="back-link exercise-back-link" to={user ? '/profile' : { pathname: '/practice', search: searchParams.toString() }}>
        {user ? '← Language preferences' : '← Change languages'}
      </Link>
      <header className="dashboard-header exercise-dashboard-header">
        <div>
          <p className="eyebrow">{targetLanguageName} practice</p>
          <h1>{targetLanguageName} Exercises</h1>
          <p>
            Select an exercise to test your spoken translation under calibrated time limits.
            {!user && ' Try the public samples, or sign in to unlock all exercises.'}
          </p>
        </div>
        <div className="exercise-language-settings">
          <label className="dashboard-language-control">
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
      </header>

      <div className="exercise-browser">
        <aside className="topic-filter" aria-label="Exercise filters">
          <div className="exercise-filter-head">
            <div className="exercise-filter-title">
              <strong>Filters</strong>
              {activeFilterCount > 0 && (
                <span className="exercise-filter-badge" aria-label={`${activeFilterCount} active filters`}>
                  {activeFilterCount}
                </span>
              )}
            </div>
            {activeFilterCount > 0 && (
              <button className="exercise-filter-reset" type="button" onClick={resetAllFilters}>
                Reset all
              </button>
            )}
          </div>
          <div className="exercise-filter-levels">
            <p className="exercise-filter-label">CEFR Level</p>
            <div className="level-filter" aria-label="Filter by CEFR level">
              {levels.map((lvl) => {
                const levelClass = lvl === 'All' ? '' : `level-${lvl.toLowerCase()}`
                return (
                  <button
                    className={`${levelClass} ${lvl === selectedLevel ? 'active' : ''}`.trim()}
                    key={lvl}
                    type="button"
                    aria-pressed={lvl === selectedLevel}
                    onClick={() => updateLevel(lvl)}
                  >
                    {lvl !== 'All' && <span className="level-dot" aria-hidden="true" />}
                    <span>{lvl === 'All' ? 'All levels' : lvl}</span>
                  </button>
                )
              })}
            </div>
          </div>
          <div className={`exercise-filter-controls${user ? '' : ' guest'}`}>
            {user && (
              <div className="exercise-filter-progress">
                <span className="exercise-filter-label">Progress</span>
                <div className="progress-segment" role="group" aria-label="Filter by completion status">
                  {progressOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={currentCompletionValue === option.value ? 'active' : ''}
                      aria-pressed={currentCompletionValue === option.value}
                      onClick={() => updateCompletion(option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <button className="button secondary topic-filter-toggle" type="button" aria-expanded={topicsOpen} aria-controls="exercise-topic-filters" onClick={() => setTopicsOpen((open) => !open)}>
              Topics{selectedTopics.length ? ` (${selectedTopics.length})` : ''}
            </button>
          </div>
          <div id="exercise-topic-filters" className={topicsOpen ? 'topic-filter-panel is-open' : 'topic-filter-panel'}>
            <div className="topic-filter-panel-inner">
              <div className="topic-section-head">
                <span className="exercise-filter-label">
                  Topics{selectedTopics.length > 0 ? ` (${selectedTopics.length})` : ''}
                </span>
                {selectedTopics.length > 0 && (
                  <button className="topic-clear" type="button" onClick={() => updateTopics([])}>Clear</button>
                )}
              </div>
              <div className="topic-search-box">
                <input
                  type="search"
                  value={topicSearch}
                  onChange={(event) => setTopicSearch(event.target.value)}
                  placeholder="Search 25 topics…"
                  aria-label="Search topics"
                />
                {topicSearch && (
                  <button
                    className="topic-search-clear"
                    type="button"
                    aria-label="Clear topic search"
                    onClick={() => setTopicSearch('')}
                  >
                    ×
                  </button>
                )}
              </div>
              <div className="topic-filter-content">
                <fieldset>
                  <legend className="sr-only">Filter by topic</legend>
                  {visibleTopics.length === 0 ? (
                    <p className="topic-search-empty">No matching topics.</p>
                  ) : (
                    visibleTopics.map((topic) => (
                      <label className="topic-option" key={topic.slug}>
                        <input
                          type="checkbox"
                          checked={selectedTopics.includes(topic.slug)}
                          onChange={(event) => updateTopics(event.target.checked
                            ? [...selectedTopics, topic.slug]
                            : selectedTopics.filter((slug) => slug !== topic.slug))}
                        />
                        <span>{topic.name}</span>
                      </label>
                    ))
                  )}
                </fieldset>
              </div>
            </div>
          </div>
        </aside>

        <div className="exercise-browser-results">
          {isInitializing ? (
            <ExerciseSkeleton />
          ) : (
            <ExerciseResults
              key={`${sourceCode}:${targetCode}:${user?.user_id ?? 'guest'}`}
              sourceCode={sourceCode}
              targetCode={targetCode}
              level={selectedLevel}
              completed={selectedCompletion}
              selectedTopics={selectedTopics}
              topicQuery={new URLSearchParams(selectedTopics.map((slug) => ['topic', slug])).toString()}
              onRemoveLevel={() => updateLevel('All')}
              onRemoveCompletion={() => updateCompletion('all')}
              onRemoveTopic={(slug) => updateTopics(selectedTopics.filter((item) => item !== slug))}
              clearTopics={() => updateTopics([])}
              onResetAll={resetAllFilters}
            />
          )}
        </div>
      </div>
    </section>
  )
}

function ExerciseSkeleton({ exiting = false }: { exiting?: boolean }) {
  return (
    <div
      className={`exercise-skeleton-wrap${exiting ? ' is-exiting' : ''}`}
      role={exiting ? undefined : 'status'}
      aria-busy={exiting ? undefined : true}
      aria-label={exiting ? undefined : 'Loading exercises'}
      aria-hidden={exiting || undefined}
    >
      <div className="exercise-results-bar">
        <p className="exercise-results-count">Loading catalog…</p>
      </div>
      <div className="exercise-list" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((item) => (
          <div className="exercise-row exercise-skeleton-row" key={item}>
            <span className="exercise-skeleton-block exercise-skeleton-badge" />
            <div className="exercise-skeleton-body">
              <span className="exercise-skeleton-block exercise-skeleton-title" />
              <span className="exercise-skeleton-block exercise-skeleton-meta" />
            </div>
            <span className="exercise-skeleton-block exercise-skeleton-pill" />
            <span className="exercise-skeleton-block exercise-skeleton-arrow" />
          </div>
        ))}
      </div>
    </div>
  )
}

function ExerciseResults({
  sourceCode,
  targetCode,
  level,
  completed,
  selectedTopics,
  topicQuery,
  onRemoveLevel,
  onRemoveCompletion,
  onRemoveTopic,
  clearTopics,
  onResetAll,
}: {
  sourceCode: string
  targetCode: string
  level: CefrLevel | 'All'
  completed?: boolean
  selectedTopics: string[]
  topicQuery: string
  onRemoveLevel: () => void
  onRemoveCompletion: () => void
  onRemoveTopic: (slug: string) => void
  clearTopics: () => void
  onResetAll: () => void
}) {
  const { accessToken, user } = useAuth()
  const { search } = useLocation()
  const selectedLevel = level === 'All' ? undefined : level
  const pageSize = user ? 50 : 20
  const queryKey = JSON.stringify([
    sourceCode,
    targetCode,
    user?.user_id ?? null,
    selectedLevel ?? 'All',
    topicQuery,
    completed ?? null,
  ])
  const [catalogState, setCatalogState] = useState<{
    queryKey: string | null
    items: ExerciseSummary[]
    total: number
    error: string
  }>({
    queryKey: null,
    items: [],
    total: 0,
    error: '',
  })
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadMoreError, setLoadMoreError] = useState('')
  const [skeletonMounted, setSkeletonMounted] = useState(false)

  const isInitialLoading = catalogState.queryKey === null
  const isUpdating = !isInitialLoading && catalogState.queryKey !== queryKey
  const exercises = catalogState.items
  const total = catalogState.total
  const error = catalogState.error

  useEffect(() => {
    let cancelled = false
    const topicsParam = new URLSearchParams(topicQuery).getAll('topic')
    api.getExercises(sourceCode, targetCode, accessToken, selectedLevel, 0, pageSize, topicsParam, completed)
      .then((response) => {
        if (!cancelled) {
          setLoadMoreError('')
          setCatalogState({
            queryKey,
            items: response.items,
            total: response.total,
            error: '',
          })
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setCatalogState((prev) => ({
            queryKey,
            items: prev.queryKey === null ? [] : prev.items,
            total: prev.queryKey === null ? 0 : prev.total,
            error: requestError instanceof Error ? requestError.message : 'Could not load exercises.',
          }))
        }
      })
    return () => { cancelled = true }
  }, [accessToken, pageSize, queryKey, selectedLevel, sourceCode, targetCode, topicQuery, completed])

  useEffect(() => {
    if (isInitialLoading) {
      const showTimer = window.setTimeout(() => setSkeletonMounted(true), 120)
      return () => window.clearTimeout(showTimer)
    }
    if (!skeletonMounted) return
    const hideTimer = window.setTimeout(() => setSkeletonMounted(false), 240)
    return () => window.clearTimeout(hideTimer)
  }, [isInitialLoading, skeletonMounted])

  async function handleLoadMore() {
    if (loadingMore || isUpdating || exercises.length >= total) return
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
      setCatalogState((prev) => (
        prev.queryKey === queryKey
          ? { ...prev, items: [...prev.items, ...response.items], total: response.total }
          : prev
      ))
    } catch (err: unknown) {
      setLoadMoreError(err instanceof Error ? err.message : 'Could not load more exercises.')
    } finally {
      setLoadingMore(false)
    }
  }

  const [pendingExercise, setPendingExercise] = useState<ExerciseSummary | null>(null)
  const pendingIsLocked = pendingExercise !== null && !user
    && (pendingExercise.is_locked || !pendingExercise.is_public)

  useEffect(() => {
    if (!pendingExercise) return
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setPendingExercise(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [pendingExercise])

  const hasFilters = level !== 'All' || completed !== undefined || selectedTopics.length > 0
  const isSkeletonExiting = !isInitialLoading && skeletonMounted

  return (
    <div className="exercise-results-stage">
      {!isInitialLoading && (
        <div className={`exercise-results-content${isUpdating ? ' is-updating' : ''}`}>
          <div className="exercise-results-bar">
            <p className="exercise-results-count">
              {error ? (
                'Unable to load catalog'
              ) : exercises.length === 0 ? (
                '0 matching exercises'
              ) : (
                <>
                  Showing <strong>{exercises.length}</strong> of <strong>{total}</strong> {total === 1 ? 'exercise' : 'exercises'}
                </>
              )}
            </p>

            {hasFilters && (
              <div className="exercise-active-chips" aria-label="Active filters">
                {level !== 'All' && (
                  <button className="exercise-active-chip" type="button" onClick={onRemoveLevel}>
                    <span>Level: {level}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                )}
                {completed !== undefined && (
                  <button className="exercise-active-chip" type="button" onClick={onRemoveCompletion}>
                    <span>{completed ? 'Completed' : 'Not completed'}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                )}
                {selectedTopics.map((slug) => (
                  <button className="exercise-active-chip" key={slug} type="button" onClick={() => onRemoveTopic(slug)}>
                    <span>{topicNameBySlug.get(slug) ?? slug}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {error && <p className="status-message error">{error}</p>}
          {!error && exercises.length === 0 && (
            <div className="status-message exercise-empty-state">
              <p>No exercises match these filters for this language.</p>
              {hasFilters && (
                <div className="exercise-empty-actions">
                  {selectedTopics.length > 0 && (
                    <button className="button secondary small" type="button" onClick={clearTopics}>Clear topics</button>
                  )}
                  <button className="button small" type="button" onClick={onResetAll}>Show all exercises</button>
                </div>
              )}
            </div>
          )}

          {exercises.length > 0 && (
            <div className="exercise-list">
              {exercises.map((exercise) => {
                const isLocked = !user && (exercise.is_locked || !exercise.is_public)
                const isCompleted = Boolean(user && exercise.completed)
                return (
                  <button
                    className={`exercise-row exercise-row-btn ${isCompleted ? 'completed' : ''} ${isLocked ? 'locked' : ''}`}
                    key={exercise.exercise_id}
                    type="button"
                    onClick={() => setPendingExercise(exercise)}
                    aria-label={isLocked ? `Exercise #${exercise.exercise_id}: ${exercise.title}, ${exercise.level}, log in to unlock` : undefined}
                  >
                <span className={`level-badge level-${exercise.level.toLowerCase()}`}>{exercise.level}</span>
                <span className="exercise-title">
                  <span className="exercise-name" lang={sourceCode}>
                    <span className="exercise-id-tag">#{exercise.exercise_id}</span>
                    {exercise.title}
                  </span>
                  <span className="exercise-meta-line">
                    <span className="exercise-time-pill">
                      <TimerPulseIcon />
                      {exercise.time_limit_seconds}s limit
                    </span>
                    {isLocked && <span className="exercise-unlock-hint">Log in to unlock</span>}
                  </span>
                </span>
                {user && (isCompleted ? (
                  <span className="exercise-progress completed-badge">
                    ✓ {exercise.overall_score}%
                  </span>
                ) : (
                  <span className="exercise-progress exercise-status-pill">Not started</span>
                ))}
                {!user && isLocked && (
                  <span className="exercise-progress exercise-locked-pill">Members</span>
                )}
                <span className="row-arrow" aria-hidden="true">{isLocked ? <ExerciseLockIcon /> : '→'}</span>
              </button>
            )
          })}
        </div>
      )}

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
        </div>
      )}

      {skeletonMounted && <ExerciseSkeleton exiting={isSkeletonExiting} />}

      {pendingExercise && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) setPendingExercise(null)
          }}
        >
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
                <h2 id="modal-title" className="exercise-topic" lang={sourceCode}>
                  <span className="exercise-id-tag">#{pendingExercise.exercise_id}</span> {pendingExercise.title}
                </h2>
                <div className="exercise-modal-stats">
                  <div className="exercise-modal-stat">
                    <span>Countdown</span>
                    <strong>{pendingExercise.time_limit_seconds} seconds</strong>
                  </div>
                  <div className="exercise-modal-stat">
                    <span>Status</span>
                    <strong>{user && pendingExercise.completed ? `Score · ${pendingExercise.overall_score}%` : 'Ready to record'}</strong>
                  </div>
                </div>
                <div className="modal-body">
                  {user && pendingExercise.completed && (
                    <p>Review your saved feedback or practise again. A new valid evaluation replaces your previous score.</p>
                  )}
                  <p className="modal-hint">
                    Speak and submit your translation before the clock reaches zero, or study preferred solutions first.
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
    </div>
  )
}

