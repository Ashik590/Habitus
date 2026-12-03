import type { User } from '../types/api'

export const BENGALI_CODE = 'bn'

export function hasBengaliPractice(user: User) {
  return user.native_language.code === BENGALI_CODE && user.target_language.code !== BENGALI_CODE
}

export function practiceExercisesPath(languageCode: string) {
  return `/practice/${BENGALI_CODE}/${encodeURIComponent(languageCode)}/exercises`
}
