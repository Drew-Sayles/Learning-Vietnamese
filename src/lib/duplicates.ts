import { emptyStats } from './defaults'
import type { Phrase, PhraseStats } from '../types'
import { collapseWhitespace, nfc, phraseKey, wordCount } from './text'

const TRAILING_PUNCTUATION = /[.,?!;]+$/u

export function normalizeDuplicateText(value: string): string {
  return collapseWhitespace(value).toLocaleLowerCase('vi').replace(TRAILING_PUNCTUATION, '').trim()
}

export function duplicateKey(vietnamese: string, english: string): string {
  return `${normalizeDuplicateText(vietnamese)}||${normalizeDuplicateText(english)}`
}

export function vietnameseDuplicateKey(vietnamese: string): string {
  return normalizeDuplicateText(vietnamese)
}

export interface AddRow {
  vietnamese: string
  english: string
}

export interface AddConflict {
  vietnamese: string
  english: string
  existing: Phrase[]
}

export interface DuplicateGroup {
  key: string
  phrases: Phrase[]
}

export interface DuplicateScan {
  exact: DuplicateGroup[]
  sameVietnamese: DuplicateGroup[]
}

export interface CleanupResult {
  phrases: Phrase[]
  stats: Record<string, PhraseStats>
  remap: Array<[number, number]>
  removed: number
}

export function mergeEnglish(existing: string, incoming: string): string {
  const parts: string[] = []
  const seen = new Set<string>()
  for (const piece of `${existing}; ${incoming}`.split(/\s*(?:;|\/|\|)\s*/)) {
    const trimmed = collapseWhitespace(piece)
    const key = normalizeDuplicateText(trimmed)
    if (!key || seen.has(key)) continue
    seen.add(key)
    parts.push(trimmed)
  }
  return parts.join('; ')
}

export function withEnglish(phrase: Phrase, english: string): Phrase {
  const clean = nfc(english)
  return {
    ...phrase,
    english: clean,
    key: phraseKey(phrase.vietnamese, clean),
    englishWordCount: wordCount(clean),
  }
}

export function preferredPhrase(phrases: Phrase[]): Phrase {
  return [...phrases].sort((a, b) => {
    const rank = (phrase: Phrase) => (phrase.origin === 'bundled' ? 0 : phrase.origin === 'imported' ? 1 : 2)
    return rank(a) - rank(b) || a.id - b.id
  })[0]
}

export function classifyAdditions(existing: Phrase[], rows: AddRow[]): {
  fresh: AddRow[]
  exactSkipped: number
  conflicts: AddConflict[]
} {
  const exactKeys = new Set(existing.map((phrase) => duplicateKey(phrase.vietnamese, phrase.english)))
  const byVietnamese = new Map<string, Phrase[]>()
  for (const phrase of existing) {
    const key = vietnameseDuplicateKey(phrase.vietnamese)
    byVietnamese.set(key, [...(byVietnamese.get(key) ?? []), phrase])
  }

  const fresh: AddRow[] = []
  const conflicts: AddConflict[] = []
  let exactSkipped = 0
  for (const row of rows) {
    if (!vietnameseDuplicateKey(row.vietnamese) || !normalizeDuplicateText(row.english)) continue
    const key = duplicateKey(row.vietnamese, row.english)
    if (exactKeys.has(key)) {
      exactSkipped += 1
      continue
    }
    const same = byVietnamese.get(vietnameseDuplicateKey(row.vietnamese)) ?? []
    if (same.length > 0) {
      conflicts.push({ vietnamese: collapseWhitespace(row.vietnamese), english: collapseWhitespace(row.english), existing: same })
      continue
    }
    fresh.push({ vietnamese: collapseWhitespace(row.vietnamese), english: collapseWhitespace(row.english) })
    exactKeys.add(key)
  }
  return { fresh, exactSkipped, conflicts }
}

export function scanDuplicates(phrases: Phrase[]): DuplicateScan {
  const exactMap = new Map<string, Phrase[]>()
  const vietnameseMap = new Map<string, Phrase[]>()
  for (const phrase of phrases) {
    const exact = duplicateKey(phrase.vietnamese, phrase.english)
    const vietnamese = vietnameseDuplicateKey(phrase.vietnamese)
    exactMap.set(exact, [...(exactMap.get(exact) ?? []), phrase])
    vietnameseMap.set(vietnamese, [...(vietnameseMap.get(vietnamese) ?? []), phrase])
  }
  const exact = [...exactMap.entries()]
    .filter(([, group]) => group.length > 1)
    .map(([key, group]) => ({ key, phrases: group }))
  const sameVietnamese = [...vietnameseMap.entries()]
    .filter(([, group]) => new Set(group.map((phrase) => normalizeDuplicateText(phrase.english))).size > 1)
    .map(([key, group]) => ({ key, phrases: group }))
  return { exact, sameVietnamese }
}

export function duplicateGroupCount(scan: DuplicateScan): number {
  return scan.exact.length + scan.sameVietnamese.length
}

function statsAreEmpty(stats: PhraseStats): boolean {
  return !stats.bookmarked && !stats.masteredAt && stats.seen === 0 && stats.correct === 0 && stats.incorrect === 0 && stats.almost === 0
}

export function combineStats(left: PhraseStats | undefined, right: PhraseStats | undefined): PhraseStats | undefined {
  if (!left && !right) return undefined
  const a = left ?? emptyStats()
  const b = right ?? emptyStats()
  const later = a.lastSeen >= b.lastSeen ? a : b
  const masteredCandidates = [a.masteredAt, b.masteredAt].filter((value): value is number => value != null)
  const correct = a.correct + b.correct
  const combined: PhraseStats = {
    seen: a.seen + b.seen,
    correct,
    incorrect: a.incorrect + b.incorrect,
    almost: a.almost + b.almost,
    lastResult: later.lastResult,
    lastSeen: Math.max(a.lastSeen, b.lastSeen),
    masteredAt: masteredCandidates.length > 0 ? Math.min(...masteredCandidates) : (correct >= 3 && later.lastResult === 'correct' && later.lastSeen > 0 ? later.lastSeen : null),
    bookmarked: a.bookmarked || b.bookmarked,
  }
  return statsAreEmpty(combined) ? undefined : combined
}

export function mergeStatsOnto(stats: Record<string, PhraseStats>, keepId: number, dropIds: number[]): Record<string, PhraseStats> {
  const next = { ...stats }
  let kept: PhraseStats | undefined = next[String(keepId)]
  for (const id of dropIds) {
    kept = combineStats(kept, next[String(id)])
    delete next[String(id)]
  }
  if (kept) next[String(keepId)] = kept
  else delete next[String(keepId)]
  return next
}

function dropPhrases(phrases: Phrase[], dropIds: Set<number>, keep?: { id: number; english: string }): Phrase[] {
  return phrases.flatMap((phrase) => {
    if (dropIds.has(phrase.id)) return []
    if (keep && phrase.id === keep.id) return [withEnglish(phrase, keep.english)]
    return [phrase]
  })
}

export function removeExactDuplicates(phrases: Phrase[], stats: Record<string, PhraseStats>): CleanupResult {
  let nextPhrases = phrases
  let nextStats = stats
  const remap: Array<[number, number]> = []
  let removed = 0
  for (const group of scanDuplicates(phrases).exact) {
    const keep = preferredPhrase(group.phrases)
    const drop = group.phrases.filter((phrase) => phrase.id !== keep.id)
    const dropIds = new Set(drop.map((phrase) => phrase.id))
    nextPhrases = dropPhrases(nextPhrases, dropIds)
    nextStats = mergeStatsOnto(nextStats, keep.id, [...dropIds])
    for (const phrase of drop) remap.push([phrase.id, keep.id])
    removed += drop.length
  }
  return { phrases: nextPhrases, stats: nextStats, remap, removed }
}

export function resolveVietnameseGroup(
  phrases: Phrase[],
  stats: Record<string, PhraseStats>,
  group: Phrase[],
  mode: 'keep-one' | 'merge',
): CleanupResult {
  const keep = preferredPhrase(group)
  const drop = group.filter((phrase) => phrase.id !== keep.id)
  const dropIds = new Set(drop.map((phrase) => phrase.id))
  const english = mode === 'merge'
    ? drop.reduce((text, phrase) => mergeEnglish(text, phrase.english), keep.english)
    : keep.english
  return {
    phrases: dropPhrases(phrases, dropIds, mode === 'merge' ? { id: keep.id, english } : undefined),
    stats: mergeStatsOnto(stats, keep.id, [...dropIds]),
    remap: drop.map((phrase) => [phrase.id, keep.id]),
    removed: drop.length,
  }
}
