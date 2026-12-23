import type { DimensionAverages } from '../types/api'

type DimensionKey = keyof DimensionAverages

const AXES: {
  key: DimensionKey
  label: string
  dx: number
  dy: number
  lx: number
  ly: number
  anchor: 'middle' | 'start' | 'end'
}[] = [
  { key: 'accuracy', label: 'Accuracy', dx: 0, dy: -1, lx: 128, ly: 18, anchor: 'middle' },
  { key: 'grammar', label: 'Grammar', dx: 1, dy: 0, lx: 196, ly: 93, anchor: 'start' },
  { key: 'naturalness', label: 'Naturalness', dx: 0, dy: 1, lx: 128, ly: 171, anchor: 'middle' },
  { key: 'fluency', label: 'Fluency', dx: -1, dy: 0, lx: 60, ly: 93, anchor: 'end' },
]

const RING_SCALES = [0.25, 0.5, 0.75, 1]

/** Four-axis diamond radar visualizing Accuracy, Grammar, Naturalness, and Fluency. */
export function SkillRadar({ averages }: { averages: DimensionAverages }) {
  const cx = 128
  const cy = 96
  const radius = 56

  const values = AXES.map((axis) => {
    const raw = averages[axis.key]
    return raw === null ? 0 : Math.max(0, Math.min(100, raw))
  })
  const hasAnyScore = AXES.some((axis) => averages[axis.key] !== null)

  const polygonPoints = AXES
    .map((axis, index) => {
      const ratio = Math.max(hasAnyScore ? 0.08 : 0, values[index] / 100)
      return `${(cx + axis.dx * radius * ratio).toFixed(1)},${(cy + axis.dy * radius * ratio).toFixed(1)}`
    })
    .join(' ')

  return (
    <div className="skill-radar-wrap">
      <svg
        className="skill-radar-svg"
        viewBox="0 0 256 196"
        role="img"
        aria-label="Speaking metrics balance radar across Accuracy, Grammar, Naturalness, and Fluency"
      >
        {RING_SCALES.map((scale) => {
          const ringPoints = AXES
            .map((axis) => `${(cx + axis.dx * radius * scale).toFixed(1)},${(cy + axis.dy * radius * scale).toFixed(1)}`)
            .join(' ')
          return <polygon key={scale} className="skill-radar-ring" points={ringPoints} />
        })}

        {AXES.map((axis) => (
          <line
            key={axis.key}
            className="skill-radar-axis"
            x1={cx}
            y1={cy}
            x2={cx + axis.dx * radius}
            y2={cy + axis.dy * radius}
          />
        ))}

        {hasAnyScore && <polygon className="skill-radar-shape" points={polygonPoints} />}

        {hasAnyScore &&
          AXES.map((axis, index) => {
            const ratio = Math.max(0.08, values[index] / 100)
            return (
              <circle
                key={axis.key}
                className="skill-radar-point"
                cx={cx + axis.dx * radius * ratio}
                cy={cy + axis.dy * radius * ratio}
                r={3.5}
              />
            )
          })}

        {AXES.map((axis) => {
          const raw = averages[axis.key]
          const formatted = raw === null ? '—' : `${Math.round(raw)}%`
          return (
            <g key={axis.key}>
              <text className="skill-radar-label" x={axis.lx} y={axis.ly} textAnchor={axis.anchor}>
                {axis.label}
              </text>
              <text className="skill-radar-value" x={axis.lx} y={axis.ly + 12} textAnchor={axis.anchor}>
                {formatted}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
