export function googleTranslateUrl(vietnamese: string): string {
  return `https://translate.google.com/?sl=vi&tl=en&text=${encodeURIComponent(vietnamese)}&op=translate`
}

export const GOOGLE_SAVED_URL = 'https://translate.google.com/saved?sl=auto&tl=en&op=translate&hl=en-US'

export async function googleCloudTranslate(
  apiKey: string,
  text: string,
  source: 'vi' | 'en',
  target: 'vi' | 'en',
): Promise<string> {
  const key = apiKey.trim()
  if (!key) throw new Error('Add a Google Cloud Translation API key in Settings.')
  const response = await fetch(`https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: text, source, target, format: 'text' }),
  })
  if (!response.ok) throw new Error(`Google translation failed (${response.status}).`)
  const data = await response.json() as { data?: { translations?: Array<{ translatedText?: string }> } }
  const translated = data.data?.translations?.[0]?.translatedText
  if (!translated) throw new Error('Google translation returned no text.')
  return translated
}
