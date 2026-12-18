import { tokenize } from './text'

export const VIETNAMESE_TONES = ['ngang', 'huyen', 'sac', 'hoi', 'nga', 'nang'] as const
export type VietnameseTone = (typeof VIETNAMESE_TONES)[number]

export const TONE_LABEL: Record<VietnameseTone, string> = {
  ngang: 'ngang',
  huyen: 'huyền',
  sac: 'sắc',
  hoi: 'hỏi',
  nga: 'ngã',
  nang: 'nặng',
}

const TONE_MARKS: Array<[RegExp, VietnameseTone]> = [
  [/\u0301/u, 'sac'],
  [/\u0300/u, 'huyen'],
  [/\u0309/u, 'hoi'],
  [/\u0303/u, 'nga'],
  [/\u0323/u, 'nang'],
]

export interface SyllableAnalysis {
  text: string
  base: string
  tone: VietnameseTone
}

export function analyzeSyllable(syllable: string): SyllableAnalysis {
  const text = syllable.normalize('NFC')
  const decomposed = text.normalize('NFD')
  const tone = TONE_MARKS.find(([mark]) => mark.test(decomposed))?.[1] ?? 'ngang'
  const base = decomposed.replace(/[\u0300\u0301\u0303\u0309\u0323]/gu, '').normalize('NFC').toLocaleLowerCase('vi')
  return { text, base, tone }
}

export function analyzePhrase(value: string): SyllableAnalysis[] {
  return tokenize(value).map(analyzeSyllable)
}

export function isLexicalCompound(value: string): boolean {
  const count = analyzePhrase(value).length
  return count === 1 || count === 2
}

export function entryBaseKey(value: string): string | null {
  const syllables = analyzePhrase(value)
  if (syllables.length < 1 || syllables.length > 2) return null
  return syllables.map((syllable) => syllable.base).join(' ')
}

export function toneSummary(value: string): string {
  return analyzePhrase(value).map((syllable) => `${syllable.text} ${TONE_LABEL[syllable.tone]}`).join(' · ')
}
