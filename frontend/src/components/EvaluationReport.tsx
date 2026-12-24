import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import type { EvaluationResponse } from '../types/api'
import './EvaluationReport.css'

interface EvaluationReportProps {
  evaluation: EvaluationResponse
  exercisePrompt: string
  accessToken: string
}

const messageLimit = 1000

export function EvaluationReport({ evaluation, exercisePrompt, accessToken }: EvaluationReportProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const submittingRef = useRef(false)
  const mountedRef = useRef(false)
  const headingId = useId()
  const descriptionId = useId()
  const messageId = useId()
  const hintId = useId()
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submittingRef.current || sent) return
    submittingRef.current = true
    setSubmitting(true)
    setError('')

    try {
      await api.reportEvaluation({
        exercise_id: evaluation.exercise_id,
        exercise_prompt: exercisePrompt,
        recognized_translation: evaluation.recognized_translation,
        is_valid_response: evaluation.is_valid_response,
        accuracy_score: evaluation.accuracy_score,
        grammar_score: evaluation.grammar_score,
        naturalness_score: evaluation.naturalness_score,
        fluency_score: evaluation.fluency_score,
        overall_score: evaluation.overall_score,
        feedback: evaluation.feedback,
        message: message.trim(),
      }, accessToken)
      if (!mountedRef.current) return
      setSent(true)
      dialogRef.current?.close()
    } catch (requestError) {
      if (mountedRef.current) {
        setError(requestError instanceof Error ? requestError.message : 'Could not submit your report. Please try again.')
      }
    } finally {
      submittingRef.current = false
      if (mountedRef.current) setSubmitting(false)
    }
  }

  return (
    <div className="evaluation-report-action">
      <button
        className="evaluation-report-button"
        type="button"
        disabled={sent}
        onClick={() => dialogRef.current?.showModal()}
        aria-haspopup="dialog"
      >
        <span aria-live="polite">{sent ? 'Report submitted' : 'Report evaluation'}</span>
      </button>
      <dialog
        ref={dialogRef}
        className="modal-card evaluation-report-dialog"
        aria-labelledby={headingId}
        aria-describedby={descriptionId}
        onCancel={(event) => {
          if (submittingRef.current) event.preventDefault()
        }}
      >
        <form onSubmit={handleSubmit} aria-busy={submitting}>
          <div className="modal-header"><p className="eyebrow">Exercise #{evaluation.exercise_id}</p></div>
          <h2 id={headingId}>Report this evaluation</h2>
          <div className="modal-body">
            <p id={descriptionId}>The exercise prompt, detected speech, scores, and feedback will be included automatically.</p>
          </div>
          <label htmlFor={messageId}>Your message <span>(optional)</span></label>
          <textarea
            id={messageId}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="What should we take a closer look at?"
            maxLength={messageLimit}
            rows={4}
            disabled={submitting}
            aria-describedby={hintId}
          />
          <p className="form-hint evaluation-report-count" id={hintId}>{message.length.toLocaleString()} / {messageLimit.toLocaleString()} characters</p>
          {error && <p className="status-message error" role="alert">{error}</p>}
          <div className="modal-actions">
            <button className="button secondary" type="button" disabled={submitting} onClick={() => dialogRef.current?.close()}>Cancel</button>
            <button className="button" type="submit" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit report'}</button>
          </div>
        </form>
      </dialog>
    </div>
  )
}
