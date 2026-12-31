import type { Language } from '../types/api'
import { BENGALI_CODE } from './practice'

// Keep these codes aligned with the backend language catalog.
export const practiceLanguages = [
  { code: 'en', name: 'English', bengali_name: 'ইংরেজি', flag: '🇬🇧' },
  { code: 'de', name: 'German', bengali_name: 'জার্মান', flag: '🇩🇪' },
  { code: 'es', name: 'Spanish', bengali_name: 'স্প্যানিশ', flag: '🇪🇸' },
] as const satisfies readonly (Language & { flag: string })[]

export function getLanguageName(code: string) {
  if (code === BENGALI_CODE) return 'Bengali'
  return practiceLanguages.find((language) => language.code === code)?.name ?? code.toUpperCase()
}
