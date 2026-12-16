import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { api } from '../lib/api'
import { practiceEntryPath } from '../lib/practice'
import type { FeedbackCategory } from '../types/api'
import './FeedbackPage.css'

const categories: Array<{ value: FeedbackCategory; label: string; symbol: string }> = [
  { value: 'suggestion', label: 'An idea', symbol: '✧' },
  { value: 'bug', label: 'Something went wrong', symbol: '↺' },
  { value: 'evaluation', label: 'Speaking evaluation', symbol: '♫' },
  { value: 'other', label: 'Something else', symbol: '…' },
]

export function FeedbackPage() {
  const { user, accessToken, isInitializing } = useAuth()
  const [category, setCategory] = useState<FeedbackCategory>('suggestion')
  const [message, setMessage] = useState('')
  const [anonymous, setAnonymous] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting || !accessToken) return
    const trimmedMessage = message.trim()
    if (trimmedMessage.length < 10) {
      setError('Please add a little more detail, at least 10 characters.')
      return
    }
    setError('')
    setSubmitting(true)
    try {
      await api.submitFeedback({ category, message: trimmedMessage, anonymous }, accessToken)
      setMessage('')
      setSent(true)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not send your feedback. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="feedback-page" aria-labelledby="feedback-heading">
      <header className="feedback-header">
        <p className="eyebrow">Your experience matters</p>
        <h1 id="feedback-heading">Help Habitus grow.</h1>
        <p>A small idea, an unexpected problem, or a moment that worked well. We’d love to hear it.</p>
      </header>

      <div className="feedback-layout">
        <aside className="feedback-intro">
          <div className="feedback-intro-mark" aria-hidden="true">“</div>
          <h2>Good practice starts with listening.</h2>
          <p>Tell us what would make your next practice session better.</p>
          <div className="feedback-writing-tip">
            <h3>A little context helps</h3>
            <p>If something went wrong, share the exercise number and what you expected to happen.</p>
          </div>
        </aside>

        <div className="feedback-card">
          {isInitializing ? (
            <p className="status-message" role="status">Loading your account…</p>
          ) : !user ? (
            <div className="feedback-account">
              <h2>Join the conversation</h2>
              <p>Log in to share your feedback with the creator of Habitus.</p>
              <Link className="button" to="/login" state={{ from: '/feedback' }}>Log in to give feedback</Link>
              <p className="form-hint">New here? <Link to="/register" state={{ from: '/feedback' }}>Create an account</Link></p>
            </div>
          ) : sent ? (
            <div className="feedback-success" role="status">
              <span className="feedback-success-mark" aria-hidden="true">✓</span>
              <h2>Thank you for sharing.</h2>
              <p>Your feedback has been received. You’re helping shape a better Habitus.</p>
              <div className="button-row">
                <button className="button secondary" type="button" onClick={() => setSent(false)}>Share another thought</button>
                <Link className="back-link" to={practiceEntryPath(user)}>Back to practice →</Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} aria-busy={submitting}>
              <fieldset disabled={submitting}>
                <legend>What’s on your mind?</legend>
                <div className="feedback-categories">
                  {categories.map((item) => (
                    <label className="feedback-category" key={item.value}>
                      <input
                        type="radio"
                        name="feedback-category"
                        value={item.value}
                        checked={category === item.value}
                        onChange={() => setCategory(item.value)}
                      />
                      <span className="feedback-category-icon" aria-hidden="true">{item.symbol}</span>
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="feedback-message-label" htmlFor="feedback-message">
                Your feedback <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <textarea
                id="feedback-message"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Tell us about your experience…"
                minLength={10}
                maxLength={3000}
                required
                disabled={submitting}
                aria-describedby="feedback-message-hint"
              />
              <div className="feedback-message-meta" id="feedback-message-hint">
                <span>10–3,000 characters</span>
                <span>{message.length.toLocaleString()} / 3,000</span>
              </div>
              <label className="feedback-anonymous">
                <span className="feedback-anonymous-copy">
                  <strong id="feedback-anonymous-label">Send anonymously</strong>
                  <span id="feedback-anonymous-description">
                    {anonymous ? 'Your account will not be attached.' : 'Keep your account off this message.'}
                  </span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  aria-labelledby="feedback-anonymous-label"
                  aria-describedby="feedback-anonymous-description"
                  checked={anonymous}
                  onChange={(event) => setAnonymous(event.target.checked)}
                  disabled={submitting}
                />
                <span className="feedback-anonymous-switch" aria-hidden="true" />
              </label>
              {error && <p className="status-message error" role="alert">{error}</p>}
              <div className="feedback-submit-row">
                <span>Sending as <strong>{anonymous ? 'Anonymous' : `@${user.username}`}</strong></span>
                <button className="button button-sheen" type="submit" disabled={submitting}>
                  {submitting ? 'Sending…' : 'Send feedback'} <span aria-hidden="true">↗</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  )
}
