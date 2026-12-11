import { BotanicalPetalIcon, PaperPlaneIcon, SwallowGlyphIcon } from './EditorialIcons'

interface SkyToken {
  id: string
  label: string
  sublabel?: string
  slotClass: string
}

const skyHorizonTokens: readonly SkyToken[] = [
  { id: 'bn-kotha', label: 'কথা', sublabel: 'Speech', slotClass: 'sky-token--left' },
  { id: 'multi-en', label: 'EN · DE', sublabel: 'Translate', slotClass: 'sky-token--center' },
  { id: 'multi-es', label: 'ES', sublabel: 'Español', slotClass: 'sky-token--right' },
]

/**
 * Ambient atmospheric sky layer behind the hero stage featuring gliding
 * origami paper planes, swallows, drifting botanical petals, and high-sky script tokens
 * positioned safely above content corridors to avoid text overlaps.
 */
export function HomeSkyAnimations() {
  return (
    <div className="home-sky-flight" aria-hidden="true">
      {/* Sweeping dashed air-trail arcs across Mount Fuji sky */}
      <svg className="sky-flight-arc" viewBox="0 0 1440 520" fill="none" preserveAspectRatio="none">
        <path
          className="sky-trail-path"
          d="M-60 410 C 260 220, 620 420, 960 205 C 1180 65, 1340 165, 1510 70"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeDasharray="6 9"
        />
        <path
          className="sky-trail-path sky-trail-path--secondary"
          d="M-40 180 C 310 60, 640 280, 1080 120 C 1270 50, 1390 120, 1520 55"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="4 10"
        />
      </svg>

      {/* Flying origami paper planes crossing the hero */}
      <span className="flying-plane flying-plane--one">
        <PaperPlaneIcon />
      </span>
      <span className="flying-plane flying-plane--two">
        <PaperPlaneIcon />
      </span>
      <span className="flying-plane flying-plane--three">
        <PaperPlaneIcon />
      </span>

      {/* Soaring minimalist swallows */}
      <span className="flying-swallow flying-swallow--one">
        <SwallowGlyphIcon />
      </span>
      <span className="flying-swallow flying-swallow--two">
        <SwallowGlyphIcon />
      </span>
      <span className="flying-swallow flying-swallow--three">
        <SwallowGlyphIcon />
      </span>

      {/* Gentle botanical petals drifting in the breeze */}
      <span className="drifting-petal petal--1"><BotanicalPetalIcon /></span>
      <span className="drifting-petal petal--2"><BotanicalPetalIcon /></span>
      <span className="drifting-petal petal--3"><BotanicalPetalIcon /></span>
      <span className="drifting-petal petal--4"><BotanicalPetalIcon /></span>
      <span className="drifting-petal petal--5"><BotanicalPetalIcon /></span>
      <span className="drifting-petal petal--6"><BotanicalPetalIcon /></span>
      <span className="drifting-petal petal--7"><BotanicalPetalIcon /></span>
      <span className="drifting-petal petal--8"><BotanicalPetalIcon /></span>
      <span className="drifting-petal petal--9"><BotanicalPetalIcon /></span>
      <span className="drifting-petal petal--10"><BotanicalPetalIcon /></span>

      {/* Soft bokeh light motes rising through Mount Fuji dawn */}
      <span className="sky-mote sky-mote--1" />
      <span className="sky-mote sky-mote--2" />
      <span className="sky-mote sky-mote--3" />
      <span className="sky-mote sky-mote--4" />
      <span className="sky-mote sky-mote--5" />

      {/* Translucent script tokens kept cleanly inside high open sky corridor */}
      {skyHorizonTokens.map((token) => (
        <span className={`floating-script-pill ${token.slotClass}`} key={token.id}>
          <strong lang={token.id.startsWith('bn') ? 'bn' : 'en'}>{token.label}</strong>
          {token.sublabel && <small>{token.sublabel}</small>}
        </span>
      ))}
    </div>
  )
}
