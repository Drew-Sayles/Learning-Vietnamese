import type { AiProvider, ContextExample, ContextKind, Phrase, QuizSettings } from '../types'
import { containsDiacriticSubstring, containsWholePhrase } from './context'

interface AiConfig {
  provider: AiProvider
  apiKey: string
  endpoint: string
  model: string
}

function defaultModel(provider: AiProvider): string {
  if (provider === 'anthropic') return 'claude-3-5-haiku-latest'
  if (provider === 'gemini') return 'gemini-2.0-flash'
  return 'gpt-4o-mini'
}

function extractJson(text: string): { vietnamese?: string; english?: string } {
  const trimmed = text.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1] : trimmed
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start === -1 || end === -1) throw new Error('The AI response did not include JSON.')
  return JSON.parse(candidate.slice(start, end + 1)) as { vietnamese?: string; english?: string }
}

function buildPrompt(phrase: Phrase, kind: ContextKind): string {
  const shape = kind === 'sentence'
    ? 'one natural Vietnamese sentence of about 8 to 20 words'
    : 'a short Vietnamese paragraph of 2 to 4 sentences'
  return [
    `Write ${shape} that uses this exact Vietnamese phrase: "${phrase.vietnamese}".`,
    `The phrase means: "${phrase.english}".`,
    'The Vietnamese text must contain the exact phrase with original diacritics.',
    'Keep the tone everyday and natural.',
    'Return only JSON with keys "vietnamese" and "english".',
    'The English value should translate the whole context, not just the target phrase.',
  ].join(' ')
}

async function readError(response: Response): Promise<string> {
  try {
    const text = await response.text()
    return text.slice(0, 240) || response.statusText
  } catch {
    return response.statusText
  }
}

async function callOpenAiCompatible(config: AiConfig, prompt: string): Promise<string> {
  const base = (config.endpoint || 'https://api.openai.com/v1').replace(/\/$/, '')
  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model || defaultModel(config.provider),
      temperature: 0.8,
      messages: [
        { role: 'system', content: 'You write concise bilingual language-learning examples.' },
        { role: 'user', content: prompt },
      ],
    }),
  })
  if (!response.ok) throw new Error(`AI request failed: ${await readError(response)}`)
  const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> }
  return data.choices?.[0]?.message?.content ?? ''
}

async function callAnthropic(config: AiConfig, prompt: string): Promise<string> {
  const base = (config.endpoint || 'https://api.anthropic.com').replace(/\/$/, '')
  const response = await fetch(`${base}/v1/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: config.model || defaultModel('anthropic'),
      max_tokens: 400,
      messages: [{ role: 'user', content: prompt }],
    }),
  })
  if (!response.ok) throw new Error(`AI request failed: ${await readError(response)}`)
  const data = await response.json() as { content?: Array<{ text?: string }> }
  return data.content?.map((part) => part.text ?? '').join('\n') ?? ''
}

async function callGemini(config: AiConfig, prompt: string): Promise<string> {
  const model = config.model || defaultModel('gemini')
  const base = (config.endpoint || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '')
  const response = await fetch(`${base}/models/${model}:generateContent?key=${encodeURIComponent(config.apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
    }),
  })
  if (!response.ok) throw new Error(`AI request failed: ${await readError(response)}`)
  const data = await response.json() as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  }
  return data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('\n') ?? ''
}

export function aiConfigured(settings: QuizSettings): boolean {
  return Boolean(settings.aiApiKey.trim())
}

export async function generateAiContext(
  settings: QuizSettings,
  phrase: Phrase,
  kind: ContextKind,
): Promise<ContextExample> {
  if (!aiConfigured(settings)) throw new Error('Add an AI API key in Settings to generate fresh context.')
  const config: AiConfig = {
    provider: settings.aiProvider,
    apiKey: settings.aiApiKey.trim(),
    endpoint: settings.aiEndpoint.trim(),
    model: settings.aiModel.trim(),
  }
  const prompt = buildPrompt(phrase, kind)
  const raw = config.provider === 'anthropic'
    ? await callAnthropic(config, prompt)
    : config.provider === 'gemini'
      ? await callGemini(config, prompt)
      : await callOpenAiCompatible(config, prompt)

  const parsed = extractJson(raw)
  const vietnamese = (parsed.vietnamese ?? '').trim()
  const english = (parsed.english ?? '').trim()
  if (!vietnamese || !english) throw new Error('The AI response was missing Vietnamese or English text.')
  if (!containsWholePhrase(vietnamese, phrase.vietnamese) && !containsDiacriticSubstring(vietnamese, phrase.vietnamese)) {
    throw new Error('The AI context did not include the tested phrase.')
  }
  return {
    kind,
    vietnamese,
    english,
    source: 'ai',
    sourceIds: [],
  }
}
