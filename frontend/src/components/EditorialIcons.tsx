import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

/** Fine-line microphone emblem for spoken practice highlights. */
export function MicIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
      <path d="M9 21h6" />
    </svg>
  )
}

/** Timed drill stopwatch icon for rapid recall cues. */
export function TimerPulseIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.5 2.5" />
      <path d="M9.5 2h5" />
      <path d="M12 2v3" />
      <path d="m19 6 1.5-1.5" />
    </svg>
  )
}

/** Ascending progression sparkline icon for A1-C2 mastery cues. */
export function TrendUpIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="m3 17 6-6 4 4 8-8" />
      <path d="M17 7h4v4" />
    </svg>
  )
}

/** Botanical sparkle star for CEFR milestone chips and accents. */
export function SparkleBadgeIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M12 3c0 5-4 9-9 9 5 0 9 4 9 9 0-5 4-9 9-9-5 0-9-4-9-9Z" />
      <path d="M19 4v3" />
      <path d="M17.5 5.5h3" />
    </svg>
  )
}

/** Origami paper plane symbol representing spoken expression taking flight. */
export function PaperPlaneIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M29 4 3 14.5l10.2 3.8L29 4Z" />
      <path d="M29 4 19.5 28l-6.3-9.7L29 4Z" />
      <path d="M13.2 18.3v7.4l4-4" />
    </svg>
  )
}

/** Delicate single sakura/cosmos botanical petal SVG for ambient drift. */
export function BotanicalPetalIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M12 2C15.8 5.2 18 9.6 17.2 14.5c-.6 3.5-2.7 6-5.2 7.5-2.5-1.5-4.6-4-5.2-7.5C6 9.6 8.2 5.2 12 2Z" />
    </svg>
  )
}

/** Editorial curved bird / language swallow silhouette. */
export function SwallowGlyphIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 36 20" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M2 12c5.5-6.5 11.5-6.5 16 0 4.5-6.5 10.5-6.5 16 0" />
      <path d="M11 10.5c3 1 5.5 2.5 7 5 1.5-2.5 4-4 7-5" opacity=".45" />
    </svg>
  )
}

/** Minimalist compass / target emblem for scoring dimensions. */
export function CompassTargetIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2" />
    </svg>
  )
}

/** Quiet crescent moon & star icon for activating night mode. */
export function MoonIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M20.2 14.4A8.5 8.5 0 0 1 9.6 3.8a8.5 8.5 0 1 0 10.6 10.6Z" />
      <path d="M17.5 5v2.6M16.2 6.3h2.6" />
    </svg>
  )
}

/** Soft botanical sun icon for returning to daytime mode. */
export function SunIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.8v2M12 19.2v2M4.8 4.8l1.5 1.5M17.7 17.7l1.5 1.5M2.8 12h2M19.2 12h2M4.8 19.2l1.5-1.5M17.7 6.3l1.5-1.5" />
    </svg>
  )
}
