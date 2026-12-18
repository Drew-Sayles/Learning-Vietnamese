import { describe, expect, it } from 'vitest'
import { getBundledPhrases, mergePhrases } from '../lib/dataset'
import { emptyStats } from '../lib/defaults'
import {
  classifyAdditions,
  duplicateGroupCount,
  mergeEnglish,
  normalizeDuplicateText,
  removeExactDuplicates,
  resolveVietnameseGroup,
  scanDuplicates,
} from '../lib/duplicates'
import { applyPhraseCleanup, defaultState } from '../lib/storage'
import type { Phrase, PhraseStats } from '../types'

function phrase(partial: Partial<Phrase> & Pick<Phrase, 'id' | 'vietnamese' | 'english'>): Phrase {
  return {
    key: `${partial.vietnamese}||${partial.english}`,
    direction: 'vi-en',
    wordCount: 1,
    englishWordCount: 1,
    lengthCategory: 'words',
    origin: 'added',
    addedDate: '2026-12-18',
    ...partial,
  }
}

describe('duplicate normalization', () => {
  it('trims, collapses whitespace, lowercases, and strips trailing punctuation', () => {
    expect(normalizeDuplicateText('  Xin   Chào! ')).toBe('xin chào')
    expect(normalizeDuplicateText('xin chào...')).toBe('xin chào')
    expect(normalizeDuplicateText('xin, chào')).toBe('xin, chào')
  })

  it('warns when the same Vietnamese word has a different English translation', () => {
    const existing = [phrase({ id: 1, vietnamese: 'xin chào', english: 'hello', origin: 'bundled' })]
    const exact = classifyAdditions(existing, [{ vietnamese: 'Xin chào.', english: 'Hello' }])
    expect(exact.exactSkipped).toBe(1)
    expect(exact.conflicts).toHaveLength(0)
    const conflict = classifyAdditions(existing, [{ vietnamese: 'xin chào', english: 'hi there' }])
    expect(conflict.fresh).toHaveLength(0)
    expect(conflict.conflicts[0]?.existing[0]?.english).toBe('hello')
  })

  it('skips a repeated Vietnamese word during import when asked', () => {
    const existing = getBundledPhrases().slice(0, 1)
    const incoming = [
      phrase({ id: 80, vietnamese: 'tiếc nuối.', english: 'regret' }),
      phrase({ id: 81, vietnamese: 'tiếc nuối', english: 'to regret' }),
      phrase({ id: 82, vietnamese: 'xin chào', english: 'hello' }),
    ]
    const open = mergePhrases(existing, incoming, 'merge')
    expect(open.skipped).toBe(1)
    expect(open.added).toBe(2)
    const closed = mergePhrases(existing, incoming, 'merge', { skipExistingVietnamese: true })
    expect(closed.added).toBe(1)
    expect(closed.skipped).toBe(2)
    expect(closed.phrases.some((item) => item.english === 'to regret')).toBe(false)
  })
})

describe('duplicate cleaner', () => {
  const phrases = [
    phrase({ id: 1, vietnamese: 'xin chào', english: 'hello', origin: 'bundled' }),
    phrase({ id: 2, vietnamese: 'Xin chào.', english: 'hello', origin: 'added' }),
    phrase({ id: 3, vietnamese: 'xin chào', english: 'hi', origin: 'imported' }),
  ]
  const stats: Record<string, PhraseStats> = {
    '2': { ...emptyStats(), seen: 2, incorrect: 2, lastResult: 'incorrect', lastSeen: 20, bookmarked: true },
    '3': { ...emptyStats(), seen: 1, correct: 1, lastResult: 'correct', lastSeen: 30 },
  }

  it('groups exact copies separately from different English wording', () => {
    const scan = scanDuplicates(phrases)
    expect(scan.exact).toHaveLength(1)
    expect(scan.exact[0]?.phrases.map((item) => item.id)).toEqual([1, 2])
    expect(scan.sameVietnamese).toHaveLength(1)
    expect(duplicateGroupCount(scan)).toBe(2)
  })

  it('removes exact copies and folds stats onto the kept entry', () => {
    const cleaned = removeExactDuplicates(phrases, stats)
    expect(cleaned.removed).toBe(1)
    expect(cleaned.phrases.map((item) => item.id)).toEqual([1, 3])
    expect(cleaned.stats['1']).toMatchObject({ seen: 2, incorrect: 2, bookmarked: true })
    expect(cleaned.stats['2']).toBeUndefined()
    expect(cleaned.remap).toEqual([[2, 1]])
  })

  it('merges translations and keeps one id', () => {
    expect(mergeEnglish('hello', 'hi / hello')).toBe('hello; hi')
    const merged = resolveVietnameseGroup(phrases, stats, phrases, 'merge')
    expect(merged.phrases).toHaveLength(1)
    expect(merged.phrases[0]).toMatchObject({ id: 1, english: 'hello; hi' })
    expect(merged.stats['1']).toMatchObject({ seen: 3, correct: 1, incorrect: 2, bookmarked: true })
    const state = applyPhraseCleanup({
      ...defaultState(),
      stats,
      sessions: [{ id: 's', endedAt: 1, mode: 'multiple-choice', direction: 'vi-en', total: 1, correct: 0, almost: 0, incorrect: 1, bestStreak: 0, missedIds: [2, 3] }],
    }, merged.stats, merged.remap)
    expect(state.sessions[0]?.missedIds).toEqual([1])
  })
})
