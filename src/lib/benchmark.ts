import type { Phrase } from '../types'
import { shuffle } from './text'

export interface BenchmarkRun {
  id: string
  endedAt: number
  total: number
  directCorrect: number
  assistedCorrect: number
  incorrect: number
  elapsedMs: number
  score: number
  accuracy: number
  pool: 'words' | 'all'
}

export function benchmarkPool(phrases: Phrase[], includeAll: boolean): Phrase[] {
  if (includeAll) return phrases
  return phrases.filter((phrase) => phrase.wordCount <= 2)
}

export function pickBenchmarkSet(phrases: Phrase[], includeAll: boolean, count = 100, random: () => number = Math.random): Phrase[] {
  return shuffle(benchmarkPool(phrases, includeAll), random).slice(0, count)
}

export function benchmarkScore(directCorrect: number, assistedCorrect: number, total: number, elapsedMs: number): { score: number; accuracy: number } {
  const safeTotal = Math.max(total, 1)
  const accuracy = (directCorrect + assistedCorrect) / safeTotal
  const weighted = (directCorrect + assistedCorrect * 0.6) / safeTotal
  const expectedMs = safeTotal * 8000
  const pace = Math.max(-0.1, Math.min(0.25, (expectedMs - elapsedMs) / expectedMs))
  const score = Math.round(weighted * 100 * (1 + Math.max(pace, 0)))
  return { score, accuracy }
}
