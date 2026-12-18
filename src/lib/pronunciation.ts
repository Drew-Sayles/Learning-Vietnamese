import type { PronunciationScore, PronunciationWordScore, QuizSettings } from '../types'
import { collapseWhitespace, tokenize } from './text'

export interface SpeechRecognitionLike extends EventTarget {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  continuous: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}

export interface SpeechRecognitionResultEventLike {
  resultIndex: number
  results: ArrayLike<{
    isFinal: boolean
    length: number
    [index: number]: { transcript: string; confidence: number }
  }>
}

type RecognitionConstructor = new () => SpeechRecognitionLike

export function getSpeechRecognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const candidate = window as Window & {
    SpeechRecognition?: RecognitionConstructor
    webkitSpeechRecognition?: RecognitionConstructor
  }
  return candidate.SpeechRecognition ?? candidate.webkitSpeechRecognition ?? null
}

export function speechRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null
}

export function mediaRecordingSupported(): boolean {
  return typeof window !== 'undefined'
    && typeof MediaRecorder !== 'undefined'
    && Boolean(navigator.mediaDevices?.getUserMedia)
}

export function stripVietnameseDiacritics(value: string): string {
  return collapseWhitespace(value)
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLocaleLowerCase('vi')
}

export function scorePronunciation(
  target: string,
  heard: string,
  alternatives: string[] = [],
): PronunciationScore {
  const targetTokens = tokenize(target)
  const heardTokens = tokenize(heard)
  const used = new Set<number>()
  const words: PronunciationWordScore[] = []

  for (const targetToken of targetTokens) {
    let exactIndex = -1
    let toneIndex = -1
    for (let i = 0; i < heardTokens.length; i += 1) {
      if (used.has(i)) continue
      if (heardTokens[i] === targetToken) {
        exactIndex = i
        break
      }
      if (toneIndex === -1 && stripVietnameseDiacritics(heardTokens[i]) === stripVietnameseDiacritics(targetToken)) {
        toneIndex = i
      }
    }
    if (exactIndex >= 0) {
      used.add(exactIndex)
      words.push({ target: targetToken, heard: heardTokens[exactIndex], match: 'exact' })
    } else if (toneIndex >= 0) {
      used.add(toneIndex)
      words.push({ target: targetToken, heard: heardTokens[toneIndex], match: 'tone' })
    } else {
      words.push({ target: targetToken, heard: null, match: 'missed' })
    }
  }

  heardTokens.forEach((token, index) => {
    if (!used.has(index)) words.push({ target: '', heard: token, match: 'extra' })
  })

  const exactCount = words.filter((word) => word.match === 'exact').length
  const toneCount = words.filter((word) => word.match === 'tone').length
  const missedCount = words.filter((word) => word.match === 'missed').length
  const denom = Math.max(targetTokens.length, 1)
  const score = Math.round(((exactCount + toneCount * 0.55) / denom) * 100)

  return {
    score: Math.max(0, Math.min(100, score)),
    exactCount,
    toneCount,
    missedCount,
    words,
    heardText: collapseWhitespace(heard),
    alternatives: alternatives.map(collapseWhitespace).filter(Boolean),
  }
}

export function pronunciationResultKind(score: number): 'correct' | 'almost' | 'incorrect' {
  if (score >= 85) return 'correct'
  if (score >= 60) return 'almost'
  return 'incorrect'
}

function pickRecorderMime(): string {
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
  return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? ''
}

export interface CaptureSession {
  stop: () => Promise<{ blob: Blob | null; heard: string; alternatives: string[]; recognitionError: string | null }>
}

export async function startPronunciationCapture(
  onInterim: (text: string) => void,
): Promise<CaptureSession> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const mimeType = pickRecorderMime()
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
  const chunks: BlobPart[] = []
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data)
  }
  recorder.start()

  const Recognition = getSpeechRecognitionConstructor()
  let heard = ''
  let alternatives: string[] = []
  let recognitionError: string | null = Recognition ? null : 'Speech recognition is not available in this browser.'
  let recognition: SpeechRecognitionLike | null = null

  if (Recognition) {
    recognition = new Recognition()
    recognition.lang = 'vi-VN'
    recognition.interimResults = true
    recognition.maxAlternatives = 5
    recognition.continuous = true
    recognition.onresult = (event) => {
      const finals: string[] = []
      const alts: string[] = []
      let interim = ''
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i]
        const top = result[0]?.transcript ?? ''
        if (result.isFinal) {
          finals.push(top)
          for (let alt = 0; alt < result.length; alt += 1) {
            const transcript = result[alt]?.transcript
            if (transcript) alts.push(transcript)
          }
        } else {
          interim += top
        }
      }
      heard = collapseWhitespace(finals.join(' '))
      alternatives = [...new Set(alts.map(collapseWhitespace).filter(Boolean))].slice(0, 5)
      onInterim(collapseWhitespace(`${heard} ${interim}`))
    }
    recognition.onerror = (event) => {
      recognitionError = event.error
    }
    try {
      recognition.start()
    } catch (error) {
      recognitionError = error instanceof Error ? error.message : 'Could not start speech recognition.'
    }
  }

  return {
    stop: () => new Promise((resolve) => {
      const finish = () => {
        stream.getTracks().forEach((track) => track.stop())
        const blob = chunks.length ? new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }) : null
        resolve({ blob, heard, alternatives, recognitionError })
      }
      recognition?.stop()
      if (recorder.state === 'inactive') {
        finish()
        return
      }
      recorder.onstop = finish
      recorder.stop()
    }),
  }
}

export function whisperAvailable(settings: QuizSettings): boolean {
  return Boolean(settings.aiApiKey.trim()) && (settings.aiProvider === 'openai' || settings.aiProvider === 'compatible')
}

export async function transcribeWithWhisper(settings: QuizSettings, blob: Blob): Promise<string> {
  if (!whisperAvailable(settings)) {
    throw new Error('Add an OpenAI API key in Settings to use Whisper transcription.')
  }
  const base = (settings.aiEndpoint || 'https://api.openai.com/v1').replace(/\/$/, '')
  const body = new FormData()
  body.append('file', blob, 'pronunciation.webm')
  body.append('model', 'whisper-1')
  body.append('language', 'vi')
  const response = await fetch(`${base}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${settings.aiApiKey.trim()}` },
    body,
  })
  if (!response.ok) {
    throw new Error(`Whisper request failed (${response.status}).`)
  }
  const data = await response.json() as { text?: string }
  return collapseWhitespace(data.text ?? '')
}
