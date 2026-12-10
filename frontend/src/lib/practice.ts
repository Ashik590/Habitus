import type { CefrLevel, User } from '../types/api'

export const BENGALI_CODE = 'bn'
export const practiceLevels: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

export function readExerciseFilters(params: URLSearchParams) {
  const level = params.get('level')
  return {
    level: practiceLevels.find((candidate) => candidate === level),
    topics: [...new Set(params.getAll('topic').filter(Boolean))].sort(),
  }
}

export function hasBengaliPractice(user: User) {
  return user.native_language.code === BENGALI_CODE && user.target_language.code !== BENGALI_CODE
}

export function practiceExercisesPath(languageCode: string) {
  return `/practice/${BENGALI_CODE}/${encodeURIComponent(languageCode)}/exercises`
}
