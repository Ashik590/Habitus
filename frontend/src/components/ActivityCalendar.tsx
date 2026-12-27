import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react'
import { useAuth } from '../auth/useAuth'
import { api } from '../lib/api'
import type { PracticeActivity } from '../types/api'
import {
  CompassTargetIcon,
  MicIcon,
  SparkleBadgeIcon,
  TrendUpIcon,
} from './EditorialIcons'
import './ActivityCalendar.css'

const dayMilliseconds = 24 * 60 * 60 * 1000
const monthFormatter = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })
const dayFormatter = new Intl.DateTimeFormat('en', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})
const arrowOffsets: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }
const weekdayRailWidth = 24
const bodyGap = 6
const cellGap = 2

type CalendarDay = { iso: string; date: Date } | null

function calendarWeeks(year: number): CalendarDay[][] {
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

/** Split weeks into 1, 2, or 3 balanced month-aligned bands based on available container width. */
function splitCalendarBands(weeks: CalendarDay[][], containerWidth: number): CalendarDay[][][] {
  if (containerWidth >= 740 || containerWidth === 0) return [weeks]

  if (containerWidth >= 430) {
    const julIndex = weeks.findIndex((week) =>
      week.some((day) => day?.date.getUTCMonth() === 6 && day.date.getUTCDate() === 1),
    )
    const split = julIndex > 0 ? julIndex : Math.ceil(weeks.length / 2)
    return [weeks.slice(0, split), weeks.slice(split)]
  }

  const mayIndex = weeks.findIndex((week) =>
    week.some((day) => day?.date.getUTCMonth() === 4 && day.date.getUTCDate() === 1),
  )
  const sepIndex = weeks.findIndex((week) =>
    week.some((day) => day?.date.getUTCMonth() === 8 && day.date.getUTCDate() === 1),
  )
  if (mayIndex <= 0 || sepIndex <= mayIndex) return [weeks]
  return [weeks.slice(0, mayIndex), weeks.slice(mayIndex, sepIndex), weeks.slice(sepIndex)]
}

/** Compute an exact integer square cell size so all columns fit cleanly without subpixel drift or scrollbars. */
function computeCellSize(containerWidth: number, maxWeeksInBand: number): number {
  if (containerWidth <= 0 || maxWeeksInBand <= 0) return 14
  const available = containerWidth - weekdayRailWidth - bodyGap - Math.max(0, maxWeeksInBand - 1) * cellGap
  const raw = Math.floor(available / maxWeeksInBand)
  return Math.max(10, Math.min(16, raw))
}

function activityIntensity(count: number) {
  if (count === 0) return 0
  if (count <= 2) return 1
  if (count <= 4) return 2
  if (count <= 7) return 3
  return 4
}

function elapsedDaysInYear(year: number, todayIso: string) {
  const start = Date.UTC(year, 0, 1)
  const end = Date.UTC(year, 11, 31)
  const today = Date.parse(`${todayIso}T00:00:00Z`)
  if (!Number.isFinite(today) || today < start) return 0
  const capped = Math.min(today, end)
  return Math.floor((capped - start) / dayMilliseconds) + 1
}

export function ActivityCalendar() {
  const { accessToken } = useAuth()
  const headingId = useId()
  const yearId = useId()
  const [year, setYear] = useState<number | undefined>()
  const [retry, setRetry] = useState(0)
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [panelWidth, setPanelWidth] = useState(0)
  const panelRef = useRef<HTMLDivElement | null>(null)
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

  useLayoutEffect(() => {
    const el = panelRef.current
    if (!el) return
    const updateWidth = () => setPanelWidth(el.clientWidth)
    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(el)
    return () => observer.disconnect()
  }, [data])

  const weeks = data ? calendarWeeks(data.year) : []
  const weekBands = data ? splitCalendarBands(weeks, panelWidth) : []
  const maxWeeksInBand = weekBands.reduce((max, band) => Math.max(max, band.length), 0)
  const cellSize = computeCellSize(panelWidth, maxWeeksInBand)
  const gridStyle = {
    '--cell-size': `${cellSize}px`,
    '--cell-gap': `${cellGap}px`,
    '--weekday-width': `${weekdayRailWidth}px`,
    '--body-gap': `${bodyGap}px`,
  } as CSSProperties

  const counts = new Map(data?.days.map((day) => [day.activity_date, day.completed_attempts]))
  const defaultDay = data && data.today.startsWith(`${data.year}-`) ? data.today : `${data?.year}-01-01`
  const focusedDay = selectedDay ?? defaultDay
  const focusedCount = counts.get(focusedDay) ?? 0
  const focusedIntensity = activityIntensity(focusedCount)
  const elapsedDays = data ? elapsedDaysInYear(data.year, data.today) : 0
  const consistencyRate = data && elapsedDays > 0
    ? Math.round((data.active_days / elapsedDays) * 100)
    : 0
  const consistencyLabel = data && data.active_days > 0 && consistencyRate === 0
    ? '<1%'
    : `${consistencyRate}%`
  const bestDayAttempts = data?.days.reduce(
    (max, day) => (day.completed_attempts > max ? day.completed_attempts : max),
    0,
  ) ?? 0

  function moveBetweenDays(event: KeyboardEvent<HTMLButtonElement>, iso: string) {
    const offset = arrowOffsets[event.key]
    if (offset === undefined) return
    event.preventDefault()
    const nextDay = new Date(Date.parse(`${iso}T00:00:00Z`) + offset * dayMilliseconds).toISOString().slice(0, 10)
    dayButtons.current.get(nextDay)?.focus()
  }

  function selectYear(nextYear: number) {
    setSelectedDay(null)
    setYear(nextYear)
  }

  return (
    <section className="chart-card activity-calendar" aria-labelledby={headingId} aria-busy={loading}>
      <div className="chart-heading activity-calendar-heading">
        <div>
          <p className="chart-kicker">Across all practice languages</p>
          <h3 id={headingId}>Practice activity</h3>
        </div>
        {data && (
          data.available_years.length <= 4 ? (
            <div className="activity-year-pills" role="group" aria-label="Activity year">
              {data.available_years.map((availableYear) => (
                <button
                  key={availableYear}
                  type="button"
                  className={availableYear === data.year ? 'activity-year-pill active' : 'activity-year-pill'}
                  aria-pressed={availableYear === data.year}
                  onClick={() => selectYear(availableYear)}
                >
                  {availableYear}
                </button>
              ))}
            </div>
          ) : (
            <label className="activity-year-control" htmlFor={yearId}>
              <span>Year</span>
              <select
                id={yearId}
                value={data.year}
                onChange={(event) => selectYear(Number(event.target.value))}
              >
                {data.available_years.map((availableYear) => (
                  <option key={availableYear} value={availableYear}>{availableYear}</option>
                ))}
              </select>
            </label>
          )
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
          <dl className="activity-stats-grid" aria-label={`${data.year} practice summary`}>
            <div className="activity-stat-card activity-stat-card-primary">
              <div className="activity-stat-top">
                <dt>Attempts in {data.year}</dt>
                <span className="activity-stat-icon" aria-hidden="true"><MicIcon width={14} height={14} /></span>
              </div>
              <dd>
                <strong>{data.total_attempts.toLocaleString()}</strong>
                <small>{bestDayAttempts > 0 ? `Peak: ${bestDayAttempts} in a day` : 'No attempts yet'}</small>
              </dd>
            </div>
            <div className="activity-stat-card">
              <div className="activity-stat-top">
                <dt>Active days</dt>
                <span className="activity-stat-icon" aria-hidden="true"><TrendUpIcon width={14} height={14} /></span>
              </div>
              <dd>
                <strong>{data.active_days}</strong>
                <small>{elapsedDays > 0 ? `${consistencyLabel} of ${elapsedDays} elapsed days` : 'upcoming year'}</small>
              </dd>
            </div>
            <div className={`activity-stat-card${data.current_streak > 0 ? ' is-highlighted' : ''}`}>
              <div className="activity-stat-top">
                <dt>Current streak</dt>
                <span className="activity-stat-icon" aria-hidden="true"><SparkleBadgeIcon width={14} height={14} /></span>
              </div>
              <dd>
                <strong>{data.current_streak} <small className="activity-unit">{data.current_streak === 1 ? 'day' : 'days'}</small></strong>
                <small>{data.current_streak > 0 ? 'Active daily run' : 'Complete a session today'}</small>
              </dd>
            </div>
            <div className="activity-stat-card">
              <div className="activity-stat-top">
                <dt>Longest streak</dt>
                <span className="activity-stat-icon" aria-hidden="true"><CompassTargetIcon width={14} height={14} /></span>
              </div>
              <dd>
                <strong>{data.longest_streak} <small className="activity-unit">{data.longest_streak === 1 ? 'day' : 'days'}</small></strong>
                <small>Personal record</small>
              </dd>
            </div>
          </dl>

          <div className="activity-heatmap-panel">
            <div
              ref={panelRef}
              className="activity-bands"
              style={gridStyle}
              role="group"
              aria-label={`${data.year} daily completed attempts. Use arrow keys to move between dates.`}
            >
              {weekBands.map((bandWeeks, bandIndex) => (
                <div className="activity-calendar-chart" key={bandIndex}>
                  <div
                    className="activity-months"
                    style={{ gridTemplateColumns: `repeat(${bandWeeks.length}, var(--cell-size))` }}
                    aria-hidden="true"
                  >
                    {bandWeeks.map((week, index) => {
                      const monthStart = week.find((day) => day?.date.getUTCDate() === 1)
                      return monthStart && <span key={monthStart.iso} style={{ gridColumn: index + 1 }}>{monthFormatter.format(monthStart.date)}</span>
                    })}
                  </div>
                  <div className="activity-calendar-body">
                    <div className="activity-weekdays" aria-hidden="true">
                      {['Mon', '', 'Wed', '', 'Fri', '', ''].map((label, index) => <span key={index}>{label}</span>)}
                    </div>
                    <div
                      className="activity-weeks"
                      style={{ gridTemplateColumns: `repeat(${bandWeeks.length}, var(--cell-size))` }}
                    >
                      {bandWeeks.map((week, index) => (
                        <div className="activity-week" key={index}>
                          {week.map((day, weekday) => {
                            if (!day) return <span className="activity-day-padding" key={`empty-${weekday}`} />
                            const count = counts.get(day.iso) ?? 0
                            const future = day.iso > data.today
                            const isSelected = day.iso === focusedDay
                            const isToday = day.iso === data.today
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
                                className={`activity-day activity-intensity-${activityIntensity(count)}${isSelected ? ' is-selected' : ''}${isToday ? ' is-today' : ''}`}
                                title={label}
                                aria-label={label}
                                aria-pressed={isSelected}
                                disabled={future}
                                tabIndex={isSelected ? 0 : -1}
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
              ))}
            </div>
          </div>

          <div className="activity-calendar-footer">
            <p className="activity-day-detail" aria-live="polite">
              <span className={`activity-day activity-intensity-${focusedIntensity}`} aria-hidden="true" />
              <span className="activity-day-detail-text">
                <strong>
                  {focusedCount} completed {focusedCount === 1 ? 'attempt' : 'attempts'}
                </strong>
                {' '}on {dayFormatter.format(new Date(`${focusedDay}T00:00:00Z`))}
                {focusedDay === data.today ? ' (Today)' : ''}
              </span>
            </p>
            <div className="activity-legend" aria-label="More intense colours indicate more completed attempts">
              <span>Less</span>
              {[0, 1, 2, 3, 4].map((intensity) => (
                <span key={intensity} className={`activity-day activity-intensity-${intensity}`} aria-hidden="true" />
              ))}
              <span>More</span>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
