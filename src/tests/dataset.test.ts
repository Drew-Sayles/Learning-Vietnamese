import { describe, expect, it } from 'vitest'
import { appendAddedPhrases, getBundledPhrases, mergePhrases } from '../lib/dataset'
import { BASELINE_DATE } from '../lib/defaults'
import { baselineMeta } from '../lib/dates'

describe('bundled dataset', () => {
  const phrases = getBundledPhrases()

  it('loads 5,862 Vietnamese-English rows and skips the Arabic entry', () => {
    expect(phrases).toHaveLength(5862)
    expect(phrases.some((phrase) => phrase.id === 4965)).toBe(false)
    expect(phrases[0]).toMatchObject({
      id: 1,
      vietnamese: 'tiếc nuối',
      english: 'regret',
      origin: 'bundled',
      addedDate: BASELINE_DATE,
    })
  })

  it('stamps the baseline sync metadata', () => {
    const meta = baselineMeta(phrases.length)
    expect(meta.baselineDate).toBe('2026-12-18')
    expect(meta.lastSyncedAt).toBe('2026-12-18')
    expect(meta.history[0]?.added).toBe(5862)
  })
})

describe('append and merge', () => {
  it('adds new pairs, skips duplicates, and stamps addedDate', () => {
    const existing = getBundledPhrases().slice(0, 3)
    const report = appendAddedPhrases(existing, [
      { vietnamese: 'tiếc nuối', english: 'regret' },
      { vietnamese: 'xin chào', english: 'hello' },
    ])
    expect(report.added).toBe(1)
    expect(report.skipped).toBe(1)
    const added = report.phrases.find((phrase) => phrase.vietnamese === 'xin chào')
    expect(added?.origin).toBe('added')
    expect(added?.addedDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(report.phrases[0]?.id).toBe(existing[0]?.id)
  })

  it('merge keeps existing ids so progress keys stay stable', () => {
    const existing = getBundledPhrases().slice(0, 2)
    const incoming = [
      { ...existing[0], id: 9999 },
      {
        ...existing[1],
        id: 2,
        vietnamese: 'cảm ơn',
        english: 'thank you',
        key: 'cảm ơn||thank you',
      },
    ]
    const report = mergePhrases(existing, incoming, 'merge')
    expect(report.skipped).toBe(1)
    expect(report.added).toBe(1)
    expect(report.phrases[0]?.id).toBe(1)
  })
})
