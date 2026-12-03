import { useId, useState, type ReactNode } from 'react'

export function ResultDisclosure({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const toggleId = `${id}-toggle`

  return (
    <div className="saved-result-accordion">
      <button
        id={toggleId}
        className="saved-result-toggle result-toggle"
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        {label}
        <span className="result-toggle-chevron" aria-hidden="true" />
      </button>
      <div
        id={id}
        className={`result-disclosure${open ? ' is-open' : ''}`}
        role="region"
        aria-labelledby={toggleId}
        aria-hidden={!open}
        inert={!open}
      >
        <div className="result-disclosure-content">{children}</div>
      </div>
    </div>
  )
}
