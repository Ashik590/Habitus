import type { CefrLevel, User } from '../types/api'

export const BENGALI_CODE = 'bn'
export const practiceLevels: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

export function readExerciseFilters(params: URLSearchParams) {
  const level = params.get('level')
  const completed = params.get('completed')
  return {
    level: practiceLevels.find((candidate) => candidate === level),
    topics: [...new Set(params.getAll('topic').filter(Boolean))].sort(),
    completed: completed === 'true' ? true : completed === 'false' ? false : undefined,
  }
}

export function hasBengaliPractice(user: User) {
  return user.native_language.code === BENGALI_CODE && user.target_language.code !== BENGALI_CODE
}

export function practiceExercisesPath(languageCode: string) {
  return `/practice/${BENGALI_CODE}/${encodeURIComponent(languageCode)}/exercises`
}

export function practiceEntryPath(user: User | null) {
  if (!user) return '/practice'
  return hasBengaliPractice(user) ? practiceExercisesPath(user.target_language.code) : '/profile'
}

export function loginDestination(user: User, from?: string) {
  if (!from?.startsWith('/') || from.startsWith('//') || from.includes('\\')) return '/practice'
  const pathname = from.split(/[?#]/, 1)[0]
  const requestedPair = pathname.match(/^\/practice\/([^/]+)\/([^/]+)\/exercises(?:\/\d+(?:\/study|\/result)?)?$/)
  if (requestedPair && (!hasBengaliPractice(user) || requestedPair[1] !== BENGALI_CODE || requestedPair[2] === BENGALI_CODE)) {
    return '/practice'
  }
  return from
}
