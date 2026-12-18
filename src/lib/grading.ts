import type { GradeResult } from '../types'
import { stripPunctuation } from './text'

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length

  const previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = previous[0]
    previous[0] = i
    for (let j = 1; j <= b.length; j += 1) {
      const nextDiagonal = previous[j]
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, diagonal + cost)
      diagonal = nextDiagonal
    }
  }
  return previous[b.length]
}

export function allowedTypos(length: number): number {
  if (length <= 3) return 0
  if (length <= 6) return 1
  if (length <= 14) return 2
  return Math.max(2, Math.floor(length * 0.1))
}

export function expectedVariants(expected: string): string[] {
  const variants = new Set<string>([expected])
  for (const part of expected.split(/[;/|]| or /i)) {
    const trimmed = part.trim()
    if (trimmed) variants.add(trimmed)
  }
  return [...variants]
}

export function gradeAnswer(input: string, expected: string): GradeResult {
  const normalizedInput = stripPunctuation(input)
  const variants = expectedVariants(expected).map(stripPunctuation).filter(Boolean)
  let bestDistance = Number.POSITIVE_INFINITY
  let bestExpected = stripPunctuation(expected)

  for (const variant of variants) {
    const distance = levenshtein(normalizedInput, variant)
    if (distance < bestDistance) {
      bestDistance = distance
      bestExpected = variant
    }
    if (normalizedInput && normalizedInput === variant) {
      return {
        correct: true,
        normalizedInput,
        normalizedExpected: variant,
        distance: 0,
      }
    }
  }

  const threshold = allowedTypos(Math.max(normalizedInput.length, bestExpected.length))
  return {
    correct: Boolean(normalizedInput) && bestDistance <= threshold,
    normalizedInput,
    normalizedExpected: bestExpected,
    distance: Number.isFinite(bestDistance) ? bestDistance : bestExpected.length,
  }
}
