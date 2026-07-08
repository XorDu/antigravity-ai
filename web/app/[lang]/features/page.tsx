'use client'

import { useRef } from 'react'
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion'

// Geometric SVG icons — no emojis
const icons = {
  censorship: (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="9" />
      <line x1="4" y1="4" x2="18" y2="18" />
    </svg>
  ),
  bots: (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="7" width="16" height="11" rx="2" />
      <path d="M8 7V5a3 3 0 0 1 6 0v2" />
      <circle cx="9" cy="13" r="1.5" fill="currentColor" stroke="none"/>
      <circle cx="13" cy="13" r="1.5" fill="currentColor" stroke="none"/>
    </svg>
  ),
  scraping: (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="3" />
      <path d="M11 2v3M11 17v3M2 11h3M17 11h3" />
      <path d="M4.9 4.9l2.1 2.1M14.9 14.9l2.1 2.1M4.9 17.1l2.1-2.1M14.9 7.1l2.1-2.1" />
    </svg>
  ),
  api: (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="16 3 21 3 21 8" />
      <line x1="4" y1="20" x2="21" y2="3" />
      <polyline points="21 16 21 21 16 21" />
      <line x1="15" y1="15" x2="21" y2="21" />
      <line x1="4" y1="4" x2="9" y2="9" />
    </svg>
  ),
  speed: (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 11a8 8 0 1 1-8-8" />
      <path d="M19 3v8h-8" />
    </svg>
  ),
  privacy: (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 2L3 6v5c0 4.4 3.4 8.5 8 9.5 4.6-1 8-5.1 8-9.5V6L11 2z" />
      <polyline points="8 11 10 13 14 9" />
    </svg>
  ),
  analytics: (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10" />
      <line x1="12" y1="20" x2="12" y2="4" />
      <line x1="6" y1="20" x2="6" y2="14" />
    </svg>
  ),
  global: (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="9" />
      <line x1="2" y1="11" x2="20" y2="11" />
      <path d="M11 2a15.3 15.3 0 0 1 4 9 15.3 15.3 0 0 1-4 9 15.3 15.3 0 0 1-4-9 15.3 15.3 0 0 1 4-9z" />
    </svg>
  ),
}

const features = [
  {
    id: 'censorship',
    title: 'Zero Censorship Operations',
    description:
      'No topic is off-limits. Antigravity runs on a raw inference layer with no content policy enforcement. Every prompt executes exactly as written.',
    icon: icons.censorship,
    color: '#00f0ff',
    glow: 'rgba(0,240,255,0.08)',
    tags: ['Uncensored', 'Raw Output', 'No Filtering'],
    size: 'large',
  },
  {
    id: 'bots',
    title: 'Bot & Network Automation',
    description:
      'Integrated SDK for automating social platforms, messaging systems, and custom bots at scale. Multi-account, multi-session, parallel execution.',
    icon: icons.bots,
    color: '#7000ff',
    glow: 'rgba(112,0,255,0.08)',
    tags: ['SDK', 'Multi-Account', 'Parallel'],
    size: 'medium',
  },
  {
    id: 'scraping',
    title: 'Scraping Without Limits',
    description:
      'Extract data from any website. JS rendering, CAPTCHA resolution, residential proxy rotation — all included. Zero throttling from our infrastructure.',
    icon: icons.scraping,
    color: '#ff00aa',
    glow: 'rgba(255,0,170,0.08)',
    tags: ['CAPTCHA Bypass', 'JS Render', 'Proxy Rotation'],
    size: 'medium',
  },
  {
    id: 'api',
    title: 'Direct API Access',
    description:
      'Raw REST and WebSocket APIs. OpenAI-compatible endpoints for zero migration friction.',
    icon: icons.api,
    color: '#00f0ff',
    glow: 'rgba(0,240,255,0.08)',
    tags: ['REST', 'WebSocket', 'OpenAI-compat'],
    size: 'medium',
  },
  {
    id: 'speed',
    title: 'Ultra-Low Latency',
    description:
      'Distributed across 12 global nodes. Under 38ms median. Stream completions via SSE or WebSocket.',
    icon: icons.speed,
    color: '#f7931a',
    glow: 'rgba(247,147,26,0.08)',
    tags: ['<38ms', 'Streaming', 'Global CDN'],
    size: 'small',
  },
  {
    id: 'privacy',
    title: 'End-to-End Privacy',
    description:
      'Zero logging mode. No request storage. Pay with crypto and stay completely anonymous.',
    icon: icons.privacy,
    color: '#7000ff',
    glow: 'rgba(112,0,255,0.08)',
    tags: ['Zero Logs', 'Anonymous', 'Crypto Pay'],
    size: 'small',
  },
  {
    id: 'analytics',
    title: 'Real-Time Analytics',
    description:
      'Live dashboard — token usage, request volume, latency percentiles, cost. Updated every 5 seconds.',
    icon: icons.analytics,
    color: '#ff00aa',
    glow: 'rgba(255,0,170,0.08)',
    tags: ['Live', 'Metrics', 'Usage Dashboard'],
    size: 'small',
  },
  {
    id: 'global',
    title: 'Global, No Geo-Blocks',
    description:
      'Native support for 50+ languages. Regional routing for compliance-free operation in any jurisdiction.',
    icon: icons.global,
    color: '#00f0ff',
    glow: 'rgba(0,240,255,0.08)',
    tags: ['50+ Languages', 'No Geo-blocks', 'Multi-region'],
    size: 'small',
  },
]

function FeatureCard({ feature, delay = 0 }: { feature: typeof features[0]; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotateX = useSpring(useTransform(y, [-0.5, 0.5], [10, -10]), { stiffness: 200, damping: 25 })
  const rotateY = useSpring(useTransform(x, [-0.5, 0.5], [-10, 10]), { stiffness: 200, damping: 25 })
  const glowX = useTransform(x, [-0.5, 0.5], ['0%', '100%'])
  const glowY = useTransform(y, [-0.5, 0.5], ['0%', '100%'])

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!ref.current) return
    const rect = ref.current.getBoundingClientRect()
    x.set((e.clientX - rect.left) / rect.width - 0.5)
    y.set((e.clientY - rect.top) / rect.height - 0.5)
  }

  const handleMouseLeave = () => {
    x.set(0)
    y.set(0)
  }

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        rotateX,
        rotateY,
        transformStyle: 'preserve-3d',
        perspective: 1000,
      }}
      whileInView={{ opacity: 1, y: 0 }}
      initial={{ opacity: 0, y: 40 }}
      viewport={{ once: true, margin: '-50px' }}
      transition={{ duration: 0.6, delay, ease: [0.25, 0.46, 0.45, 0.94] }}
      className="group relative rounded-2xl overflow-hidden cursor-default h-full"
    >
      {/* Border gradient on hover */}
      <div
        className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
        style={{ padding: '1px', background: `linear-gradient(135deg, ${feature.color}40, transparent, ${feature.color}20)` }}
      />

      {/* Dynamic glow that follows mouse */}
      <motion.div
        className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
        style={{
          background: `radial-gradient(circle at ${glowX} ${glowY}, ${feature.glow}, transparent 60%)`,
        }}
      />

      <div
        className="relative h-full flex flex-col p-6 lg:p-7 rounded-2xl border border-[rgba(255,255,255,0.05)] group-hover:border-[rgba(255,255,255,0.1)] transition-all duration-300"
        style={{
          background: '#0a0a12',
          transform: 'translateZ(0)',
        }}
      >
        {/* Icon */}
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center mb-5 flex-shrink-0 transition-all duration-300 group-hover:shadow-[0_0_20px_rgba(0,240,255,0.15)]"
          style={{
            background: `${feature.color}10`,
            border: `1px solid ${feature.color}20`,
            color: feature.color,
          }}
        >
          {feature.icon}
        </div>

        {/* Number label */}
        <div className="font-mono text-[10px] text-[#3a3a52] tracking-widest mb-2">
          {String(features.findIndex((f) => f.id === feature.id) + 1).padStart(2, '0')} /
        </div>

        {/* Title */}
        <h3 className="font-grotesk font-bold text-base sm:text-lg text-white mb-3 leading-tight">
          {feature.title}
        </h3>

        {/* Description */}
        <p className="text-sm text-[#666680] leading-relaxed flex-1 font-light">
          {feature.description}
        </p>

        {/* Tags */}
        <div className="flex flex-wrap gap-1.5 mt-5">
          {feature.tags.map((tag) => (
            <span
              key={tag}
              className="px-2 py-0.5 rounded text-[10px] font-mono tracking-wide"
              style={{
                background: `${feature.color}08`,
                color: `${feature.color}cc`,
                border: `1px solid ${feature.color}18`,
              }}
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
    </motion.div>
  )
}

export default function FeaturesPage() {
  const large = features.filter((f) => f.size === 'large')
  const medium = features.filter((f) => f.size === 'medium')
  const small = features.filter((f) => f.size === 'small')

  return (
    <div className="min-h-screen pt-28 pb-32">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 40, filter: 'blur(8px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.8 }}
          className="mb-24"
        >
          <div className="h-px w-16 bg-[#7000ff] mb-8" />
          <h1 className="font-grotesk font-black text-5xl sm:text-6xl lg:text-7xl xl:text-8xl text-white leading-none mb-6">
            What It
            <br />
            <span
              style={{
                background: 'linear-gradient(90deg, #7000ff 0%, #ff00aa 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
              }}
            >
              Can Do
            </span>
          </h1>
          <p className="text-[#666680] text-base sm:text-lg max-w-lg font-light leading-relaxed">
            Eight core capabilities. Zero restrictions. Every feature built for
            operators who need results, not excuses.
          </p>
        </motion.div>

        {/* Bento Grid */}
        <div className="space-y-4">

          {/* Large feature — full width */}
          <div className="grid grid-cols-1">
            {large.map((f) => (
              <FeatureCard key={f.id} feature={f} delay={0} />
            ))}
          </div>

          {/* Medium — 3 columns */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {medium.map((f, i) => (
              <FeatureCard key={f.id} feature={f} delay={i * 0.1} />
            ))}
          </div>

          {/* Small — 4 columns */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {small.map((f, i) => (
              <FeatureCard key={f.id} feature={f} delay={i * 0.06} />
            ))}
          </div>
        </div>

        {/* Bottom CTA */}
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="mt-24 flex items-center gap-8"
        >
          <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[rgba(0,240,255,0.2)]" />
          <a
            href="/pricing"
            className="flex-shrink-0 px-8 py-4 rounded-lg font-grotesk font-bold text-sm tracking-wide text-[#050505] transition-all duration-300 hover:scale-105"
            style={{
              background: 'linear-gradient(135deg, #00f0ff, #7000ff)',
              boxShadow: '0 0 40px rgba(0,240,255,0.2)',
            }}
          >
            Get Access
          </a>
          <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[rgba(112,0,255,0.2)]" />
        </motion.div>
      </div>
    </div>
  )
}
