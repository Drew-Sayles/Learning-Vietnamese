import { useEffect, useMemo, useState } from 'react'
import { aiConfigured, generateAiContext } from '../lib/aiContext'
import { buildLocalContext, highlightTarget } from '../lib/context'
import { speakVietnamese } from '../lib/speech'
import type { ContextExample, ContextIndex, ContextKind, ContextMode, Phrase, QuizSettings } from '../types'

interface ContextPanelProps {
  phrase: Phrase
  mode: ContextMode
  index: ContextIndex
  settings: QuizSettings
  answered: boolean
  speechAvailable: boolean
}

export function ContextPanel({
  phrase,
  mode,
  index,
  settings,
  answered,
  speechAvailable,
}: ContextPanelProps) {
  const [kind, setKind] = useState<ContextKind>(mode === 'auto-paragraph' ? 'paragraph' : 'sentence')
  const [example, setExample] = useState<ContextExample | null>(null)
  const [salt, setSalt] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showTranslation, setShowTranslation] = useState(false)
  const [requested, setRequested] = useState(mode === 'auto-sentence' || mode === 'auto-paragraph')

  const canUseAi = aiConfigured(settings)

  useEffect(() => {
    setKind(mode === 'auto-paragraph' ? 'paragraph' : 'sentence')
    setExample(null)
    setSalt(0)
    setError('')
    setShowTranslation(false)
    setRequested(mode === 'auto-sentence' || mode === 'auto-paragraph')
  }, [phrase.id, mode])

  useEffect(() => {
    if (answered) setShowTranslation(true)
  }, [answered])

  useEffect(() => {
    if (mode === 'off' || !requested) return
    let cancelled = false

    async function load() {
      setLoading(true)
      setError('')
      try {
        if (settings.preferAiContext && canUseAi) {
          const generated = await generateAiContext(settings, phrase, kind)
          if (!cancelled) setExample(generated)
        } else {
          const local = buildLocalContext(index, phrase, kind, salt)
          if (!cancelled) setExample(local)
        }
      } catch (err) {
        const local = buildLocalContext(index, phrase, kind, salt)
        if (!cancelled) {
          setExample(local)
          setError(err instanceof Error ? err.message : 'Could not generate AI context.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [requested, kind, salt, phrase, index, mode, settings, canUseAi])

  const parts = useMemo(
    () => (example ? highlightTarget(example.vietnamese, phrase.vietnamese) : []),
    [example, phrase.vietnamese],
  )

  if (mode === 'off') return null

  async function regenerateAi() {
    setRequested(true)
    setLoading(true)
    setError('')
    try {
      const generated = await generateAiContext(settings, phrase, kind)
      setExample(generated)
      setShowTranslation(answered)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate AI context.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="context-panel" aria-live="polite">
      <div className="context-toolbar">
        <div>
          <p className="eyebrow">Context</p>
          <h2>See the phrase in use</h2>
        </div>
        {mode === 'on-demand' && !requested ? (
          <div className="context-actions">
            <button
              type="button"
              className="chip-btn"
              onClick={() => {
                setKind('sentence')
                setRequested(true)
              }}
            >
              Sentence
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => {
                setKind('paragraph')
                setRequested(true)
              }}
            >
              Paragraph
            </button>
          </div>
        ) : (
          <div className="context-actions">
            <button
              type="button"
              className={`chip-btn ${kind === 'sentence' ? 'active' : ''}`}
              onClick={() => {
                setKind('sentence')
                setRequested(true)
              }}
            >
              Sentence
            </button>
            <button
              type="button"
              className={`chip-btn ${kind === 'paragraph' ? 'active' : ''}`}
              onClick={() => {
                setKind('paragraph')
                setRequested(true)
              }}
            >
              Paragraph
            </button>
          </div>
        )}
      </div>

      {requested ? (
        <div className="context-body">
          {loading ? <p className="muted">Finding a natural example…</p> : null}
          {example ? (
            <>
              <p className="context-vi">
                {parts.map((part, index) =>
                  part.match ? (
                    <mark key={`${part.text}-${index}`}>{part.text}</mark>
                  ) : (
                    <span key={`${part.text}-${index}`}>{part.text}</span>
                  ),
                )}
              </p>
              <div className="context-meta">
                <span className="source-pill">
                  {example.source === 'dataset'
                    ? 'From your saved phrases'
                    : example.source === 'ai'
                      ? 'AI generated'
                      : 'Practice template'}
                </span>
                {speechAvailable && settings.audioEnabled ? (
                  <button
                    type="button"
                    className="text-btn"
                    onClick={() => speakVietnamese(example.vietnamese)}
                  >
                    Hear context
                  </button>
                ) : null}
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => setShowTranslation((value) => !value)}
                >
                  {showTranslation ? 'Hide context translation' : 'Show context translation'}
                </button>
              </div>
              {showTranslation ? <p className="context-en">{example.english}</p> : null}
            </>
          ) : null}
          {error ? <p className="error-text">{error} Showing a local example instead.</p> : null}
          <div className="context-footer">
            <button
              type="button"
              className="text-btn"
              onClick={() => {
                setSalt((value) => value + 1)
                setRequested(true)
              }}
            >
              Another example
            </button>
            {canUseAi ? (
              <button type="button" className="text-btn" onClick={() => void regenerateAi()}>
                Regenerate with AI
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="muted">Ask for a sentence or short paragraph when you want extra reading context. The English stays hidden until you reveal it, then it opens automatically after you answer.</p>
      )}
    </section>
  )
}
