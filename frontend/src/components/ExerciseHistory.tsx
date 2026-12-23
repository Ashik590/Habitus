import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { api } from '../lib/api'
import { practiceEntryPath } from '../lib/practice'
import type { ExerciseHistoryResponse } from '../types/api'

const pageSize = 10
const dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const relativeTimeFormatter = new Intl.RelativeTimeFormat('en', { numeric: 'always' })
const relativeTimeUnits: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 60 * 60],
  ['month', 30 * 24 * 60 * 60],
  ['week', 7 * 24 * 60 * 60],
  ['day', 24 * 60 * 60],
  ['hour', 60 * 60],
  ['minute', 60],
]

function formatRelativeTime(timestamp: number, now: number) {
  const elapsedSeconds = Math.max(0, Math.floor((now - timestamp) / 1000))

  for (const [unit, seconds] of relativeTimeUnits) {
    if (elapsedSeconds >= seconds) {
      return relativeTimeFormatter.format(-Math.floor(elapsedSeconds / seconds), unit)
    }
  }

  return 'Just now'
}

function scoreTierClass(score: number) {
  if (score >= 85) return 'history-score high'
  if (score >= 65) return 'history-score mid'
  return 'history-score'
}

function CompletionTime({ completedAt, now }: { completedAt: string | null; now: number }) {
  const timestamp = completedAt ? Date.parse(completedAt) : NaN
  if (!Number.isFinite(timestamp)) {
    return <span className="history-date-unknown">Completion date unavailable</span>
  }

  const absoluteTime = dateFormatter.format(new Date(timestamp))

  return (
    <time dateTime={completedAt ?? undefined} title={absoluteTime}>
      {formatRelativeTime(timestamp, now)} · {absoluteTime}
    </time>
  )
}

export function ExerciseHistory() {
  const { accessToken, user } = useAuth()
  const [now, setNow] = useState(() => Date.now())
  const [page, setPage] = useState(0)
  const [retry, setRetry] = useState(0)
  const [load, setLoad] = useState<{
    key: string
    data: ExerciseHistoryResponse | null
    error: string
  }>({ key: '', data: null, error: '' })
  const requestKey = `${page}:${retry}`

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!accessToken) return
    let cancelled = false
    api.getExerciseHistory(accessToken, page * pageSize, pageSize)
      .then((data) => {
        if (cancelled) return
        const lastPage = Math.max(0, Math.ceil(data.total / pageSize) - 1)
        if (page > lastPage) {
          setPage(lastPage)
          return
        }
        setLoad({ key: requestKey, data, error: '' })
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoad({
          key: requestKey, data: null,
          error: error instanceof Error ? error.message : 'Could not load your exercise history.',
        })
      })
    return () => { cancelled = true }
  }, [accessToken, page, requestKey])

  const loading = load.key !== requestKey
  const data = !loading ? load.data : null
  const error = !loading ? load.error : ''
  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : null

  return (
    <section className="chart-card exercise-history" aria-labelledby="exercise-history-title" aria-busy={loading}>
      <div className="chart-heading">
        <div>
          <p className="chart-kicker">Your completed exercises</p>
          <h3 id="exercise-history-title">Practice history</h3>
        </div>
        <div className="history-heading-pills">
          {data && <span className="chart-caption history-count-pill">{data.total} total</span>}
          <span className="chart-caption">Newest first</span>
        </div>
      </div>
      <p className="form-hint history-intro">Your latest valid result for each exercise, across all languages.</p>

      <div aria-live="polite">
        {loading && <p className="status-message">Loading your history…</p>}
        {error && (
          <div className="history-error">
            <p className="status-message error">{error}</p>
            <button className="button secondary" type="button" onClick={() => setRetry((value) => value + 1)}>Try again</button>
          </div>
        )}
        {data && data.total === 0 && (
          <div className="history-empty-box">
            <p className="status-message">No completed exercises yet. Finish an exercise to see your result here.</p>
            <Link className="button secondary history-empty-cta" to={practiceEntryPath(user)}>
              Browse exercises <span aria-hidden="true">→</span>
            </Link>
          </div>
        )}
        {data && data.items.length > 0 && (
          <>
            <ol className="history-list" start={data.offset + 1}>
              {data.items.map((item) => (
                <li key={item.exercise_id}>
                  <Link
                    className="history-row"
                    to={`/practice/${item.source_language_code}/${item.target_language_code}/exercises/${item.exercise_id}/result`}
                  >
                    <span className={`level-badge level-${item.level.toLowerCase()}`}>{item.level}</span>
                    <span className="history-details">
                      <strong className="history-title" lang={item.source_language_code}>#{item.exercise_id} · {item.title}</strong>
                      <span className="history-meta-line">
                        <span className="history-direction">{item.source_language_name} → {item.target_language_name}</span>
                        <span aria-hidden="true">·</span>
                        <CompletionTime completedAt={item.completed_at} now={now} />
                      </span>
                    </span>
                    <span className={scoreTierClass(item.overall_score)}>{item.overall_score.toFixed(1)}<small>/100</small></span>
                    <span className="history-view">View result <span aria-hidden="true">→</span></span>
                  </Link>
                </li>
              ))}
            </ol>
            <p className="form-hint history-range">Showing {data.offset + 1}–{data.offset + data.items.length} of {data.total} completed exercises</p>
          </>
        )}
      </div>

      {(page > 0 || (data && data.total > pageSize)) && (
        <nav className="history-pagination" aria-label="Exercise history pages">
          <button className="button secondary" type="button" disabled={loading || page === 0} onClick={() => setPage((value) => value - 1)}>← Previous</button>
          <span className="form-hint">Page {page + 1}{totalPages !== null && ` of ${totalPages}`}</span>
          <button className="button secondary" type="button" disabled={loading || !data || (page + 1) * pageSize >= data.total} onClick={() => setPage((value) => value + 1)}>Next →</button>
        </nav>
      )}
    </section>
  )
}
