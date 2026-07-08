'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

interface CryptoModalProps {
  isOpen: boolean
  onClose: () => void
  plan: {
    id: string
    title: string
    price: string
  } | null
}

export default function CryptoCheckoutModal({ isOpen, onClose, plan }: CryptoModalProps) {
  const [selectedCrypto, setSelectedCrypto] = useState<'USDT' | 'BTC' | 'ETH'>('USDT')
  const [order, setOrder] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  // Reset state when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setOrder(null)
      setSelectedCrypto('USDT')
    }
  }, [isOpen])

  const handleGenerateOrder = async () => {
    if (!plan) return
    setLoading(true)
    try {
      const res = await fetch('/api/payments/crypto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: plan.id, currency: selectedCrypto })
      })
      const data = await res.json()
      if (res.ok) {
        setOrder(data)
      } else {
        alert(data.error || 'Error generating order')
      }
    } catch (e) {
      alert('Network error')
    }
    setLoading(false)
  }

  const handleCopy = () => {
    if (order?.depositAddress) {
      navigator.clipboard.writeText(order.depositAddress)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <AnimatePresence>
      {isOpen && plan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          />
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="relative w-full max-w-md bg-[#0a0a0f] border border-[rgba(0,240,255,0.2)] rounded-2xl p-6 shadow-[0_0_40px_rgba(0,240,255,0.1)] overflow-hidden"
          >
            {/* Background glow */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[80%] h-[100px] bg-[#00f0ff] opacity-10 blur-[80px] rounded-full pointer-events-none" />

            <div className="flex justify-between items-center mb-6 relative">
              <h3 className="text-xl font-grotesk font-bold text-[#f0f0f0]">
                Checkout: <span className="text-[#00f0ff]">{plan.title}</span>
              </h3>
              <button onClick={onClose} className="text-[#666680] hover:text-white transition-colors">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            {!order ? (
              <div className="space-y-6 relative">
                <div>
                  <label className="block text-sm font-mono text-[#666680] mb-3 uppercase tracking-wider">Select Cryptocurrency</label>
                  <div className="grid grid-cols-3 gap-3">
                    {['USDT', 'BTC', 'ETH'].map((crypto) => (
                      <button
                        key={crypto}
                        onClick={() => setSelectedCrypto(crypto as any)}
                        className={`py-3 rounded-lg border text-sm font-bold transition-all ${
                          selectedCrypto === crypto 
                            ? 'border-[#00f0ff] bg-[#00f0ff]/10 text-[#00f0ff]' 
                            : 'border-[rgba(255,255,255,0.1)] text-[#666680] hover:border-[rgba(255,255,255,0.2)]'
                        }`}
                      >
                        {crypto}
                      </button>
                    ))}
                  </div>
                  {selectedCrypto === 'USDT' && (
                    <p className="text-xs text-[#00f0ff] mt-2 opacity-80">* TRC20 / ERC20 Network supported</p>
                  )}
                </div>

                <div className="bg-[#111118] border border-[rgba(255,255,255,0.05)] rounded-lg p-4 flex justify-between items-center">
                  <span className="text-[#666680] font-mono text-sm uppercase">Total to Pay</span>
                  <span className="text-xl font-bold font-grotesk">${plan.price}</span>
                </div>

                <button
                  onClick={handleGenerateOrder}
                  disabled={loading}
                  className="w-full py-4 rounded-lg font-grotesk font-bold text-sm tracking-wide text-[#050505] transition-all duration-300 hover:scale-[1.02]"
                  style={{
                    background: 'linear-gradient(135deg, #00f0ff, #7000ff)',
                    boxShadow: '0 0 20px rgba(0,240,255,0.2)',
                  }}
                >
                  {loading ? 'Generating...' : 'Generate Payment Address'}
                </button>
              </div>
            ) : (
              <div className="space-y-6 relative text-center">
                <div className="bg-[#050505] rounded-xl p-4 inline-block border border-[rgba(0,240,255,0.2)]">
                  {/* Mock QR Code space */}
                  <div className="w-48 h-48 bg-white rounded flex items-center justify-center p-2">
                    <img 
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${order.depositAddress}`} 
                      alt="QR Code"
                      className="w-full h-full"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-[#666680] text-sm">Send exactly</p>
                  <p className="text-3xl font-bold font-mono text-[#f0f0f0]">
                    {order.cryptoAmount} <span className="text-[#00f0ff] text-xl">{order.currency}</span>
                  </p>
                </div>

                <div className="bg-[#111118] border border-[rgba(255,255,255,0.05)] rounded-lg p-3 text-left">
                  <p className="text-[#666680] text-xs font-mono uppercase mb-1">Deposit Address</p>
                  <div className="flex items-center gap-2">
                    <p className="text-[#f0f0f0] font-mono text-sm truncate flex-1">{order.depositAddress}</p>
                    <button onClick={handleCopy} className="p-2 rounded hover:bg-white/5 text-[#00f0ff]">
                      {copied ? (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6L9 17l-5-5"/></svg>
                      ) : (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-2 text-sm text-[#ff00aa] font-mono">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#ff00aa] opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-[#ff00aa]"></span>
                  </span>
                  Awaiting Payment...
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
