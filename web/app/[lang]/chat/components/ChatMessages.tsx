'use client'

/**
 * ChatMessages.tsx
 * Fix: No forzar scroll durante streaming, solo al enviar nuevo mensaje
 * Fix: Mantener posición de scroll mientras la IA responde
 */

import { useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'

export interface Message {
  id:          string
  role:        'user' | 'assistant'
  content:     string
  isStreaming?: boolean
}

// ── Code Block with copy button ──────────────────────────
function CodeBlock({ language, code }: { language: string; code: string }) {
  const copy = () => navigator.clipboard.writeText(code).catch(() => {})

  return (
    <div className="relative group my-3 rounded-xl overflow-hidden border border-[rgba(0,240,255,0.1)] bg-[#0a0a12]">
      <div className="flex items-center justify-between px-4 py-2 bg-[#0d0d18] border-b border-[rgba(255,255,255,0.05)]">
        <span className="text-[10px] font-mono text-[#666680] uppercase tracking-widest">
          {language || 'code'}
        </span>
        <button
          onClick={copy}
          className="text-[10px] font-mono text-[#666680] hover:text-[#00f0ff] transition-colors px-2 py-0.5 rounded border border-transparent hover:border-[rgba(0,240,255,0.2)]"
        >
          copy
        </button>
      </div>
      <SyntaxHighlighter
        language={language || 'text'}
        style={oneDark}
        customStyle={{
          margin: 0,
          padding: '1rem',
          background: 'transparent',
          fontSize: '0.78rem',
          lineHeight: '1.6',
        }}
        wrapLongLines={false}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  )
}

// ── Single message bubble ────────────────────────────────
function MessageBubble({ msg }: { msg: Message }) {
  const isUser = msg.role === 'user'

  return (
    <motion.div
      layout={false}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={`flex gap-3 px-4 py-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
    >
      {/* Avatar */}
      {!isUser && (
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#00f0ff] to-[#0077ff] flex items-center justify-center text-[#050505] text-[10px] font-bold flex-shrink-0 mt-0.5"
             style={{ boxShadow: '0 0 12px rgba(0,240,255,0.3)' }}>
          AGY
        </div>
      )}

      {/* Content */}
      {isUser ? (
        <div className="max-w-[78%] px-4 py-3 rounded-2xl rounded-tr-sm bg-gradient-to-br from-[#7000ff]/20 to-[#5500cc]/20 border border-[rgba(112,0,255,0.25)] text-sm text-[#f0f0f0] leading-relaxed whitespace-pre-wrap">
          {msg.content}
        </div>
      ) : (
        <div
          className="
            flex-1 min-w-0 text-sm text-[#d4d4e8] leading-relaxed font-inter
            [&_pre]:my-0 [&_pre]:p-0
            [&_p]:mb-3 [&_p:last-child]:mb-0
            [&_h1]:text-base [&_h1]:font-bold [&_h1]:text-[#00f0ff] [&_h1]:mb-2
            [&_h2]:text-sm [&_h2]:font-semibold [&_h2]:text-[#00f0ff] [&_h2]:mb-1.5
            [&_h3]:text-sm [&_h3]:font-medium [&_h3]:text-[#a0a0b8] [&_h3]:mb-1
            [&_ul]:pl-4 [&_ul]:mb-3 [&_li]:mb-1
            [&_ol]:pl-4 [&_ol]:mb-3
            [&_strong]:text-[#f0f0f0] [&_strong]:font-semibold
            [&_em]:text-[#a0a0b8]
          "
        >
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              code({ inline, className, children, ...props }: any) {
                const match = /language-(\w+)/.exec(className || '')
                const lang  = match?.[1] || ''
                const code  = String(children).replace(/\n$/, '')
                if (!inline && (match || code.includes('\n'))) {
                  return <CodeBlock language={lang} code={code} />
                }
                return (
                  <code
                    className="bg-[rgba(0,240,255,0.08)] border border-[rgba(0,240,255,0.15)] text-[#00f0ff] px-1.5 py-0.5 rounded-md font-mono text-[0.8em]"
                    {...props}
                  >
                    {children}
                  </code>
                )
              },
              table({ children }) {
                return (
                  <div className="overflow-x-auto my-3 rounded-xl border border-[rgba(255,255,255,0.07)]">
                    <table className="w-full text-xs border-collapse">{children}</table>
                  </div>
                )
              },
              th({ children }) {
                return <th className="bg-[#111118] px-3 py-2 text-left text-[#00f0ff] font-semibold border-b border-[rgba(255,255,255,0.06)] whitespace-nowrap">{children}</th>
              },
              td({ children }) {
                return <td className="px-3 py-2 border-b border-[rgba(255,255,255,0.04)] text-[#a0a0b8]">{children}</td>
              },
              a({ href, children }) {
                return <a href={href} target="_blank" rel="noopener noreferrer" className="text-[#00f0ff] underline underline-offset-2 hover:opacity-75 transition-opacity">{children}</a>
              },
              blockquote({ children }) {
                return <blockquote className="border-l-2 border-[#7000ff] pl-3 my-2 text-[#666680] italic bg-[rgba(112,0,255,0.05)] rounded-r-lg py-1">{children}</blockquote>
              },
            }}
          >
            {msg.content}
          </ReactMarkdown>

          {/* Streaming cursor */}
          {msg.isStreaming && (
            <span className="inline-block w-0.5 h-4 bg-[#00f0ff] ml-0.5 align-middle rounded-full"
                  style={{ boxShadow: '0 0 6px #00f0ff', animation: 'blink 0.8s step-end infinite' }} />
          )}
        </div>
      )}

      {/* User avatar */}
      {isUser && (
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#7000ff] to-[#5500cc] flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0 mt-0.5">
          YOU
        </div>
      )}
    </motion.div>
  )
}

// ── Messages list ─────────────────────────────────────────
interface ChatMessagesProps {
  messages: Message[]
  scrollRef?: React.RefObject<HTMLDivElement | null>
}

export default function ChatMessages({ messages, scrollRef }: ChatMessagesProps) {
  return (
    <div className="py-4 max-w-4xl mx-auto w-full">
      <AnimatePresence initial={false}>
        {messages.map(msg => (
          <MessageBubble key={msg.id} msg={msg} />
        ))}
      </AnimatePresence>
      {/* Anchor for scroll */}
      <div ref={scrollRef} />
    </div>
  )
}
