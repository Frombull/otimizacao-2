import { useEffect, useId, useRef, useState } from 'react'
import {
  fileToInlineData,
  getSavedApiKey,
  hasServerApiKey,
  saveApiKey,
  solveWithGemini,
} from './geminiSolver.js'

const TARGET_LABELS = {
  mms: 'M/M/s',
  mmsk: 'M/M/s/K',
  mmsn: 'M/M/s/N',
  mg1: 'M/G/1',
  prio: 'Prioridades',
  inv: 'Inverso',
  lit: 'Little',
  smin: 's mínimo',
  freq: 'Frequências',
  poi: 'Poisson',
}

export default function AiPromptDialog({ onApply }) {
  const popoverRef = useRef(null)
  const textareaRef = useRef(null)
  const fileInputRef = useRef(null)
  const popoverId = useId()

  const [shiftHeld, setShiftHeld] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [apiKey, setApiKey] = useState(() => getSavedApiKey())
  const [keyDraft, setKeyDraft] = useState(() => getSavedApiKey())
  const [serverHasKey, setServerHasKey] = useState(false)
  const [showKeyConfig, setShowKeyConfig] = useState(false)

  useEffect(() => {
    let active = true
    hasServerApiKey().then((ok) => {
      if (!active) return
      setServerHasKey(ok)
      if (!ok && !getSavedApiKey()) setShowKeyConfig(true)
    })
    return () => {
      active = false
    }
  }, [])

  const [prompt, setPrompt] = useState('')
  const [image, setImage] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  /* Revela o botão discreto no rodapé enquanto Shift estiver pressionado */
  useEffect(() => {
    const isEditable = (el) => {
      if (!el) return false
      const tag = el.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
    }
    const onKeyDown = (e) => {
      if (e.key === 'Shift' && !isEditable(document.activeElement)) {
        setShiftHeld(true)
      }
    }
    const onKeyUp = (e) => {
      if (e.key === 'Shift') setShiftHeld(false)
    }
    const onBlur = () => setShiftHeld(false)

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  /* Sincroniza estado aberto do popover nativo e foca o campo ao abrir */
  useEffect(() => {
    const el = popoverRef.current
    if (!el) return
    const onToggle = (e) => {
      const opened = e.newState === 'open'
      setIsOpen(opened)
      if (opened) {
        setError('')
        if (apiKey || serverHasKey) requestAnimationFrame(() => textareaRef.current?.focus())
      }
    }
    el.addEventListener('toggle', onToggle)
    return () => el.removeEventListener('toggle', onToggle)
  }, [apiKey, serverHasKey])

  useEffect(() => {
    return () => {
      if (image?.previewUrl) URL.revokeObjectURL(image.previewUrl)
    }
  }, [image])

  const attachFile = async (file) => {
    if (!file || !file.type.startsWith('image/')) {
      setError('Apenas imagens são suportadas.')
      return
    }
    setError('')
    try {
      const inline = await fileToInlineData(file)
      const previewUrl = URL.createObjectURL(file)
      setImage({
        name: file.name || 'imagem.png',
        previewUrl,
        ...inline,
      })
    } catch (err) {
      setError(err.message)
    }
  }

  const handlePaste = (e) => {
    const items = e.clipboardData?.items
    if (!items) return
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault()
        const file = item.getAsFile()
        if (file) attachFile(file)
        return
      }
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    const file = e.dataTransfer?.files?.[0]
    if (file) attachFile(file)
  }

  const handleSaveKey = (e) => {
    e.preventDefault()
    const clean = keyDraft.trim()
    saveApiKey(clean)
    setApiKey(clean)
    setError('')
    if (clean) {
      setShowKeyConfig(false)
      requestAnimationFrame(() => textareaRef.current?.focus())
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (loading) return
    setError('')
    setResult(null)
    setLoading(true)
    try {
      const solution = await solveWithGemini({
        apiKey,
        prompt,
        imageData: image ? { mimeType: image.mimeType, data: image.data } : null,
      })
      if (solution.target === 'model' || solution.target === 'tool') {
        onApply(solution)
      }
      setResult(solution)
    } catch (err) {
      setError(err.message || 'Erro ao consultar a API.')
    } finally {
      setLoading(false)
    }
  }

  const handleKeyDownTextarea = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      handleSubmit(e)
    }
  }

  const targetCode = result ? (result.target === 'tool' ? result.tool : result.model) : ''
  const triggerVisible = shiftHeld || isOpen

  return (
    <>
      <button
        type="button"
        className="ai-footer-trigger"
        popoverTarget={popoverId}
        data-visible={triggerVisible ? 'true' : 'false'}
        tabIndex={triggerVisible ? 0 : -1}
        aria-hidden={!triggerVisible}
        title="Assistente IA"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z" />
        </svg>
        <span>IA</span>
      </button>

      <dialog
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        className="ai-popover"
        aria-label="Prompt de IA"
      >
        {showKeyConfig && (
          <form className="ai-key-bar" onSubmit={handleSaveKey}>
            <input
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="Chave API Gemini (AIza...)"
              aria-label="Chave API Gemini"
              autoComplete="off"
              spellCheck="false"
            />
            <button type="submit" className="ai-mini-btn">
              OK
            </button>
            <a
              className="ai-key-link"
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              title="Gerar chave no Google AI Studio"
            >
              Chave
            </a>
          </form>
        )}

        <form className="ai-mini-form" onSubmit={handleSubmit}>
          <div
            className="ai-mini-box"
            onPaste={handlePaste}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
          >
            <textarea
              ref={textareaRef}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDownTextarea}
              rows={3}
              placeholder="Enunciado ou Ctrl+V (imagem)..."
              disabled={loading}
            />

            {image && (
              <div className="ai-mini-img">
                <img src={image.previewUrl} alt="Imagem anexada" />
                <span>{image.name}</span>
                <button
                  type="button"
                  className="ai-icon-btn"
                  onClick={() => setImage(null)}
                  aria-label="Remover imagem"
                  disabled={loading}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
            )}

            <div className="ai-mini-bar">
              <div className="ai-mini-tools">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) attachFile(file)
                    e.target.value = ''
                  }}
                />
                <button
                  type="button"
                  className="ai-icon-btn"
                  onClick={() => fileInputRef.current?.click()}
                  title="Anexar imagem"
                  aria-label="Anexar imagem"
                  disabled={loading}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <path d="M21 15l-5-5L5 21" />
                  </svg>
                </button>

                <button
                  type="button"
                  className="ai-icon-btn"
                  data-active={showKeyConfig ? 'true' : 'false'}
                  onClick={() => setShowKeyConfig((v) => !v)}
                  title={apiKey ? 'Alterar chave API' : 'Configurar chave API'}
                  aria-label="Configurar chave API"
                  aria-expanded={showKeyConfig}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="7.5" cy="15.5" r="4.5" />
                    <path d="M21 2l-9.6 9.6M15.5 7.5l3 3" />
                  </svg>
                </button>

                <button
                  type="button"
                  className="ai-icon-btn"
                  popoverTarget={popoverId}
                  popoverTargetAction="hide"
                  title="Fechar"
                  aria-label="Fechar"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <button
                type="submit"
                className="ai-send-btn"
                disabled={loading || (!prompt.trim() && !image)}
              >
                {loading ? '...' : 'Enviar'}
              </button>
            </div>
          </div>

          {error && <p className="ai-mini-err">{error}</p>}

          {result && (
            <div className="ai-mini-res">
              {result.target !== 'none' && (
                <div className="ai-mini-res-meta">
                  <span className="ai-result-tag">{TARGET_LABELS[targetCode] || targetCode}</span>
                  {result.unit && <span>{result.unit}</span>}
                </div>
              )}
              {result.explanation && <p>{result.explanation}</p>}
            </div>
          )}
        </form>
      </dialog>
    </>
  )
}
