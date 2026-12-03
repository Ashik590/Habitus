import type { CefrLevel } from '../types/api'

const levels: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

export function PreferredSolutions({ solutions, solutionLevels, language }: {
  solutions: string[]
  solutionLevels?: Record<string, CefrLevel> | null
  language: string
}) {
  if (solutions.length === 0) return <p>No preferred solutions have been added for this exercise.</p>

  const distinctSolutions = [...new Set(solutions)]
  const unlabelled = distinctSolutions.filter((solution) => !solutionLevels || !Object.hasOwn(solutionLevels, solution))

  return (
    <div className="preferred-solution-groups" lang={language}>
      {levels.map((level) => {
        const translations = distinctSolutions.filter((solution) => solutionLevels?.[solution] === level)
        if (translations.length === 0) return null
        return (
          <div className="preferred-solution-group" key={level}>
            <span className={`level-badge level-${level.toLowerCase()}`}>{level}</span>
            <ul>{translations.map((solution, index) => <li key={index}>{solution}</li>)}</ul>
          </div>
        )
      })}
      {unlabelled.length > 0 && (
        <ul>{unlabelled.map((solution, index) => <li key={index}>{solution}</li>)}</ul>
      )}
    </div>
  )
}
