import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useAuth } from '../auth/useAuth'
import { api } from '../lib/api'
import type { PracticeActivity } from '../types/api'
import './ActivityCalendar.css'

const dayMilliseconds = 24 * 60 * 60 * 1000
const monthFormatter = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })
const dayFormatter = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' })
const arrowOffsets: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }

function calendarWeeks(year: number) {
  const firstDay = Date.UTC(year, 0, 1)
  const lastDay = Date.UTC(year, 11, 31)
  const leadingDays = (new Date(firstDay).getUTCDay() + 6) % 7
  const daysInYear = Math.round((lastDay - firstDay) / dayMilliseconds) + 1
  const weekCount = Math.ceil((leadingDays + daysInYear) / 7)
  return Array.from({ length: weekCount }, (_, week) => (
    Array.from({ length: 7 }, (_, weekday) => {
      const offset = week * 7 + weekday - leadingDays
      if (offset < 0 || offset >= daysInYear) return null
      const date = new Date(firstDay + offset * dayMilliseconds)
      return { iso: date.toISOString().slice(0, 10), date }
    })
  ))
}

function activityIntensity(count: number) {
  if (count === 0) return 0
  if (count <= 2) return 1
  if (count <= 4) return 2
  if (count <= 7) return 3
  return 4
}

export function ActivityCalendar() {
  const { accessToken } = useAuth()
  const headingId = useId()
  const yearId = useId()
  const [year, setYear] = useState<number | undefined>()
  const [retry, setRetry] = useState(0)
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const dayButtons = useRef(new Map<string, HTMLButtonElement>())
  const [load, setLoad] = useState<{
    key: string
    data: PracticeActivity | null
    error: string
  }>({ key: '', data: null, error: '' })
  const requestKey = `${year ?? 'current'}:${retry}`

  useEffect(() => {
    if (!accessToken) return
    let cancelled = false
    api.getPracticeActivity(accessToken, year)
      .then((data) => {
        if (!cancelled) setLoad({ key: requestKey, data, error: '' })
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoad({
          key: requestKey, data: null,
          error: error instanceof Error ? error.message : 'Could not load your practice activity.',
        })
      })
    return () => { cancelled = true }
  }, [accessToken, requestKey, year])

  const loading = load.key !== requestKey
  const data = loading ? null : load.data
  const weeks = data ? calendarWeeks(data.year) : []
  const counts = new Map(data?.days.map((day) => [day.activity_date, day.completed_attempts]))
  const defaultDay = data && data.today.startsWith(`${data.year}-`) ? data.today : `${data?.year}-01-01`
  const focusedDay = selectedDay ?? defaultDay
  const focusedCount = counts.get(focusedDay) ?? 0

  function moveBetweenDays(event: KeyboardEvent<HTMLButtonElement>, iso: string) {
    const offset = arrowOffsets[event.key]
    if (offset === undefined) return
    event.preventDefault()
    const nextDay = new Date(Date.parse(`${iso}T00:00:00Z`) + offset * dayMilliseconds).toISOString().slice(0, 10)
    dayButtons.current.get(nextDay)?.focus()
  }

  return (
    <section className="chart-card activity-calendar" aria-labelledby={headingId} aria-busy={loading}>
      <div className="chart-heading activity-calendar-heading">
        <div>
          <p className="chart-kicker">Across all practice languages</p>
          <h3 id={headingId}>Practice activity</h3>
        </div>
        {data && (
          <label className="activity-year-control" htmlFor={yearId}>
            <span>Year</span>
            <select id={yearId} value={data.year} onChange={(event) => {
              setSelectedDay(null)
              setYear(Number(event.target.value))
            }}>
              {data.available_years.map((availableYear) => <option key={availableYear} value={availableYear}>{availableYear}</option>)}
            </select>
          </label>
        )}
      </div>

      {loading && <p className="status-message" role="status">Loading your activity…</p>}
      {!loading && load.error && (
        <div className="activity-error">
          <p className="status-message error" role="alert">{load.error}</p>
          <button className="button secondary small" type="button" onClick={() => setRetry((value) => value + 1)}>Try again</button>
        </div>
      )}
      {data && (
        <>
          <div className="activity-summary">
            <p><strong>{data.total_attempts.toLocaleString()}</strong> completed {data.total_attempts === 1 ? 'attempt' : 'attempts'} in {data.year}</p>
            <dl>
              <div><dt>Active days</dt><dd>{data.active_days}</dd></div>
              <div><dt>Current streak</dt><dd>{data.current_streak} {data.current_streak === 1 ? 'day' : 'days'}</dd></div>
              <div><dt>Longest streak ever</dt><dd>{data.longest_streak} {data.longest_streak === 1 ? 'day' : 'days'}</dd></div>
            </dl>
          </div>

          <div className="activity-calendar-scroll" role="group" aria-label={`${data.year} daily completed attempts. Use arrow keys to move between dates.`}>
            <div className="activity-calendar-chart">
              <div className="activity-months" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }} aria-hidden="true">
                {weeks.map((week, index) => {
                  const monthStart = week.find((day) => day?.date.getUTCDate() === 1)
                  return monthStart && <span key={monthStart.iso} style={{ gridColumn: index + 1 }}>{monthFormatter.format(monthStart.date)}</span>
                })}
              </div>
              <div className="activity-calendar-body">
                <div className="activity-weekdays" aria-hidden="true">
                  {['Mon', '', 'Wed', '', 'Fri', '', ''].map((label, index) => <span key={index}>{label}</span>)}
                </div>
                <div className="activity-weeks" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
                  {weeks.map((week, index) => (
                    <div className="activity-week" key={index}>
                      {week.map((day, weekday) => {
                        if (!day) return <span className="activity-day-padding" key={`empty-${weekday}`} />
                        const count = counts.get(day.iso) ?? 0
                        const future = day.iso > data.today
                        const label = future
                          ? `${dayFormatter.format(day.date)} is in the future`
                          : `${count} completed ${count === 1 ? 'attempt' : 'attempts'} on ${dayFormatter.format(day.date)}`
                        return (
                          <button
                            type="button"
                            key={day.iso}
                            ref={(button) => {
                              if (button) dayButtons.current.set(day.iso, button)
                              else dayButtons.current.delete(day.iso)
                            }}
                            className={`activity-day activity-intensity-${activityIntensity(count)}`}
                            title={label}
                            aria-label={label}
                            disabled={future}
                            tabIndex={day.iso === focusedDay ? 0 : -1}
                            onFocus={() => setSelectedDay(day.iso)}
                            onClick={() => setSelectedDay(day.iso)}
                            onKeyDown={(event) => moveBetweenDays(event, day.iso)}
                          />
                        )
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="activity-calendar-footer">
            <p className="activity-day-detail" aria-live="polite">
              {focusedCount} completed {focusedCount === 1 ? 'attempt' : 'attempts'} on {dayFormatter.format(new Date(`${focusedDay}T00:00:00Z`))}
            </p>
            <div className="activity-legend" aria-label="More intense colours indicate more completed attempts">
              <span>Less</span>
              {[0, 1, 2, 3, 4].map((intensity) => <span key={intensity} className={`activity-day activity-intensity-${intensity}`} aria-hidden="true" />)}
              <span>More</span>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
