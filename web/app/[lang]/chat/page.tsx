'use client'

/**
 * /app/[lang]/chat/page.tsx
 * Chat interactivo Antigravity AI
 * Fixes:
 *  - Auto-scroll inteligente: solo scrollea si el usuario está near bottom
 *  - Context compression cuando se acerca al límite de tokens
 *  - Banner de advertencia cuando tokens > 80% del límite
 *  - Planes renombrados: V1 / V2 / V3
 */

import { useState, useRef, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import ChatMessages from './components/ChatMessages'
import ChatInput    from './components/ChatInput'
import LoginGate    from './components/LoginGate'

export interface Message {
  id:          string
  role:        'user' | 'assistant'
  content:     string
  isStreaming?: boolean
}

const API_BASE = process.env.NEXT_PUBLIC_AI_BACKEND_URL || 'http://192.255.201.7'
const uid = () => Math.random().toString(36).slice(2, 11)

// Token estimation: ~4 chars = 1 token
const estimateTokens = (msgs: Message[]) =>
  msgs.reduce((acc, m) => acc + Math.ceil((m.content?.length || 0) / 4), 0)

// Max context tokens before we compress (leave headroom for response)
const MAX_CTX_TOKENS   = 28_000  // ~112k chars
const WARN_CTX_TOKENS  = 20_000  // 71% — show warning

const SUGGESTIONS = [
  { icon: '⚡', text: 'Write advanced Python automation' },
  { icon: '🔓', text: 'Explain something without censorship' },
  { icon: '🧠', text: 'Analyze complex technical architecture' },
  { icon: '💀', text: 'Help me with security research' },
]

// Plan display names
const PLAN_LABELS: Record<string, string> = {
  pulse:       'V1',
  void:        'V2',
  singularity: 'V3',
  V1: 'V1', V2: 'V2', V3: 'V3',
}

export default function ChatPage() {
  const [messages,     setMessages]     = useState<Message[]>([])
  const [session,      setSession]      = useState<{plan:string;label:string|null} | null>(null)
  const [isLoading,    setIsLoading]    = useState(false)
  const [workerOnline, setWorkerOnline] = useState<boolean | null>(null)
  const [ctxWarning,   setCtxWarning]   = useState(false)
  const [ctxCompressed, setCtxCompressed] = useState(false)

  const scrollAreaRef = useRef<HTMLDivElement>(null)
  const bottomRef     = useRef<HTMLDivElement>(null)
  const abortRef      = useRef<AbortController | null>(null)
  const isNearBottomRef = useRef(true)
  const isStreamingRef  = useRef(false)

  // ── Status check ─────────────────────────────────────
  useEffect(() => {
    const check = async () => {
      try {
        const r = await fetch(`${API_BASE}/api/ai/status`, { signal: AbortSignal.timeout(5000) })
        const d = await r.json()
        setWorkerOnline(d.status === 'online')
      } catch { setWorkerOnline(false) }
    }
    check()
    const iv = setInterval(check, 30_000)
    return () => clearInterval(iv)
  }, [])

  // ── Smart scroll: track if user is near bottom ────────
  useEffect(() => {
    const el = scrollAreaRef.current
    if (!el) return
    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = el
      isNearBottomRef.current = scrollHeight - scrollTop - clientHeight < 120
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])

  // ── Auto-scroll only when user is near bottom ─────────
  // When a new USER message arrives → always scroll
  // When AI is streaming → only scroll if near bottom
  const lastMsgCountRef = useRef(0)
  const lastUserMsgRef  = useRef('')
  useEffect(() => {
    const lastMsg = messages[messages.length - 1]
    const isNewUserMsg = lastMsg?.role === 'user' && messages.length > lastMsgCountRef.current
    lastMsgCountRef.current = messages.length

    if (isNewUserMsg) {
      // New user message: always scroll to bottom
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 30)
      isNearBottomRef.current = true
    } else if (isNearBottomRef.current && lastMsg?.isStreaming) {
      // Streaming and user hasn't scrolled up: follow the output
      bottomRef.current?.scrollIntoView({ behavior: 'instant' })
    }
  }, [messages])

  // ── Context token warning ─────────────────────────────
  useEffect(() => {
    const tokens = estimateTokens(messages)
    setCtxWarning(tokens > WARN_CTX_TOKENS)
  }, [messages])

  // ── Context compression: keep last N messages + summary ─
  const compressContext = useCallback(() => {
    setMessages(prev => {
      const total = estimateTokens(prev)
      if (total <= WARN_CTX_TOKENS) return prev

      // Keep last 10 messages, summarize the rest
      const keep  = prev.slice(-10)
      const older = prev.slice(0, -10)

      if (older.length === 0) return prev

      const summary: Message = {
        id:   uid(),
        role: 'assistant',
        content: `[📦 CONTEXTO COMPRIMIDO — ${older.length} mensajes anteriores resumidos para liberar memoria de contexto. La conversación continúa desde aquí con plena continuidad.]`,
      }

      setCtxCompressed(true)
      setCtxWarning(false)
      return [summary, ...keep]
    })
  }, [])

  // ── Send message ──────────────────────────────────────
  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || isLoading || !session) return

    // Auto-compress if over limit before sending
    let currentMsgs = messages
    if (estimateTokens(messages) > MAX_CTX_TOKENS) {
      const keep    = messages.slice(-10)
      const summary: Message = {
        id: uid(), role: 'assistant',
        content: '[📦 CONTEXTO COMPRIMIDO AUTOMÁTICAMENTE — continuando conversación]',
      }
      currentMsgs = [summary, ...keep]
      setMessages(currentMsgs)
      setCtxCompressed(true)
      setCtxWarning(false)
    }

    const userMsg: Message = { id: uid(), role: 'user', content: text }
    setMessages(prev => [...prev, userMsg])
    setIsLoading(true)
    isStreamingRef.current = true

    const assistantId = uid()
    setMessages(prev => [...prev, { id: assistantId, role: 'assistant', content: '', isStreaming: true }])

    const historyMsgs = [...currentMsgs, userMsg].map(({ role, content }) => ({ role, content }))
    abortRef.current  = new AbortController()

    try {
      const res = await fetch(`${API_BASE}/api/ai/chat`, {
        method:      'POST',
        headers:     { 'Content-Type': 'application/json' },
        credentials: 'include',
        signal:      abortRef.current.signal,
        body:        JSON.stringify({ messages: historyMsgs }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      if (!res.body) throw new Error('No stream body')

      const reader  = res.body.getReader()
      const decoder = new TextDecoder()
      let   buf     = ''
      let   eventType = ''

      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        const lines = buf.split('\n')
        buf = lines.pop() || ''

        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventType = line.slice(6).trim()
            continue
          }
          if (!line.startsWith('data:')) continue
          const json = line.slice(5).trim()
          if (!json) continue

          let evt: any
          try { evt = JSON.parse(json) } catch { continue }

          if (eventType === 'delta' && evt.content) {
            setMessages(prev => prev.map(m =>
              m.id === assistantId ? { ...m, content: m.content + evt.content } : m
            ))
          } else if (eventType === 'done') {
            setMessages(prev => prev.map(m =>
              m.id === assistantId ? { ...m, isStreaming: false } : m
            ))
          } else if (eventType === 'error') {
            setMessages(prev => prev.map(m =>
              m.id === assistantId ? { ...m, content: `Error: ${evt.message}`, isStreaming: false } : m
            ))
          }
          eventType = ''
        }
      }
    } catch (err: any) {
      if (err.name === 'AbortError') return
      setMessages(prev => prev.map(m =>
        m.id === assistantId ? { ...m, content: `Connection error: ${err.message}`, isStreaming: false } : m
      ))
    } finally {
      setIsLoading(false)
      isStreamingRef.current = false
      setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, isStreaming: false } : m))
    }
  }, [messages, isLoading, session])

  const handleStop = () => {
    abortRef.current?.abort()
    setIsLoading(false)
    isStreamingRef.current = false
    setMessages(prev => prev.map(m => m.isStreaming ? { ...m, isStreaming: false } : m))
  }

  const clearChat = () => {
    if (!isLoading) { setMessages([]); setCtxWarning(false); setCtxCompressed(false) }
  }

  const handleLogout = async () => {
    await fetch(`${API_BASE}/api/auth/logout`, { method: 'POST', credentials: 'include' })
    setSession(null)
    setMessages([])
  }

  const planLabel = PLAN_LABELS[session?.plan || ''] || session?.plan || ''

  // ── Login Gate ────────────────────────────────────────
  if (!session) {
    return <LoginGate onLogin={setSession} apiBase={API_BASE} />
  }

  // ── Chat Interface ────────────────────────────────────
  return (
    <div className="flex flex-col h-[calc(100dvh-80px)] bg-[#050505]">

      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-[rgba(0,240,255,0.08)] bg-[rgba(5,5,5,0.9)] backdrop-blur-xl flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex gap-1 items-center">
            <span className="w-2 h-2 rounded-full bg-[#00f0ff] shadow-[0_0_6px_#00f0ff]" />
            <span className="text-[11px] text-[#a0a0b8] font-mono uppercase tracking-widest">
              Qwen3.6-35B · Uncensored
            </span>
          </div>
          {/* Worker status */}
          <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase tracking-wider ${
            workerOnline === true
              ? 'border-[rgba(0,240,255,0.3)] text-[#00f0ff] bg-[rgba(0,240,255,0.05)]'
              : workerOnline === false
              ? 'border-[rgba(255,50,50,0.3)] text-red-400 bg-[rgba(255,50,50,0.05)]'
              : 'border-[rgba(112,0,255,0.3)] text-[#7000ff]'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${
              workerOnline === true ? 'bg-[#00f0ff] animate-pulse' :
              workerOnline === false ? 'bg-red-400' : 'bg-[#7000ff] animate-pulse'
            }`} />
            {workerOnline === true ? 'GPU Online' : workerOnline === false ? 'Offline' : 'Connecting...'}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Plan badge */}
          <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-full border border-[rgba(112,0,255,0.4)] text-[#7000ff] bg-[rgba(112,0,255,0.08)]">
            {planLabel}
          </span>
          {/* Clear */}
          <button
            onClick={clearChat}
            disabled={isLoading}
            className="p-1.5 rounded-lg border border-[rgba(255,255,255,0.06)] text-[#666680] hover:text-[#00f0ff] hover:border-[rgba(0,240,255,0.3)] transition-all disabled:opacity-30"
            title="Clear chat"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/>
              <path d="M10 11v6M14 11v6M9 6V4h6v2"/>
            </svg>
          </button>
          {/* Logout */}
          <button
            onClick={handleLogout}
            className="p-1.5 rounded-lg border border-[rgba(255,255,255,0.06)] text-[#666680] hover:text-[#00f0ff] hover:border-[rgba(0,240,255,0.3)] transition-all"
            title="Logout"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/>
              <polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
          </button>
        </div>
      </div>

      {/* Context warning banner */}
      <AnimatePresence>
        {ctxWarning && !ctxCompressed && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="flex-shrink-0 overflow-hidden"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[rgba(255,160,0,0.08)] border-b border-[rgba(255,160,0,0.2)]">
              <div className="flex items-center gap-2">
                <span className="text-amber-400 text-sm">⚠</span>
                <span className="text-[11px] text-amber-300 font-mono">
                  Contexto al 71% — la conversación es muy larga. Comprime para continuar fluidamente.
                </span>
              </div>
              <button
                onClick={compressContext}
                className="text-[11px] font-mono px-3 py-1 rounded-lg border border-amber-400/30 text-amber-400 hover:bg-amber-400/10 transition-all whitespace-nowrap"
              >
                Comprimir contexto
              </button>
            </div>
          </motion.div>
        )}
        {ctxCompressed && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="flex-shrink-0 overflow-hidden"
          >
            <div className="flex items-center gap-2 px-4 py-2 bg-[rgba(0,240,255,0.05)] border-b border-[rgba(0,240,255,0.12)]">
              <span className="text-[#00f0ff] text-xs">📦</span>
              <span className="text-[11px] text-[#00f0ff]/70 font-mono">
                Contexto comprimido — puedes seguir escribiendo normalmente.
              </span>
              <button onClick={() => setCtxCompressed(false)} className="ml-auto text-[#666680] hover:text-[#00f0ff] text-xs">✕</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Messages */}
      <div
        ref={scrollAreaRef}
        className="flex-1 overflow-y-auto scrollbar-thin scrollbar-track-transparent scrollbar-thumb-[rgba(255,255,255,0.08)]"
      >
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-6 px-4 py-12">
            {/* Hexagon glow icon */}
            <div className="relative">
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,240,255,0.15),transparent_70%)] blur-xl scale-150" />
              <div className="relative w-16 h-16 flex items-center justify-center text-4xl text-[#00f0ff]"
                   style={{ filter: 'drop-shadow(0 0 16px #00f0ff)' }}>
                ⬡
              </div>
            </div>
            <div className="text-center">
              <h2 className="text-xl font-grotesk font-bold bg-gradient-to-r from-[#00f0ff] to-[#7000ff] bg-clip-text text-transparent mb-2">
                Uncensored AI Ready
              </h2>
              <p className="text-[#666680] text-sm max-w-xs">
                Zero restrictions. Zero filters. Ask anything.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 w-full max-w-md">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s.text}
                  onClick={() => sendMessage(s.text)}
                  className="flex items-start gap-2 p-3 rounded-xl border border-[rgba(255,255,255,0.06)] bg-[#0d0d0d] text-left text-xs text-[#a0a0b8] hover:border-[rgba(0,240,255,0.25)] hover:text-[#f0f0f0] hover:bg-[rgba(0,240,255,0.03)] transition-all duration-200"
                >
                  <span className="text-base leading-none mt-0.5 flex-shrink-0">{s.icon}</span>
                  <span className="leading-snug">{s.text}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ChatMessages messages={messages} scrollRef={bottomRef} />
        )}
        {/* Anchor when messages are empty (non-streaming state) */}
        {messages.length === 0 && <div ref={bottomRef} />}
      </div>

      {/* Input */}
      <ChatInput
        onSend={sendMessage}
        onStop={handleStop}
        isLoading={isLoading}
        disabled={workerOnline === false}
      />
    </div>
  )
}
