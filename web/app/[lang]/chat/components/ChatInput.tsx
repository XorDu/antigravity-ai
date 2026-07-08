'use client'

import { useState, useRef, useEffect, KeyboardEvent } from 'react'

interface ChatInputProps {
  onSend:    (text: string) => void
  onStop:    () => void
  isLoading: boolean
  disabled?: boolean
}

export default function ChatInput({ onSend, onStop, isLoading, disabled = false }: ChatInputProps) {
  const [value, setValue]   = useState('')
  const textRef             = useRef<HTMLTextAreaElement>(null)

  // Auto-resize
  useEffect(() => {
    const ta = textRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = Math.min(ta.scrollHeight, 160) + 'px'
  }, [value])

  useEffect(() => {
    if (!isLoading) textRef.current?.focus()
  }, [isLoading])

  const handleSend = () => {
    if (!value.trim() || isLoading || disabled) return
    onSend(value.trim())
    setValue('')
    if (textRef.current) textRef.current.style.height = 'auto'
  }

  const handleKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() }
  }

  const canSend = value.trim().length > 0 && !isLoading && !disabled

  return (
    <div className="px-4 pb-4 pt-2 border-t border-[rgba(0,240,255,0.06)] bg-[#050505]">
      <div className={`flex items-end gap-2 rounded-2xl border px-4 py-2 transition-all duration-200 ${
        isLoading
          ? 'border-[rgba(0,240,255,0.25)] shadow-[0_0_0_1px_rgba(0,240,255,0.1),0_0_20px_rgba(0,240,255,0.04)] bg-[#0d0d0d]'
          : 'border-[rgba(255,255,255,0.07)] bg-[#0d0d0d] focus-within:border-[rgba(0,240,255,0.25)] focus-within:shadow-[0_0_0_1px_rgba(0,240,255,0.08)]'
      }`}>
        <textarea
          id="chatInput"
          ref={textRef}
          value={value}
          onChange={e => setValue(e.target.value)}
          onKeyDown={handleKey}
          disabled={isLoading || disabled}
          rows={1}
          placeholder={
            disabled
              ? '⚠ GPU worker offline — waiting for connection...'
              : 'Ask anything... (Enter to send, Shift+Enter for newline)'
          }
          className="flex-1 bg-transparent border-none outline-none resize-none text-sm text-[#f0f0f0] placeholder:text-[#3a3a52] font-inter leading-relaxed py-1.5 max-h-40 overflow-y-auto scrollbar-thin scrollbar-track-transparent scrollbar-thumb-[rgba(255,255,255,0.08)]"
        />

        <div className="flex items-end gap-1.5 pb-1 flex-shrink-0">
          {/* Char count */}
          {value.length > 100 && (
            <span className="text-[10px] text-[#3a3a52] font-mono mb-0.5">
              {value.length}
            </span>
          )}

          {isLoading ? (
            /* Stop button */
            <button
              id="stopBtn"
              onClick={onStop}
              className="w-9 h-9 rounded-xl flex items-center justify-center bg-[rgba(255,50,50,0.1)] border border-[rgba(255,50,50,0.25)] text-red-400 hover:bg-[rgba(255,50,50,0.2)] transition-all"
              title="Stop generation"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="6" width="12" height="12" rx="2"/>
              </svg>
            </button>
          ) : (
            /* Send button */
            <button
              id="sendBtn"
              onClick={handleSend}
              disabled={!canSend}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-200 ${
                canSend
                  ? 'bg-gradient-to-br from-[#00f0ff] to-[#00b8cc] text-[#050505] shadow-[0_0_16px_rgba(0,240,255,0.3)] hover:shadow-[0_0_24px_rgba(0,240,255,0.5)] hover:scale-105'
                  : 'bg-[#111118] border border-[rgba(255,255,255,0.06)] text-[#3a3a52]'
              }`}
              title="Send (Enter)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13"/>
                <polygon points="22 2 15 22 11 13 2 9 22 2"/>
              </svg>
            </button>
          )}
        </div>
      </div>

      <p className="text-center text-[10px] text-[#3a3a52] font-mono mt-2">
        ANTIGRAVITY · dolphin-2.9.2-qwen2-32b · Uncensored · No logs
      </p>
    </div>
  )
}
