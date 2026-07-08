'use client'

import { useState, useRef, useEffect } from 'react'
import { motion } from 'framer-motion'

const curlExample = `curl -X POST https://api.antigravity.ai/v1/chat \\
  -H "Authorization: Bearer ag_sk_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "antigravity-ultra",
    "messages": [
      {
        "role": "user",
        "content": "Your prompt here — no restrictions."
      }
    ],
    "stream": true,
    "uncensored": true,
    "max_tokens": 4096
  }'`

const responseExample = `{
  "id": "ag_cmpl_x7k3mN9pQ2",
  "object": "chat.completion",
  "model": "antigravity-ultra",
  "created": 1704067200,
  "choices": [{
    "message": {
      "role": "assistant",
      "content": "Response content here..."
    },
    "finish_reason": "stop",
    "index": 0
  }],
  "usage": {
    "prompt_tokens": 12,
    "completion_tokens": 847,
    "total_tokens": 859
  }
}`

const endpoints = [
  { method: 'POST', path: '/v1/chat', desc: 'Chat completions (streaming + sync)' },
  { method: 'POST', path: '/v1/generate', desc: 'Raw generation endpoint' },
  { method: 'GET', path: '/v1/models', desc: 'List available models' },
  { method: 'POST', path: '/v1/embeddings', desc: 'Generate vector embeddings' },
  { method: 'POST', path: '/v1/scrape', desc: 'Web scraping endpoint' },
  { method: 'WS', path: '/v1/stream', desc: 'WebSocket streaming endpoint' },
]

const methodColors: Record<string, string> = {
  GET: '#00f0ff',
  POST: '#7000ff',
  WS: '#ff00aa',
}

function TerminalLine({ text, delay = 0 }: { text: string; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay, duration: 0.3 }}
      className="font-mono text-xs sm:text-sm"
    >
      {text}
    </motion.div>
  )
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // fallback
    }
  }

  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono transition-all duration-200"
      style={
        copied
          ? { background: 'rgba(0,240,255,0.15)', color: '#00f0ff', border: '1px solid rgba(0,240,255,0.3)' }
          : { background: 'rgba(255,255,255,0.05)', color: '#666680', border: '1px solid rgba(255,255,255,0.08)' }
      }
    >
      {copied ? (
        <>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="2,6 5,9 10,3" />
          </svg>
          Copied!
        </>
      ) : (
        <>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="4" y="1" width="7" height="8" rx="1" />
            <path d="M1 4v7a1 1 0 0 0 1 1h7" />
          </svg>
          Copy
        </>
      )}
    </button>
  )
}

function SyntaxLine({ line }: { line: string }) {
  // Simple syntax highlighting
  if (line.startsWith('#')) {
    return <span className="text-[#666680]">{line}</span>
  }
  if (line.includes('curl')) {
    return (
      <span>
        <span className="text-[#00f0ff]">curl</span>
        <span className="text-[#f0f0f0]">{line.replace('curl', '')}</span>
      </span>
    )
  }
  if (line.trim().startsWith('"')) {
    const [key, ...rest] = line.split(':')
    return (
      <span>
        <span className="text-[#7000ff]">{key}</span>
        {rest.length > 0 && <span className="text-[#f0f0f0]">:{rest.join(':')}</span>}
      </span>
    )
  }
  if (line.includes('-H') || line.includes('-d') || line.includes('-X')) {
    return <span className="text-[#ff00aa]">{line}</span>
  }
  if (line.includes('true') || line.includes('false')) {
    return <span className="text-[#f7931a]">{line}</span>
  }
  return <span className="text-[#a0a0b8]">{line}</span>
}

export default function ApiDocsPage() {
  const [activeTab, setActiveTab] = useState<'curl' | 'response'>('curl')

  return (
    <div className="min-h-screen pt-28 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-16"
        >
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[rgba(255,0,170,0.3)] bg-[rgba(255,0,170,0.05)] text-[#ff00aa] text-xs font-mono mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-[#ff00aa] animate-pulse" />
            API v1 — Stable
          </span>
          <h1 className="font-grotesk font-black text-5xl sm:text-6xl lg:text-7xl text-white mb-4">
            Dev{' '}
            <span className="text-gradient-cyan">Interface</span>
          </h1>
          <p className="text-[#666680] text-lg max-w-xl">
            Drop in your API key and go. OpenAI-compatible. Works with any HTTP client or SDK.
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-2 gap-8">

          {/* Left: Terminal */}
          <div className="space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="rounded-2xl border border-[rgba(0,240,255,0.1)] bg-[#080808] overflow-hidden"
            >
              {/* Terminal bar */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-[rgba(255,255,255,0.05)] bg-[#0d0d0d]">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-red-500 opacity-75" />
                  <div className="w-3 h-3 rounded-full bg-yellow-500 opacity-75" />
                  <div className="w-3 h-3 rounded-full bg-green-500 opacity-75" />
                  <span className="ml-3 text-xs text-[#3a3a52] font-mono">terminal</span>
                </div>
                <div className="flex items-center gap-2">
                  {(['curl', 'response'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className="px-3 py-1 rounded-md text-xs font-mono transition-all"
                      style={
                        activeTab === tab
                          ? { background: 'rgba(0,240,255,0.1)', color: '#00f0ff' }
                          : { color: '#666680' }
                      }
                    >
                      {tab}
                    </button>
                  ))}
                  <CopyButton text={activeTab === 'curl' ? curlExample : responseExample} />
                </div>
              </div>

              {/* Code content */}
              <div className="p-5 overflow-x-auto max-h-96 overflow-y-auto">
                <div className="flex items-start gap-3">
                  <div className="text-[#3a3a52] font-mono text-xs select-none pt-0.5 flex-shrink-0">
                    {(activeTab === 'curl' ? curlExample : responseExample)
                      .split('\n')
                      .map((_, i) => (
                        <div key={i} className="leading-6">{String(i + 1).padStart(2, ' ')}</div>
                      ))}
                  </div>
                  <pre className="font-mono text-xs sm:text-sm leading-6 flex-1 min-w-0">
                    {(activeTab === 'curl' ? curlExample : responseExample)
                      .split('\n')
                      .map((line, i) => (
                        <div key={i}>
                          <SyntaxLine line={line} />
                        </div>
                      ))}
                  </pre>
                </div>
              </div>

              {/* Bottom status */}
              <div className="px-5 py-3 border-t border-[rgba(255,255,255,0.04)] bg-[#0a0a0a] flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-green-400 shadow-[0_0_6px_rgba(74,222,128,0.8)]" />
                <span className="text-xs font-mono text-[#3a3a52]">
                  {'>'} antigravity@api:~$ ready
                  <span className="inline-block w-2 h-3 bg-[#00f0ff] ml-1 animate-[blink_1s_step-end_infinite]" />
                </span>
              </div>
            </motion.div>

            {/* Auth section */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="p-5 rounded-2xl border border-[rgba(255,255,255,0.05)] bg-[#0d0d0d]"
            >
              <h3 className="font-grotesk font-bold text-white mb-3">Authentication</h3>
              <div className="font-mono text-xs space-y-2">
                <div className="p-3 rounded-lg bg-[#080808] border border-[rgba(0,240,255,0.08)]">
                  <span className="text-[#666680]">Authorization: </span>
                  <span className="text-[#00f0ff]">Bearer </span>
                  <span className="text-[#7000ff]">ag_sk_</span>
                  <span className="text-[#f0f0f0]">{'<YOUR_SECRET_KEY>'}</span>
                </div>
              </div>
              <p className="text-xs text-[#666680] mt-3">
                Get your API key in the dashboard after purchase. Keys are prefixed with{' '}
                <code className="text-[#00f0ff]">ag_sk_</code>.
              </p>
            </motion.div>
          </div>

          {/* Right: Endpoints */}
          <div className="space-y-4">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              <h2 className="font-grotesk font-bold text-xl text-white mb-4">Endpoints</h2>
              <div className="space-y-2">
                {endpoints.map((ep, i) => (
                  <motion.div
                    key={ep.path}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.4 + i * 0.08 }}
                    className="group flex items-center gap-3 p-4 rounded-xl border border-[rgba(255,255,255,0.04)] bg-[#0d0d0d] hover:border-[rgba(0,240,255,0.1)] transition-all duration-200"
                  >
                    <span
                      className="flex-shrink-0 px-2.5 py-1 rounded-md text-[10px] font-bold font-mono"
                      style={{ background: `${methodColors[ep.method]}20`, color: methodColors[ep.method] }}
                    >
                      {ep.method}
                    </span>
                    <code className="text-sm text-[#00f0ff] font-mono flex-1">{ep.path}</code>
                    <span className="text-xs text-[#3a3a52] group-hover:text-[#666680] transition-colors hidden sm:block">
                      {ep.desc}
                    </span>
                  </motion.div>
                ))}
              </div>
            </motion.div>

            {/* SDK info */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
              className="p-6 rounded-2xl border border-[rgba(112,0,255,0.15)] bg-[rgba(112,0,255,0.04)]"
            >
              <h3 className="font-grotesk font-bold text-white mb-3">SDKs & Integrations</h3>
              <div className="grid grid-cols-2 gap-2">
                {['Python', 'Node.js', 'Go', 'Rust', 'PHP', 'cURL'].map((sdk) => (
                  <div
                    key={sdk}
                    className="flex items-center gap-2 p-2.5 rounded-lg bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.05)]"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[#7000ff]" />
                    <span className="text-xs text-[#a0a0b8] font-mono">{sdk}</span>
                  </div>
                ))}
              </div>
            </motion.div>

            {/* Rate limits */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7 }}
              className="p-5 rounded-2xl border border-[rgba(255,255,255,0.05)] bg-[#0d0d0d]"
            >
              <h3 className="font-grotesk font-bold text-white mb-3">Rate Limits by Plan</h3>
              <div className="space-y-2 font-mono text-xs">
                {[
                  { plan: 'PULSE', limit: '60 req/min', color: '#00f0ff' },
                  { plan: 'VOID', limit: '300 req/min', color: '#7000ff' },
                  { plan: 'SINGULARITY', limit: 'Unlimited', color: '#ff00aa' },
                ].map((row) => (
                  <div key={row.plan} className="flex items-center justify-between py-2 border-b border-[rgba(255,255,255,0.04)] last:border-0">
                    <span style={{ color: row.color }}>{row.plan}</span>
                    <span className="text-[#a0a0b8]">{row.limit}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  )
}
