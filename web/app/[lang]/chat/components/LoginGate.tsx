'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

interface LoginGateProps {
  onLogin: (session: { plan: string; label: string | null }) => void
  apiBase: string
}

export default function LoginGate({ onLogin, apiBase }: LoginGateProps) {
  const [apiKey,     setApiKey]     = useState('')
  const [error,      setError]      = useState('')
  const [isLoading,  setIsLoading]  = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError('')

    try {
      const res = await fetch(`${apiBase}/api/auth/login`, {
        method:      'POST',
        headers:     { 'Content-Type': 'application/json' },
        credentials: 'include',
        body:        JSON.stringify({ apiKey: apiKey.trim() }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error || `Error ${res.status}`)
      }
      const data = await res.json()
      onLogin({ plan: data.plan, label: data.label })
    } catch (err: any) {
      setError(err.message || 'Authentication failed')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-[calc(100dvh-80px)] flex items-center justify-center px-4 bg-[#050505]"
         style={{
           backgroundImage: `
             linear-gradient(rgba(0,240,255,0.025) 1px, transparent 1px),
             linear-gradient(90deg, rgba(0,240,255,0.025) 1px, transparent 1px)
           `,
           backgroundSize: '48px 48px'
         }}>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="w-full max-w-md"
      >
        {/* Glow behind card */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-[radial-gradient(ellipse,rgba(0,240,255,0.06),transparent_70%)]" />
        </div>

        <div className="relative bg-[#0d0d0d] border border-[rgba(0,240,255,0.08)] rounded-2xl p-8"
             style={{ boxShadow: '0 40px 80px rgba(0,0,0,0.6), 0 0 0 1px rgba(0,240,255,0.04)' }}>

          {/* Header */}
          <div className="flex items-center gap-3 mb-6">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#00f0ff] to-[#7000ff] flex items-center justify-center text-lg"
                 style={{ boxShadow: '0 0 20px rgba(0,240,255,0.3)' }}>
              ⬡
            </div>
            <div>
              <div className="text-[10px] tracking-[0.2em] font-mono text-[#666680] uppercase">Antigravity</div>
              <div className="text-xs font-grotesk font-semibold text-[#a0a0b8]">Uncensored AI</div>
            </div>
          </div>

          <h1 className="text-2xl font-grotesk font-bold text-[#f0f0f0] mb-2">
            Access the Engine
          </h1>
          <p className="text-sm text-[#666680] mb-8 leading-relaxed">
            Enter your API key to start chatting with the uncensored Dolphin model. Find your key in your dashboard.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Key input */}
            <div className="relative group">
              <input
                id="apiKeyInput"
                type="password"
                placeholder="sk-pulse-xxxx  ·  sk-void-xxxx  ·  sk-sing-xxxx"
                value={apiKey}
                onChange={e => setApiKey(e.target.value)}
                className="w-full bg-[#111118] border border-[rgba(255,255,255,0.07)] rounded-xl px-4 py-3 text-sm font-mono text-[#f0f0f0] placeholder:text-[#3a3a52] outline-none transition-all duration-200
                  focus:border-[rgba(0,240,255,0.4)] focus:shadow-[0_0_0_1px_rgba(0,240,255,0.15),0_0_20px_rgba(0,240,255,0.05)]"
                autoComplete="off"
                required
              />
            </div>

            {/* Error */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="px-3 py-2 rounded-lg bg-[rgba(255,50,50,0.07)] border border-[rgba(255,50,50,0.2)] text-red-400 text-xs"
                >
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Submit */}
            <button
              id="loginBtn"
              type="submit"
              disabled={isLoading || !apiKey.trim()}
              className="w-full py-3 rounded-xl font-grotesk font-semibold text-sm text-[#050505] transition-all duration-200
                bg-gradient-to-r from-[#00f0ff] to-[#00b8cc]
                shadow-[0_0_20px_rgba(0,240,255,0.2)]
                hover:shadow-[0_0_30px_rgba(0,240,255,0.4)] hover:-translate-y-px
                disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0"
            >
              {isLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="32" strokeDashoffset="8" strokeLinecap="round"/>
                  </svg>
                  Authenticating...
                </span>
              ) : (
                'Initialize Session →'
              )}
            </button>
          </form>

          {/* Plans hint */}
          <div className="mt-6 pt-5 border-t border-[rgba(255,255,255,0.05)]">
            <div className="flex gap-2 justify-center">
              {['PULSE', 'VOID', 'SINGULARITY'].map((plan, i) => (
                <span key={plan} className={`text-[10px] font-mono tracking-wider px-2 py-0.5 rounded-full border ${
                  i === 0 ? 'border-[rgba(0,240,255,0.2)] text-[#00f0ff] bg-[rgba(0,240,255,0.05)]' :
                  i === 1 ? 'border-[rgba(112,0,255,0.2)] text-[#7000ff] bg-[rgba(112,0,255,0.05)]' :
                  'border-[rgba(255,0,170,0.2)] text-[#ff00aa] bg-[rgba(255,0,170,0.05)]'
                }`}>
                  {plan}
                </span>
              ))}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  )
}

