import { describe, expect, it } from 'vitest'
import { gradeAnswer } from '../lib/grading'
import { scorePronunciation } from '../lib/pronunciation'

describe('fuzzy grading', () => {
  it('ignores case, punctuation, and extra spaces', () => {
    expect(gradeAnswer('  Throughout the entire process! ', 'throughout the entire process').correct).toBe(true)
  })

  it('accepts minor typos and semicolon alternatives', () => {
    expect(gradeAnswer('understnding', 'understanding').correct).toBe(true)
    expect(gradeAnswer('noon', 'morning; noon; afternoon').correct).toBe(true)
  })

  it('rejects unrelated answers', () => {
    expect(gradeAnswer('banana', 'regret').correct).toBe(false)
  })
})

describe('pronunciation scoring', () => {
  it('marks exact, tone mismatch, and missed words', () => {
    const score = scorePronunciation('xin chào bạn', 'xin chao ban ơi')
    expect(score.exactCount).toBe(1)
    expect(score.toneCount).toBe(2)
    expect(score.words.some((word) => word.match === 'tone')).toBe(true)
    expect(score.score).toBeGreaterThan(50)
  })
})
