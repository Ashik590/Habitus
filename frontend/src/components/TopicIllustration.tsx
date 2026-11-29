type Tone = 'rose' | 'sage' | 'amber' | 'plum' | 'blue' | 'clay'

interface Illustration {
  tone: Tone
  path: string
}

const fallback: Illustration = {
  tone: 'sage',
  path: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
}

const illustrations = new Map<string, Illustration>([
  ['others', fallback],
  ['conditional-hypothetical', { tone: 'plum', path: 'M12 21v-7a5 5 0 0 0-5-5H4m3-3L4 9l3 3 M12 15a6 6 0 0 1 6-6h2m-3-3 3 3-3 3' }],
  ['storytelling', { tone: 'amber', path: 'M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1z M12 6v14 M5 9c1.4-.2 2.8 0 4 .6 M15 9.6c1.2-.6 2.6-.8 4-.6' }],
  ['restaurants-cafes', { tone: 'clay', path: 'M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M17 9h2a2 2 0 0 1 0 4h-2 M3 21h17 M8 5V3m5 2V3' }],
  ['scolding-reprimanding', { tone: 'clay', path: 'M4 10h5l9-5v14l-9-5H4z M9 14l2 6H7l-2-6 M21 9l1-1m-1 7 1 1' }],
  ['motivational', { tone: 'amber', path: 'M3 20 9 10l3 5 4-7 5 12z M16 8V2l5 2-5 2' }],
  ['philosophical', { tone: 'plum', path: 'M9 18v-2c0-1.4-3-2.5-3-6a6 6 0 1 1 12 0c0 3.5-3 4.6-3 6v2z M10 22h4 M12 18v-5m-2-2 2 2 2-2' }],
  ['historical', { tone: 'amber', path: 'm3 8 9-5 9 5H3z M5 11v7m5-7v7m4-7v7m5-7v7 M3 21h18' }],
  ['surprise-reactions', { tone: 'amber', path: 'M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10z M20 3v4m-2-2h4' }],
  ['irony-sarcasm', { tone: 'plum', path: 'M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M7 8h2m6 0h2 M8 12c3 2 6 1 8-1' }],
  ['humor', { tone: 'amber', path: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z M7 10l2-1m8 1-2-1 M7 13h10a5 5 0 0 1-10 0z' }],
  ['romantic', { tone: 'rose', path: 'M12 20 4.6 12.8C-.7 7.7 6 2 10.5 6.2L12 7.7l1.5-1.5C18 2 24.7 7.7 19.4 12.8z' }],
  ['criticizing', { tone: 'clay', path: 'M9 5H5v15h14v-4 M8 15l.7-3 8.5-8.5 3 3-8.5 8.5z M15.5 5.2l3 3' }],
  ['travel', { tone: 'blue', path: 'm21 3-5 18-4.2-8.8L3 8z M21 3l-9.2 9.2' }],
  ['questioning', { tone: 'blue', path: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z M9 9a3 3 0 1 1 4.8 2.4C12.7 12.2 12 12.6 12 14 M12 17h.01' }],
  ['instructions-commands', { tone: 'sage', path: 'M9 5H5v16h14V5h-4 M9 3h6v4H9z M8 12l1 1 2-2m2 1h3 M8 17l1 1 2-2m2 1h3' }],
  ['psychological', { tone: 'plum', path: 'M12 6a3 3 0 0 0-5.8-1 4 4 0 0 0-2.5 6.5 4 4 0 0 0 2.5 6.8A3 3 0 0 0 12 18V6z M12 6a3 3 0 0 1 5.8-1 4 4 0 0 1 2.5 6.5 4 4 0 0 1-2.5 6.8A3 3 0 0 1 12 18 M7 8c0 2 2 3 5 3m5 3c0 2-2 3-5 3' }],
  ['debate-reasoning', { tone: 'blue', path: 'M3 4h13v9h-6l-4 3v-3H3z M19 8h2v10h-3v3l-4-3h-2 M6 8h7' }],
  ['apologies', { tone: 'rose', path: 'M3 5h18v12h-7l-5 4v-4H3z M12 14l-3-2.8c-1.6-1.5.5-3.5 2-2l1 1 1-1c1.5-1.5 3.6.5 2 2z' }],
  ['work-business', { tone: 'blue', path: 'M3 7h18v13H3z M8 7V4h8v3 M3 12c5 3 13 3 18 0 M11 14h2' }],
  ['everyday-conversations', { tone: 'sage', path: 'm2 11 10-8 10 8 M5 9v11h14V9 M10 20v-6h4v6 M8 10h.01m8 0h.01' }],
  ['shopping-consumer-choices', { tone: 'clay', path: 'M5 8h14l2 13H3z M8 9V6a4 4 0 0 1 8 0v3 M8 16h8' }],
  ['education-research', { tone: 'plum', path: 'm2 9 10-5 10 5-10 5z M6 11v5c4 3 8 3 12 0v-5 M22 9v7' }],
  ['technology-media', { tone: 'blue', path: 'M3 4h18v13H3z M8 21h8m-4-4v4 M10 7l5 3.5-5 3.5z' }],
  ['society-public-policy', { tone: 'sage', path: 'M12 3v17 M7 21h10 M4 7h16 M6 7l-3 7h6z M18 7l-3 7h6z' }],
])

export function TopicIllustration({ slug }: { slug: string }) {
  const { path, tone } = illustrations.get(slug) ?? fallback

  return (
    <span className={`topic-illustration topic-illustration--${tone}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" focusable="false">
        <path d={path} />
      </svg>
    </span>
  )
}
