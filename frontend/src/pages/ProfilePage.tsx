import { useEffect, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router-dom'
import defaultProfileAvatar from '../assets/default-profile-avatar.svg'
import { useAuth } from '../auth/useAuth'
import {
  CompassTargetIcon,
  MicIcon,
  SparkleBadgeIcon,
  TrendUpIcon,
} from '../components/EditorialIcons'
import { ExerciseHistory } from '../components/ExerciseHistory'
import { ActivityCalendar } from '../components/ActivityCalendar'
import { ScoreBar } from '../components/ScoreBar'
import { SkillRadar } from '../components/SkillRadar'
import { api, resolveMediaUrl } from '../lib/api'
import { optimizeProfilePicture } from '../lib/image'
import { BENGALI_CODE, hasBengaliPractice, practiceExercisesPath } from '../lib/practice'
import type { CefrLevel, Language, Statistics } from '../types/api'

const CEFR_LABELS: Record<CefrLevel, string> = {
  A1: 'Beginner',
  A2: 'Elementary',
  B1: 'Intermediate',
  B2: 'Upper Int.',
  C1: 'Advanced',
  C2: 'Mastery',
}

export function ProfilePage() {
  const {
    accessToken,
    user,
    updateTargetLanguage,
    updateProfilePicture,
    removeProfilePicture,
  } = useAuth()
  const [languages, setLanguages] = useState<Language[]>([])
  const [statistics, setStatistics] = useState<Statistics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statisticsError, setStatisticsError] = useState('')
  const [pictureError, setPictureError] = useState('')
  const [updatingPicture, setUpdatingPicture] = useState(false)
  const [updatingLanguages, setUpdatingLanguages] = useState(false)

  useEffect(() => {
    api.getLanguages().then(setLanguages).catch(() => undefined)
  }, [])

  const targetLanguages = languages.filter((language) => language.code !== BENGALI_CODE)
  const selectedTargetCode = user && hasBengaliPractice(user) ? user.target_language.code : ''

  useEffect(() => {
    if (!accessToken || !selectedTargetCode) return
    let cancelled = false
    api.getStatistics(BENGALI_CODE, selectedTargetCode, accessToken)
      .then((response) => {
        if (!cancelled) {
          setStatistics(response)
          setStatisticsError('')
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setStatistics(null)
          setStatisticsError(requestError instanceof Error ? requestError.message : 'Could not load statistics.')
        }
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [accessToken, selectedTargetCode])

  const selectedLanguage = languages.find((language) => language.code === selectedTargetCode)
  const selectedLanguageName = selectedLanguage?.name ?? user?.target_language.name ?? selectedTargetCode.toUpperCase()
  const profilePictureUrl = user?.profile_picture_url
    ? resolveMediaUrl(user.profile_picture_url)
    : defaultProfileAvatar
  const hasCustomProfilePicture = Boolean(user?.profile_picture_url)
  const totalExercises = statistics?.level_scores.reduce(
    (total, level) => total + level.exercises_available,
    0,
  ) ?? 0
  const predictedCompetencyScore = statistics
    ? statistics.level_scores.reduce(
        (total, level) => total + (level.current_score ?? 0),
        0,
      ) / 60
    : 0
  const metricEntries = statistics
    ? ([
        ['Accuracy', statistics.dimension_averages.accuracy],
        ['Grammar', statistics.dimension_averages.grammar],
        ['Naturalness', statistics.dimension_averages.naturalness],
        ['Fluency', statistics.dimension_averages.fluency],
      ] as [string, number | null][]).filter((entry): entry is [string, number] => entry[1] !== null)
    : []
  const sortedMetrics = [...metricEntries].sort((a, b) => b[1] - a[1])
  const strongestMetric = sortedMetrics[0] ?? null
  const focusMetric = sortedMetrics.length > 1 ? sortedMetrics[sortedMetrics.length - 1] : null
  const averageMetricScore = metricEntries.length > 0
    ? metricEntries.reduce((total, [, score]) => total + score, 0) / metricEntries.length
    : null
  const completionRate = statistics && totalExercises > 0
    ? Math.round((statistics.exercises_completed / totalExercises) * 100)
    : 0
  const activeLevelsCount = statistics
    ? statistics.level_scores.filter((level) => level.exercises_completed > 0).length
    : 0

  async function selectLanguage(code: string) {
    setLoading(true)
    setError('')
    setStatisticsError('')
    setUpdatingLanguages(true)
    try {
      await updateTargetLanguage(code)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update target language.')
      setLoading(false)
    } finally {
      setUpdatingLanguages(false)
    }
  }

  async function handleProfilePictureChange(event: ChangeEvent<HTMLInputElement>) {
    const picture = event.target.files?.[0]
    event.target.value = ''
    if (!picture) return
    if (picture.size > 5 * 1024 * 1024) {
      setPictureError('Choose an image that is 5 MB or smaller.')
      return
    }

    setUpdatingPicture(true)
    setPictureError('')
    try {
      const optimizedPicture = await optimizeProfilePicture(picture)
      await updateProfilePicture(optimizedPicture)
    } catch (requestError) {
      setPictureError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not update your profile picture.',
      )
    } finally {
      setUpdatingPicture(false)
    }
  }

  async function handleProfilePictureRemoval() {
    setUpdatingPicture(true)
    setPictureError('')
    try {
      await removeProfilePicture()
    } catch (requestError) {
      setPictureError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not remove your profile picture.',
      )
    } finally {
      setUpdatingPicture(false)
    }
  }

  return (
    <section className="profile-page">
      <header className="dashboard-header">
        <div>
          <p className="eyebrow">Performance overview</p>
          <h1>Learning Dashboard</h1>
          <p>
            {selectedTargetCode
              ? `Review your ${selectedLanguageName} speaking progress and see where to focus your next practice session.`
              : 'Review your speaking progress and see where to focus your next practice session.'}
          </p>
        </div>
        <label className="dashboard-language-control">
          <span>Practice language</span>
          <select value={selectedTargetCode} onChange={(event) => void selectLanguage(event.target.value)} disabled={updatingLanguages || targetLanguages.length === 0}>
            <option value="" disabled>Choose a language</option>
            {selectedTargetCode && !targetLanguages.some((language) => language.code === selectedTargetCode) && (
              <option value={selectedTargetCode}>{user?.target_language.name}</option>
            )}
            {targetLanguages.map((language) => (
              <option value={language.code} key={language.code}>{language.name}</option>
            ))}
          </select>
        </label>
      </header>

      <div className="profile-layout">
        <aside className="profile-sidebar">
          <div className="personal-info-card">
            <div className="personal-hero">
              <div className={hasCustomProfilePicture ? 'user-avatar' : 'user-avatar user-avatar-default'} aria-hidden="true">
                <img src={profilePictureUrl} width={96} height={96} decoding="async" alt="" />
              </div>
              <div>
                <span className="account-status">Active learner</span>
                <h3 className="profile-name">{user?.name ?? 'User Profile'}</h3>
                <p>{user?.username ? `@${user.username}` : 'Personal account'}</p>
              </div>
            </div>
            <div className="profile-photo-control">
              <div>
                <strong>Profile picture</strong>
                <span>JPEG, PNG, or WebP · 5 MB max (auto-optimized)</span>
              </div>
              <div className="profile-photo-actions">
                <label className="profile-photo-button">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => void handleProfilePictureChange(event)}
                    disabled={updatingPicture}
                  />
                  {updatingPicture
                    ? 'Updating…'
                    : hasCustomProfilePicture ? 'Change' : 'Upload'}
                </label>
                {hasCustomProfilePicture && (
                  <button
                    className="profile-photo-remove"
                    type="button"
                    onClick={() => void handleProfilePictureRemoval()}
                    disabled={updatingPicture}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
            {pictureError && (
              <p className="profile-photo-error" role="alert">{pictureError}</p>
            )}
            <dl className="info-list">
              <div className="info-item">
                <dt>Full name</dt>
                <dd>{user?.name ?? '—'}</dd>
              </div>
              <div className="info-item">
                <dt>Username</dt>
                <dd>{user?.username ?? '—'}</dd>
              </div>
              <div className="info-item">
                <dt>Email</dt>
                <dd>{user?.email ?? 'Not provided'}</dd>
              </div>
              <div className="info-item">
                <dt>Practice language</dt>
                <dd>
                  {selectedTargetCode ? (
                    <span className="sidebar-language-chip">বাংলা → {user?.target_language.name}</span>
                  ) : (
                    'Choose a language above'
                  )}
                </dd>
              </div>
            </dl>
            {selectedTargetCode && (
              <Link className="profile-practice-link" to={practiceExercisesPath(selectedTargetCode)}>
                Continue practising <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
        </aside>

        <div className="profile-main">
          {error && <p className="status-message error">{error}</p>}
          {statisticsError && <p className="status-message error">{statisticsError}</p>}
          {!selectedTargetCode && <p className="status-message">Choose a language to start practising with Bangla prompts.</p>}
          {selectedTargetCode && loading && !error && !statisticsError && <p className="status-message">Loading your progress…</p>}

          {selectedTargetCode && !loading && statistics && (
            <>
              <section className="dashboard-summary" aria-label="Practice summary">
                <article className="summary-card summary-card-primary">
                  <div className="summary-card-top">
                    <span>Exercises completed</span>
                    <span className="summary-card-icon" aria-hidden="true"><MicIcon width={16} height={16} /></span>
                  </div>
                  <div>
                    <strong>{statistics.exercises_completed}</strong>
                    <small>of {totalExercises} total prompts</small>
                  </div>
                </article>
                <article className="summary-card">
                  <div className="summary-card-top">
                    <span>Course completion</span>
                    <span className="summary-card-icon" aria-hidden="true"><TrendUpIcon width={16} height={16} /></span>
                  </div>
                  <div>
                    <strong>{completionRate}%</strong>
                    <div className="summary-mini-track" aria-hidden="true">
                      <span className="summary-mini-fill" style={{ width: `${completionRate}%` }} />
                    </div>
                    <small>{statistics.exercises_completed} of {totalExercises} done</small>
                  </div>
                </article>
                <article className="summary-card">
                  <div className="summary-card-top">
                    <span>Average metric score</span>
                    <span className="summary-card-icon" aria-hidden="true"><SparkleBadgeIcon width={16} height={16} /></span>
                  </div>
                  <div>
                    <strong>{averageMetricScore === null ? '—' : `${averageMetricScore.toFixed(1)}%`}</strong>
                    <small>
                      {strongestMetric
                        ? `Top: ${strongestMetric[0]} (${strongestMetric[1].toFixed(1)}%)`
                        : 'across speaking skills'}
                    </small>
                  </div>
                </article>
                <article className="summary-card">
                  <div className="summary-card-top">
                    <span>Predicted competency</span>
                    <span className="summary-card-icon" aria-hidden="true"><CompassTargetIcon width={16} height={16} /></span>
                  </div>
                  <div>
                    <strong>{predictedCompetencyScore.toFixed(1)}<small>/10</small></strong>
                    <div className="competency-level-pips" aria-hidden="true">
                      {statistics.level_scores.map((level) => (
                        <span
                          key={level.level}
                          className={`competency-pip level-${level.level.toLowerCase()}${level.exercises_completed > 0 ? ' active' : ''}`}
                          title={`${level.level}: ${level.exercises_completed}/${level.exercises_available}`}
                        />
                      ))}
                    </div>
                    <small>equal weight across A1–C2</small>
                  </div>
                </article>
              </section>

              <section className="analytics-section" aria-labelledby="speaking-performance-title">
                <div className="analytics-heading">
                  <div>
                    <p className="eyebrow">Spoken practice</p>
                    <h2 id="speaking-performance-title">Speaking Performance</h2>
                  </div>
                  <span className="language-pill">{selectedLanguageName}</span>
                </div>

                <div className="dashboard-grid">
                  <article className="chart-card level-chart-card">
                    <div className="chart-heading">
                      <div>
                        <p className="chart-kicker">CEFR progression</p>
                        <h3>Performance by level</h3>
                      </div>
                      <span className="chart-caption">A1–C2</span>
                    </div>
                    <div className="bar-chart">
                      {statistics.level_scores.map((level) => (
                        <Link
                          key={level.level}
                          className="level-bar-link"
                          to={`${practiceExercisesPath(selectedTargetCode)}?${new URLSearchParams({ level: level.level })}`}
                        >
                          <ScoreBar
                            label={level.level}
                            tag={CEFR_LABELS[level.level]}
                            score={level.current_score}
                            detail={`${level.exercises_completed} of ${level.exercises_available} completed`}
                            level={level.level}
                          />
                        </Link>
                      ))}
                    </div>
                    <footer className="chart-card-footer">
                      <span>{activeLevelsCount} of {statistics.level_scores.length} CEFR tiers started</span>
                      <span className="chart-footer-hint">Click any level to practise →</span>
                    </footer>
                  </article>

                  <article className="chart-card dimension-chart-card">
                    <div className="chart-heading">
                      <div>
                        <p className="chart-kicker">Skill profile</p>
                        <h3>Speaking metrics</h3>
                      </div>
                      <span className="chart-caption">All levels</span>
                    </div>
                    <SkillRadar averages={statistics.dimension_averages} />
                    <div className="bar-chart dimension-bar-chart">
                      <ScoreBar label="Accuracy" score={statistics.dimension_averages.accuracy} />
                      <ScoreBar label="Grammar" score={statistics.dimension_averages.grammar} tone="gold" />
                      <ScoreBar label="Naturalness" score={statistics.dimension_averages.naturalness} tone="gold" />
                      <ScoreBar label="Fluency" score={statistics.dimension_averages.fluency} tone="purple" />
                    </div>
                    <footer className="chart-card-footer">
                      {strongestMetric ? (
                        <>
                          <span>Strongest: <strong>{strongestMetric[0]}</strong></span>
                          {focusMetric && (
                            <span>Focus: <strong>{focusMetric[0]}</strong></span>
                          )}
                        </>
                      ) : (
                        <span>Complete an exercise to unlock speaking metrics</span>
                      )}
                    </footer>
                  </article>
                </div>
              </section>
            </>
          )}
          <ActivityCalendar key={`activity-${user?.user_id}`} />
          <ExerciseHistory key={user?.user_id} />
        </div>
      </div>
    </section>
  )
}
