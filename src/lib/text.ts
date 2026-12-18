import type { LengthCategory } from '../types'

export function nfc(value: string): string {
  return value.normalize('NFC').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
}

export function collapseWhitespace(value: string): string {
  return nfc(value).replace(/\s+/g, ' ').trim()
}

export function wordCount(value: string): number {
  const text = collapseWhitespace(value)
  return text ? text.split(' ').length : 0
}

export function lengthCategory(count: number): LengthCategory {
  if (count <= 2) return 'words'
  if (count <= 6) return 'short'
  if (count <= 15) return 'sentence'
  return 'long'
}

export function tokenize(value: string): string[] {
  return collapseWhitespace(value)
    .toLocaleLowerCase('vi')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

export function stripPunctuation(value: string): string {
  return collapseWhitespace(value)
    .toLocaleLowerCase('vi')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function phraseKey(vietnamese: string, english: string): string {
  return `${collapseWhitespace(vietnamese).toLocaleLowerCase('vi')}||${collapseWhitespace(english).toLocaleLowerCase('en')}`
}

export function firstLettersHint(value: string): string {
  return collapseWhitespace(value)
    .split(' ')
    .map((word) => {
      const letters = [...word]
      if (letters.length === 0) return ''
      if (letters.length === 1) return letters[0]
      return `${letters[0]}${'·'.repeat(Math.min(letters.length - 1, 8))}`
    })
    .join('  ')
}

export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>()
  const result: T[] = []
  for (const item of items) {
    const id = key(item)
    if (seen.has(id)) continue
    seen.add(id)
    result.push(item)
  }
  return result
}
