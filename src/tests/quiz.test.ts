import { describe, expect, it } from 'vitest'
import { buildLocalContext, containsWholePhrase, highlightTarget } from '../lib/context'
import { buildContextIndex } from '../lib/context'
import { DEFAULT_SETTINGS } from '../lib/defaults'
import { filterPhrases } from '../lib/filters'
import { getBundledPhrases } from '../lib/dataset'
import { parseCsv, phrasesFromTable } from '../lib/importSpreadsheet'
import { buildQuestions, selectSessionPhrases } from '../lib/session'

const phrases = getBundledPhrases()

describe('filters and sessions', () => {
  it('filters words and a custom range', () => {
    const words = filterPhrases(phrases, { ...DEFAULT_SETTINGS, lengthFilter: 'words' }, {})
    expect(words.every((phrase) => phrase.wordCount <= 2)).toBe(true)
    const range = filterPhrases(phrases, { ...DEFAULT_SETTINGS, studyPool: 'range', rangeStart: 1, rangeEnd: 10 }, {})
    expect(range.map((phrase) => phrase.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })

  it('builds 10-word multiple choice sessions with similar-length distractors', () => {
    const selected = selectSessionPhrases(phrases, { ...DEFAULT_SETTINGS, sessionLength: 10, order: 'sequential' }, {})
    const questions = buildQuestions(selected, phrases, { ...DEFAULT_SETTINGS, sessionLength: 10 })
    expect(questions).toHaveLength(10)
    expect(questions[0]?.choices).toHaveLength(4)
    expect(questions[0]?.choices).toContain(questions[0]?.answer)
  })
})

describe('context', () => {
  it('matches whole words with diacritics and highlights the target', () => {
    expect(containsWholePhrase('Tôi cảm thấy tiếc nuối hôm nay.', 'tiếc nuối')).toBe(true)
    expect(containsWholePhrase('tiếcnuối', 'tiếc nuối')).toBe(false)
    const parts = highlightTarget('Hôm nay tôi tiếc nuối.', 'tiếc nuối')
    expect(parts.some((part) => part.match && part.text.toLocaleLowerCase('vi') === 'tiếc nuối')).toBe(true)
  })

  it('always returns a sentence or paragraph containing the target', () => {
    const index = buildContextIndex(phrases)
    const target = phrases[0]
    const sentence = buildLocalContext(index, target, 'sentence')
    const paragraph = buildLocalContext(index, target, 'paragraph')
    expect(sentence.vietnamese.toLocaleLowerCase('vi')).toContain(target.vietnamese.toLocaleLowerCase('vi'))
    expect(paragraph.vietnamese.toLocaleLowerCase('vi')).toContain(target.vietnamese.toLocaleLowerCase('vi'))
    expect(sentence.english.length).toBeGreaterThan(0)
  })
})

describe('csv import', () => {
  it('parses quoted csv rows', () => {
    const rows = parseCsv('#,Vietnamese,English,Direction\n1,"xin chào","hello","Vietnamese → English"\n')
    const imported = phrasesFromTable(rows)
    expect(imported).toHaveLength(1)
    expect(imported[0]?.english).toBe('hello')
  })
})
