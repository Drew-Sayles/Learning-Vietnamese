import bundled from '../data/phrases.json'
import type { ImportMode, Phrase, PhraseDataset, PhraseDirection, PhraseOrigin } from '../types'
import { BASELINE_DATE } from './defaults'
import { todayIsoDate } from './dates'
import { duplicateKey, vietnameseDuplicateKey } from './duplicates'
import { lengthCategory, nfc, phraseKey, wordCount } from './text'

const bundledDataset = bundled as Omit<PhraseDataset, 'phrases'> & {
  phrases: Array<Omit<Phrase, 'key' | 'origin' | 'addedDate'>>
}

export function hydratePhrase(
  raw: Omit<Phrase, 'key' | 'origin' | 'addedDate'> & Partial<Pick<Phrase, 'key' | 'origin' | 'addedDate'>>,
  origin: PhraseOrigin = raw.origin ?? 'bundled',
  addedDate = raw.addedDate,
): Phrase {
  const vietnamese = nfc(raw.vietnamese)
  const english = nfc(raw.english)
  const viWords = raw.wordCount || wordCount(vietnamese)
  return {
    id: raw.id,
    key: raw.key || phraseKey(vietnamese, english),
    vietnamese,
    english,
    direction: raw.direction,
    wordCount: viWords,
    englishWordCount: raw.englishWordCount || wordCount(english),
    lengthCategory: raw.lengthCategory || lengthCategory(viWords),
    origin,
    addedDate: addedDate || raw.addedDate || (origin === 'bundled' ? BASELINE_DATE : todayIsoDate()),
  }
}

export function getBundledPhrases(): Phrase[] {
  return bundledDataset.phrases.map((phrase) => hydratePhrase(phrase, 'bundled'))
}

export function getBundledMeta(): Omit<PhraseDataset, 'phrases'> {
  return {
    version: bundledDataset.version,
    source: bundledDataset.source,
    sheet: bundledDataset.sheet,
    count: bundledDataset.count,
  }
}

export function phraseIdRange(phrases: Phrase[]): { min: number; max: number } {
  if (phrases.length === 0) return { min: 1, max: 1 }
  let min = phrases[0].id
  let max = phrases[0].id
  for (const phrase of phrases) {
    if (phrase.id < min) min = phrase.id
    if (phrase.id > max) max = phrase.id
  }
  return { min, max }
}

export function nextPhraseId(phrases: Phrase[]): number {
  return phrases.reduce((max, phrase) => Math.max(max, phrase.id), 0) + 1
}

export function normalizeImportedPhrase(
  raw: {
    vietnamese?: string
    english?: string
    direction?: string
    id?: number
    '#'?: number | string
    addedDate?: string
  },
  fallbackId: number,
  origin: PhraseOrigin = 'imported',
): Phrase | null {
  const vietnamese = nfc(String(raw.vietnamese ?? ''))
  const english = nfc(String(raw.english ?? ''))
  if (!vietnamese || !english) return null

  const directionText = nfc(String(raw.direction ?? 'Vietnamese → English'))
  if (/arabic/i.test(directionText)) return null

  const direction: PhraseDirection = /english\s*→\s*vietnamese/i.test(directionText) || raw.direction === 'en-vi'
    ? 'en-vi'
    : 'vi-en'
  const idValue = Number(raw.id ?? raw['#'] ?? fallbackId)
  const viWords = wordCount(vietnamese)

  return hydratePhrase({
    id: Number.isFinite(idValue) ? idValue : fallbackId,
    vietnamese,
    english,
    direction,
    wordCount: viWords,
    englishWordCount: wordCount(english),
    lengthCategory: lengthCategory(viWords),
    addedDate: raw.addedDate,
  }, origin, raw.addedDate || (origin === 'bundled' ? undefined : todayIsoDate()))
}

export function parseAddedLines(vietnamese: string, english: string, bulk: string): Array<{ vietnamese: string; english: string }> {
  const rows: Array<{ vietnamese: string; english: string }> = []
  if (vietnamese.trim() && english.trim()) {
    rows.push({ vietnamese: nfc(vietnamese), english: nfc(english) })
  }
  for (const line of bulk.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const parts = trimmed.split(/\t|\s\|\s|\s[-–—]\s|,/)
    if (parts.length < 2) continue
    const vi = nfc(parts[0])
    const en = nfc(parts.slice(1).join(', '))
    if (vi && en) rows.push({ vietnamese: vi, english: en })
  }
  return rows
}

export interface MergeReport {
  phrases: Phrase[]
  added: number
  skipped: number
  kept: number
}

export function mergePhrases(
  existing: Phrase[],
  incoming: Phrase[],
  mode: ImportMode,
  options?: { skipExistingVietnamese?: boolean },
): MergeReport {
  if (mode === 'replace') {
    const usedIds = new Set<number>()
    const phrases = incoming.map((phrase, index) => {
      const match = existing.find((item) => item.key === phrase.key)
      const id = match?.id ?? (usedIds.has(phrase.id) ? nextPhraseId([...existing, ...incoming.slice(0, index)]) : phrase.id)
      usedIds.add(id)
      return hydratePhrase(
        { ...phrase, id, addedDate: match?.addedDate ?? phrase.addedDate ?? todayIsoDate() },
        match?.origin ?? phrase.origin,
        match?.addedDate ?? phrase.addedDate ?? todayIsoDate(),
      )
    })
    return { phrases, added: phrases.length, skipped: 0, kept: 0 }
  }

  const byKey = new Map(existing.map((phrase) => [phrase.key, phrase]))
  const byDuplicate = new Set(existing.map((phrase) => duplicateKey(phrase.vietnamese, phrase.english)))
  const vietnameseKeys = new Set(existing.map((phrase) => vietnameseDuplicateKey(phrase.vietnamese)))
  const usedIds = new Set(existing.map((phrase) => phrase.id))
  const phrases = [...existing]
  let added = 0
  let skipped = 0

  for (const phrase of incoming) {
    const exact = duplicateKey(phrase.vietnamese, phrase.english)
    const vietnamese = vietnameseDuplicateKey(phrase.vietnamese)
    if (byKey.has(phrase.key) || byDuplicate.has(exact)) {
      skipped += 1
      continue
    }
    if (options?.skipExistingVietnamese && vietnameseKeys.has(vietnamese)) {
      skipped += 1
      continue
    }
    let id = phrase.id
    if (!Number.isFinite(id) || usedIds.has(id)) {
      id = nextPhraseId(phrases)
    }
    const next = hydratePhrase(
      { ...phrase, id, addedDate: phrase.addedDate || todayIsoDate() },
      phrase.origin === 'added' ? 'added' : 'imported',
      phrase.addedDate || todayIsoDate(),
    )
    phrases.push(next)
    byKey.set(next.key, next)
    byDuplicate.add(exact)
    vietnameseKeys.add(vietnamese)
    usedIds.add(next.id)
    added += 1
  }

  return { phrases, added, skipped, kept: existing.length }
}

export function appendAddedPhrases(
  existing: Phrase[],
  rows: Array<{ vietnamese: string; english: string }>,
): MergeReport {
  const incoming = rows
    .map((row, index) => normalizeImportedPhrase({
      id: nextPhraseId(existing) + index,
      vietnamese: row.vietnamese,
      english: row.english,
      direction: 'vi-en',
    }, nextPhraseId(existing) + index, 'added'))
    .filter((phrase): phrase is Phrase => Boolean(phrase))
  return mergePhrases(existing, incoming, 'merge')
}

export function activePhrases(liveDataset: Phrase[] | null, customDataset: Phrase[] | null): Phrase[] {
  if (liveDataset && liveDataset.length > 0) return liveDataset.map((phrase) => hydratePhrase(phrase, phrase.origin ?? 'bundled'))
  if (customDataset && customDataset.length > 0) return customDataset.map((phrase) => hydratePhrase(phrase, phrase.origin ?? 'imported'))
  return getBundledPhrases()
}

export function exportPhrasesCsv(phrases: Phrase[]): string {
  const header = '#,Vietnamese,English,Direction,Origin,AddedDate'
  const lines = phrases.map((phrase) => {
    const direction = phrase.direction === 'en-vi' ? 'English → Vietnamese' : 'Vietnamese → English'
    return [phrase.id, phrase.vietnamese, phrase.english, direction, phrase.origin, phrase.addedDate]
      .map((value) => `"${String(value).replace(/"/g, '""')}"`)
      .join(',')
  })
  return [header, ...lines].join('\n')
}

export function exportPhrasesJson(phrases: Phrase[]): string {
  return JSON.stringify({
    version: 1,
    count: phrases.length,
    phrases,
  }, null, 2)
}

export function downloadText(filename: string, content: string, type: string): void {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
