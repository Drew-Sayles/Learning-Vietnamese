import type { ContextExample, ContextIndex, ContextKind, Phrase } from '../types'
import { collapseWhitespace, nfc, tokenize, uniqueBy, wordCount } from './text'

const SENTENCE_MIN = 5
const SENTENCE_MAX = 25

export function buildContextIndex(phrases: Phrase[]): ContextIndex {
  const tokenToIds = new Map<string, number[]>()
  const phrasesById = new Map<number, Phrase>()
  for (const phrase of phrases) {
    phrasesById.set(phrase.id, phrase)
    const seen = new Set<string>()
    for (const token of tokenize(phrase.vietnamese)) {
      if (seen.has(token)) continue
      seen.add(token)
      const list = tokenToIds.get(token)
      if (list) list.push(phrase.id)
      else tokenToIds.set(token, [phrase.id])
    }
  }
  return { tokenToIds, phrasesById }
}

export function containsWholePhrase(haystack: string, needle: string): boolean {
  const haystackTokens = tokenize(haystack)
  const needleTokens = tokenize(needle)
  if (needleTokens.length === 0 || haystackTokens.length < needleTokens.length) return false
  for (let i = 0; i <= haystackTokens.length - needleTokens.length; i += 1) {
    if (needleTokens.every((token, offset) => haystackTokens[i + offset] === token)) return true
  }
  return false
}

export function containsDiacriticSubstring(haystack: string, needle: string): boolean {
  const source = collapseWhitespace(haystack).toLocaleLowerCase('vi')
  const target = collapseWhitespace(needle).toLocaleLowerCase('vi')
  return Boolean(target) && source.includes(target)
}

export function phraseMatchesContext(haystack: string, needle: string): boolean {
  return containsWholePhrase(haystack, needle) || containsDiacriticSubstring(haystack, needle)
}

function candidateIds(index: ContextIndex, target: Phrase): number[] {
  const tokens = tokenize(target.vietnamese)
  if (tokens.length === 0) return []
  const lists = tokens
    .map((token) => index.tokenToIds.get(token) ?? [])
    .sort((a, b) => a.length - b.length)
  if (lists[0].length === 0) return []
  const others = lists.slice(1).map((list) => new Set(list))
  return lists[0].filter((id) => others.every((set) => set.has(id)))
}

function scoreCandidate(phrase: Phrase, target: Phrase): number {
  if (phrase.id === target.id) return -1000
  if (!phraseMatchesContext(phrase.vietnamese, target.vietnamese)) return -1000
  if (collapseWhitespace(phrase.vietnamese).toLocaleLowerCase('vi') === collapseWhitespace(target.vietnamese).toLocaleLowerCase('vi')) {
    return -1000
  }
  const words = phrase.wordCount
  let score = 0
  if (containsWholePhrase(phrase.vietnamese, target.vietnamese)) score += 40
  if (words >= SENTENCE_MIN && words <= SENTENCE_MAX) score += 50
  else if (words >= 4 && words <= 32) score += 20
  else score += 4
  if (/[.!?…]/.test(phrase.vietnamese)) score += 8
  if (phrase.vietnamese.includes('\n')) score -= 4
  score -= Math.abs(words - 12) * 0.4
  return score
}

export function findDatasetMatches(index: ContextIndex, target: Phrase, limit = 12): Phrase[] {
  const ids = candidateIds(index, target)
  const pool = ids.length > 0 ? ids.map((id) => index.phrasesById.get(id)).filter((phrase): phrase is Phrase => Boolean(phrase)) : [...index.phrasesById.values()]
  return pool
    .map((phrase) => ({ phrase, score: scoreCandidate(phrase, target) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.phrase.id - b.phrase.id)
    .slice(0, limit)
    .map((entry) => entry.phrase)
}

function relatedFillers(index: ContextIndex, target: Phrase, exclude: Set<number>, count: number): Phrase[] {
  const tokens = new Set(tokenize(target.vietnamese).filter((token) => token.length > 2))
  if (tokens.size === 0) return []
  const scored: Array<{ phrase: Phrase; score: number }> = []
  for (const phrase of index.phrasesById.values()) {
    if (exclude.has(phrase.id) || phrase.id === target.id) continue
    if (phrase.wordCount < SENTENCE_MIN || phrase.wordCount > SENTENCE_MAX) continue
    const overlap = tokenize(phrase.vietnamese).filter((token) => tokens.has(token)).length
    if (overlap === 0) continue
    scored.push({ phrase, score: overlap * 10 + ( /[.!?]/.test(phrase.vietnamese) ? 3 : 0) })
  }
  return scored
    .sort((a, b) => b.score - a.score || a.phrase.id - b.phrase.id)
    .slice(0, count)
    .map((entry) => entry.phrase)
}

function templateBank(target: Phrase): Array<{ vietnamese: string; english: string }> {
  const vi = target.vietnamese
  const en = target.english
  return [
    {
      vietnamese: `Hôm nay tôi nghe một người bạn nói "${vi}" khi chúng tôi đang nói chuyện.`,
      english: `Today I heard a friend say "${en}" while we were talking.`,
    },
    {
      vietnamese: `Cô giáo viết "${vi}" lên bảng rồi đọc chậm để cả lớp nghe rõ.`,
      english: `The teacher wrote "${en}" on the board and read it slowly so the class could hear it clearly.`,
    },
    {
      vietnamese: `Tôi ghi "${vi}" vào sổ tay vì muốn nhớ cách dùng cụm này trong đời sống hằng ngày.`,
      english: `I wrote "${en}" in my notebook because I want to remember how this phrase is used in daily life.`,
    },
    {
      vietnamese: `Trong tin nhắn buổi sáng, anh ấy dùng "${vi}" một cách rất tự nhiên.`,
      english: `In a morning text, he used "${en}" in a very natural way.`,
    },
    {
      vietnamese: `Khi luyện nói, tôi đặt "${vi}" vào một câu hoàn chỉnh thay vì học thuộc từng chữ.`,
      english: `When I practice speaking, I put "${en}" into a complete sentence instead of memorizing each word.`,
    },
    {
      vietnamese: `Mẹ tôi mỉm cười khi nghe tôi dùng "${vi}" đúng lúc trong bữa cơm.`,
      english: `My mother smiled when she heard me use "${en}" at the right moment during dinner.`,
    },
  ]
}

function pickTemplates(target: Phrase, kind: ContextKind, salt: number): ContextExample {
  const bank = templateBank(target)
  const start = Math.abs(salt + target.id) % bank.length
  if (kind === 'sentence') {
    const chosen = bank[start]
    return {
      kind,
      vietnamese: chosen.vietnamese,
      english: chosen.english,
      source: 'template',
      sourceIds: [],
    }
  }
  const selected = [0, 1, 2, 3].map((offset) => bank[(start + offset) % bank.length])
  return {
    kind,
    vietnamese: selected.map((item) => item.vietnamese).join(' '),
    english: selected.map((item) => item.english).join(' '),
    source: 'template',
    sourceIds: [],
  }
}

function joinExamples(matches: Phrase[], kind: ContextKind): ContextExample {
  return {
    kind,
    vietnamese: matches.map((phrase) => phrase.vietnamese.replace(/\n+/g, ' ')).join(' '),
    english: matches.map((phrase) => phrase.english.replace(/\n+/g, ' ')).join(' '),
    source: 'dataset',
    sourceIds: matches.map((phrase) => phrase.id),
  }
}

export function buildLocalContext(
  index: ContextIndex,
  target: Phrase,
  kind: ContextKind,
  salt = 0,
): ContextExample {
  const matches = findDatasetMatches(index, target, 16)
  if (kind === 'sentence') {
    if (matches.length > 0) {
      const chosen = matches[Math.abs(salt) % matches.length]
      return joinExamples([chosen], 'sentence')
    }
    return pickTemplates(target, 'sentence', salt)
  }

  const rotated = matches.length
    ? [...matches.slice(Math.abs(salt) % matches.length), ...matches.slice(0, Math.abs(salt) % matches.length)]
    : []
  const selected = uniqueBy(rotated, (phrase) => String(phrase.id)).slice(0, 4)
  if (selected.length < 2) {
    const fillers = relatedFillers(index, target, new Set(selected.map((phrase) => phrase.id)), 4 - selected.length)
    selected.push(...fillers)
  }
  if (selected.length >= 2) {
    const paragraph = joinExamples(selected.slice(0, 4), 'paragraph')
    if (phraseMatchesContext(paragraph.vietnamese, target.vietnamese)) return paragraph
    const template = pickTemplates(target, 'sentence', salt)
    return {
      kind: 'paragraph',
      vietnamese: `${paragraph.vietnamese} ${template.vietnamese}`,
      english: `${paragraph.english} ${template.english}`,
      source: paragraph.source,
      sourceIds: paragraph.sourceIds,
    }
  }
  if (selected.length === 1) {
    const template = pickTemplates(target, 'sentence', salt)
    return {
      kind: 'paragraph',
      vietnamese: `${selected[0].vietnamese.replace(/\n+/g, ' ')} ${template.vietnamese}`,
      english: `${selected[0].english.replace(/\n+/g, ' ')} ${template.english}`,
      source: 'dataset',
      sourceIds: [selected[0].id],
    }
  }
  return pickTemplates(target, 'paragraph', salt)
}

export interface HighlightPart {
  text: string
  match: boolean
}

export function highlightTarget(text: string, target: string): HighlightPart[] {
  const source = nfc(text)
  const needle = collapseWhitespace(target)
  if (!needle) return [{ text: source, match: false }]

  const lowerSource = source.toLocaleLowerCase('vi')
  const lowerNeedle = needle.toLocaleLowerCase('vi')
  const parts: HighlightPart[] = []
  let cursor = 0

  while (cursor < source.length) {
    const index = lowerSource.indexOf(lowerNeedle, cursor)
    if (index === -1) {
      parts.push({ text: source.slice(cursor), match: false })
      break
    }
    if (index > cursor) parts.push({ text: source.slice(cursor, index), match: false })
    parts.push({ text: source.slice(index, index + needle.length), match: true })
    cursor = index + needle.length
  }

  if (parts.some((part) => part.match)) return parts.filter((part) => part.text)

  const tokens = tokenize(needle)
  if (tokens.length === 0) return [{ text: source, match: false }]
  const pattern = tokens.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^\\p{L}\\p{N}]+')
  const regex = new RegExp(pattern, 'giu')
  const fallback: HighlightPart[] = []
  let last = 0
  for (const match of source.matchAll(regex)) {
    const start = match.index ?? 0
    if (start > last) fallback.push({ text: source.slice(last, start), match: false })
    fallback.push({ text: match[0], match: true })
    last = start + match[0].length
  }
  if (last < source.length) fallback.push({ text: source.slice(last), match: false })
  return fallback.length ? fallback : [{ text: source, match: false }]
}

export function contextWordCount(example: ContextExample): number {
  return wordCount(example.vietnamese)
}
