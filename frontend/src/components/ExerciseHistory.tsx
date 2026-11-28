import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { api } from '../lib/api'
import type { ExerciseHistoryResponse } from '../types/api'

const pageSize = 10
const dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function ExerciseHistory() {
  const { accessToken } = useAuth()
  const [page, setPage] = useState(0)
  const [retry, setRetry] = useState(0)
  const [load, setLoad] = useState<{
    key: string
    data: ExerciseHistoryResponse | null
    error: string
  }>({ key: '', data: null, error: '' })
  const requestKey = `${page}:${retry}`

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
        <span className="chart-caption">Newest first</span>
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
          <p className="status-message">No completed exercises yet. Finish an exercise to see your result here.</p>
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
                      <span className="history-direction">{item.source_language_name} → {item.target_language_name}</span>
                      {item.completed_at
                        ? <time dateTime={item.completed_at}>{dateFormatter.format(new Date(item.completed_at))}</time>
                        : <span className="history-date-unknown">Completion date unavailable</span>}
                    </span>
                    <span className="history-score">{item.overall_score.toFixed(1)}<small>/100</small></span>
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
