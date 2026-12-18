export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

export function pickVietnameseVoice(): SpeechSynthesisVoice | null {
  if (!speechSupported()) return null
  const voices = window.speechSynthesis.getVoices()
  return (
    voices.find((voice) => voice.lang.toLowerCase() === 'vi-vn') ||
    voices.find((voice) => voice.lang.toLowerCase().startsWith('vi')) ||
    null
  )
}

export function speakVietnamese(text: string, rate = 0.92): boolean {
  if (!speechSupported() || !text.trim()) return false
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'vi-VN'
  utterance.rate = rate
  const voice = pickVietnameseVoice()
  if (voice) utterance.voice = voice
  window.speechSynthesis.speak(utterance)
  return true
}

export function stopSpeaking(): void {
  if (!speechSupported()) return
  window.speechSynthesis.cancel()
}
