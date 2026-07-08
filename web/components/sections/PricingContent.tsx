'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import CryptoCheckoutModal from '@/components/ui/CryptoCheckoutModal'

const plans = [
  {
    id: 'pulse',
    name: 'PULSE',
    tagline: 'Get started, no friction.',
    price: { monthly: 100, annual: 80 },
    color: '#00f0ff',
    glow: 'rgba(0,240,255,0.15)',
    border: 'rgba(0,240,255,0.25)',
    features: [
      '500K tokens / month',
      'REST API access',
      'No content filtering',
      'Up to 60 req/min',
      'Email support',
      '1 API key',
      'Basic webhooks',
    ],
    cta: 'Start with Pulse',
    popular: false,
  },
  {
    id: 'void',
    name: 'VOID',
    tagline: 'For serious operators.',
    price: { monthly: 300, annual: 240 },
    color: '#7000ff',
    glow: 'rgba(112,0,255,0.2)',
    border: 'rgba(112,0,255,0.4)',
    features: [
      '2M tokens / month',
      'REST + WebSocket API',
      'Zero censorship mode',
      'Up to 300 req/min',
      'Priority Telegram support',
      '5 API keys',
      'Full webhook suite',
      'Scraping toolkit',
      'Bot automation SDK',
    ],
    cta: 'Enter the Void',
    popular: true,
  },
  {
    id: 'singularity',
    name: 'SINGULARITY',
    tagline: 'Unlimited. Unrestricted.',
    price: { monthly: 500, annual: 400 },
    color: '#ff00aa',
    glow: 'rgba(255,0,170,0.15)',
    border: 'rgba(255,0,170,0.25)',
    features: [
      'Unlimited tokens',
      'All API protocols',
      'Max uncensored mode',
      'Unlimited req/min',
      '24/7 dedicated support',
      'Unlimited API keys',
      'Custom webhooks',
      'Scraping toolkit (Pro)',
      'Bot automation SDK (Pro)',
      'Private node option',
      'Custom fine-tuning',
    ],
    cta: 'Reach Singularity',
    popular: false,
  },
]

const paymentMethods = [
  { name: 'USDT', icon: '₮', category: 'Crypto', color: '#26a17b' },
  { name: 'Bitcoin', icon: '₿', category: 'Crypto', color: '#f7931a' },
  { name: 'ETH', icon: 'Ξ', category: 'Crypto', color: '#627eea' },
  { name: 'Binance Pay', icon: 'B', category: 'Crypto', color: '#f3ba2f' },
  { name: 'Skrill', icon: 'S', category: 'Wallet', color: '#862165' },
  { name: 'Wise', icon: 'W', category: 'Wallet', color: '#00b9ff' },
  { name: 'Payoneer', icon: 'P', category: 'Card', color: '#ff4800' },
  { name: 'Revolut', icon: 'R', category: 'Card', color: '#191c33' },
]

export default function PricingContent({ dict }: { dict: any }) {
  const [billing, setBilling] = useState<'monthly' | 'annual'>('monthly')
  const [selectedPlan, setSelectedPlan] = useState<{ id: string; title: string; price: string } | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)

  return (
    <div className="min-h-screen pt-28 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[rgba(0,240,255,0.2)] bg-[rgba(0,240,255,0.05)] text-[#00f0ff] text-xs font-mono mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00f0ff] animate-pulse" />
            Transparent pricing. No hidden fees.
          </span>
          <h1 className="font-grotesk font-black text-5xl sm:text-6xl lg:text-7xl text-white mb-4">
            {dict.title}{' '}
            <span className="text-gradient-cyan">{dict.titleHighlight}</span>
          </h1>
          <p className="text-[#666680] text-lg max-w-xl mx-auto">
            {dict.subtitle}
          </p>

          {/* Billing toggle */}
          <div className="mt-8 inline-flex items-center gap-3 p-1.5 rounded-xl bg-[#0d0d0d] border border-[rgba(255,255,255,0.06)]">
            {(['monthly', 'annual'] as const).map((option) => (
              <button
                key={option}
                onClick={() => setBilling(option)}
                className="relative px-5 py-2 rounded-lg text-sm font-medium transition-all duration-200"
              >
                {billing === option && (
                  <motion.div
                    layoutId="billing-active"
                    className="absolute inset-0 bg-[rgba(0,240,255,0.1)] rounded-lg border border-[rgba(0,240,255,0.2)]"
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  />
                )}
                <span className={`relative z-10 capitalize ${billing === option ? 'text-[#00f0ff]' : 'text-[#666680]'}`}>
                  {dict[option] || option}
                  {option === 'annual' && (
                    <span className="ml-2 text-xs text-[#00f0ff] font-mono">-20%</span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </motion.div>

        {/* Pricing cards */}
        <div className="grid lg:grid-cols-3 gap-6 mb-24">
          {plans.map((plan, i) => (
            <motion.div
              key={plan.id}
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.15, duration: 0.6 }}
              className={`relative group rounded-2xl p-[1px] transition-all duration-500 ${
                plan.popular ? 'scale-[1.02] lg:scale-105' : ''
              }`}
              style={{
                background: plan.popular
                  ? `linear-gradient(135deg, ${plan.color}, rgba(0,0,0,0))`
                  : `linear-gradient(135deg, ${plan.border}, transparent)`,
              }}
            >
              {plan.popular && (
                <div
                  className="absolute -top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-4 py-1 rounded-full text-xs font-bold font-mono text-white"
                  style={{ background: `linear-gradient(90deg, ${plan.color}, #ff00aa)` }}
                >
                  <svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor">
                    <polygon points="4,0 5.5,3 8,3 6,5 7,8 4,6 1,8 2,5 0,3 2.5,3" />
                  </svg>
                  MOST POPULAR
                </div>
              )}

              <div
                className="relative h-full rounded-2xl p-6 sm:p-8 flex flex-col"
                style={{
                  background: `linear-gradient(135deg, rgba(13,13,24,0.95) 0%, rgba(5,5,5,0.98) 100%)`,
                }}
              >
                {/* Hover glow */}
                <div
                  className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                  style={{ background: `radial-gradient(ellipse at top, ${plan.glow}, transparent 70%)` }}
                />

                {/* Plan header */}
                <div className="mb-6">
                  <span className="font-mono text-xs font-bold tracking-[0.2em]" style={{ color: plan.color }}>
                    {plan.name}
                  </span>
                  <p className="text-[#666680] text-sm mt-1">{plan.tagline}</p>
                </div>

                {/* Price */}
                <div className="mb-8">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={billing}
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      transition={{ duration: 0.2 }}
                    >
                      <span className="text-5xl font-grotesk font-black text-white">
                        ${plan.price[billing]}
                      </span>
                      <span className="text-[#666680] text-sm ml-2">/mo</span>
                    </motion.div>
                  </AnimatePresence>
                  {billing === 'annual' && (
                    <p className="text-xs text-[#666680] mt-1">
                      Billed ${plan.price.annual * 12}/year
                    </p>
                  )}
                </div>

                {/* Features */}
                <ul className="space-y-3 mb-8 flex-1">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-center gap-3 text-sm text-[#a0a0b8]">
                      <span className="flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center" style={{ background: `${plan.color}20` }}>
                        <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                          <polyline points="1,4 3,6 7,2" stroke={plan.color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </span>
                      {feature}
                    </li>
                  ))}
                </ul>

                {/* CTA */}
                <button
                  onClick={() => {
                    setSelectedPlan({
                      id: plan.id,
                      title: plan.name,
                      price: plan.price[billing].toString(),
                    })
                    setIsModalOpen(true)
                  }}
                  className="block w-full text-center py-3.5 rounded-xl font-grotesk font-bold text-sm transition-all duration-300"
                  style={
                    plan.popular
                      ? {
                          background: `linear-gradient(135deg, ${plan.color}, #ff00aa)`,
                          color: '#050505',
                          boxShadow: `0 0 30px ${plan.glow}`,
                        }
                      : {
                          border: `1px solid ${plan.border}`,
                          color: plan.color,
                        }
                  }
                >
                  {plan.cta}
                </button>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Payment methods */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="rounded-2xl border border-[rgba(255,255,255,0.05)] bg-[#0d0d0d] p-8 sm:p-12"
        >
          <div className="text-center mb-10">
            <h2 className="font-grotesk font-bold text-2xl sm:text-3xl text-white mb-3">
              {dict.payHowYouWant}
            </h2>
            <p className="text-[#666680] text-sm">
              {dict.payDesc}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {paymentMethods.map((method) => (
              <div
                key={method.name}
                className="group flex flex-col items-center gap-3 p-4 rounded-xl border border-[rgba(255,255,255,0.05)] hover:border-[rgba(0,240,255,0.15)] bg-[rgba(255,255,255,0.02)] hover:bg-[rgba(0,240,255,0.03)] transition-all duration-300 cursor-default"
              >
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold font-mono"
                  style={{ background: `${method.color}20`, color: method.color }}
                >
                  {method.icon}
                </div>
                <div className="text-center">
                  <div className="text-xs font-semibold text-[#f0f0f0]">{method.name}</div>
                  <div className="text-[10px] text-[#3a3a52] font-mono mt-0.5">{method.category}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 p-4 rounded-xl bg-[rgba(0,240,255,0.04)] border border-[rgba(0,240,255,0.08)] flex items-start gap-3">
            <svg className="flex-shrink-0 mt-0.5 text-[#00f0ff]" width="16" height="16" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
            </svg>
            <p className="text-xs text-[#666680] leading-relaxed">
              <strong className="text-[#a0a0b8]">Crypto-first policy:</strong> All payments are processed on-chain.
              USDT (TRC20/ERC20) is preferred. Payments are non-reversible and instant.
              No KYC required for plans under $500/mo.
            </p>
          </div>
        </motion.div>

      </div>
      
      <CryptoCheckoutModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        plan={selectedPlan}
      />
    </div>
  )
}
