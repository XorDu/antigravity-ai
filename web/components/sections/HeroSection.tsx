'use client'

import dynamic from 'next/dynamic'
import { motion } from 'framer-motion'
import Link from 'next/link'

const NeuralCore = dynamic(() => import('@/components/three/NeuralCore'), {
  ssr: false,
  loading: () => null,
})

const containerVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.1 } },
}

const itemVariants = {
  hidden: { opacity: 0, y: 50 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.8, ease: 'easeOut' as const },
  },
}

export default function HeroSection({ dict, lang }: { dict: any, lang: string }) {
  return (
    <section className="relative w-full min-h-screen flex items-center overflow-hidden">
      {/* 3D Canvas — full bleed */}
      <div className="absolute inset-0 z-0">
        <NeuralCore />
      </div>

      {/* Subtle dot pattern */}
      <div className="absolute inset-0 z-0 bg-dots opacity-20" />

      {/* Atmospheric radial gradient */}
      <div className="absolute inset-0 z-0 bg-[radial-gradient(ellipse_70%_50%_at_60%_40%,rgba(0,240,255,0.05)_0%,transparent_70%)]" />
      <div className="absolute inset-0 z-0 bg-[radial-gradient(ellipse_50%_50%_at_30%_60%,rgba(112,0,255,0.05)_0%,transparent_70%)]" />

      {/* Bottom fade */}
      <div className="absolute bottom-0 left-0 right-0 h-64 z-0 bg-gradient-to-t from-[#050505] to-transparent" />
      {/* Top fade */}
      <div className="absolute top-0 left-0 right-0 h-32 z-0 bg-gradient-to-b from-[#050505] to-transparent" />

      {/* Content — left-aligned for asymmetry */}
      <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-32 pb-24">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="max-w-3xl"
        >
          {/* Status pill */}
          <motion.div variants={itemVariants} className="mb-10">
            <span className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full border border-[rgba(0,240,255,0.2)] bg-[rgba(0,240,255,0.04)] font-mono text-[11px] tracking-widest text-[#00f0ff] uppercase">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00f0ff] opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#00f0ff]" />
              </span>
              Neural Core Online — v2.4
            </span>
          </motion.div>

          {/* Main headline */}
          <motion.div variants={itemVariants}>
            <h1 className="font-grotesk font-black leading-[0.88] tracking-tight mb-8">
              <span className="block text-[clamp(3.5rem,10vw,8rem)] text-white">
                ANTI
              </span>
              <span
                className="block text-[clamp(3.5rem,10vw,8rem)]"
                style={{
                  background: 'linear-gradient(90deg, #00f0ff 0%, #7000ff 60%, #ff00aa 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  backgroundClip: 'text',
                }}
              >
                GRAVITY
              </span>
              <span className="block text-[clamp(1.2rem,3vw,2.5rem)] text-[#a0a0b8] font-medium tracking-[0.08em] mt-3">
                {dict.subtitle}
              </span>
            </h1>
          </motion.div>

          {/* Descriptor */}
          <motion.p
            variants={itemVariants}
            className="text-[#666680] text-base sm:text-lg max-w-xl mb-10 leading-relaxed font-light"
          >
            {dict.heroDesc}
          </motion.p>

          {/* Horizontal rule with glow */}
          <motion.div variants={itemVariants} className="mb-10">
            <div className="h-px w-48 bg-gradient-to-r from-[#00f0ff] to-transparent" />
          </motion.div>

          {/* Feature list — no emojis, geometric markers */}
          <motion.ul variants={itemVariants} className="space-y-2.5 mb-12">
            {[
              'Zero censorship mode — no topic restrictions',
              'Direct API access — OpenAI-compatible endpoints',
              'Scraping toolkit with CAPTCHA bypass included',
              'Bot & network automation SDK built-in',
            ].map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm text-[#a0a0b8]">
                <span className="flex-shrink-0 mt-1.5 w-4 h-px bg-[#00f0ff]" />
                {item}
              </li>
            ))}
          </motion.ul>

          {/* CTAs */}
          <motion.div variants={itemVariants} className="flex flex-wrap gap-4">
            <Link
              href={`/${lang}/pricing`}
              className="group relative px-8 py-4 rounded-lg font-grotesk font-bold text-sm tracking-wide overflow-hidden transition-all duration-300 hover:scale-[1.02]"
              style={{
                background: 'linear-gradient(135deg, #00f0ff, #7000ff)',
                color: '#050505',
                boxShadow: '0 0 40px rgba(0,240,255,0.25)',
              }}
            >
              <span className="relative z-10">{dict.ctaStart}</span>
              <div
                className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                style={{ background: 'linear-gradient(135deg, #00b8ff, #5500cc)' }}
              />
            </Link>
            <Link
              href={`/${lang}/api-docs`}
              className="px-8 py-4 rounded-lg font-grotesk font-semibold text-sm tracking-wide border border-[rgba(255,255,255,0.08)] text-[#a0a0b8] hover:text-white hover:border-[rgba(255,255,255,0.2)] transition-all duration-300"
            >
              {dict.ctaDocs}
            </Link>
          </motion.div>
        </motion.div>

        {/* Bottom stat strip */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2, duration: 0.8 }}
          className="absolute bottom-12 right-4 sm:right-8 lg:right-16 hidden lg:flex flex-col items-end gap-6"
        >
          {[
            { value: '99.97%', label: 'Uptime SLA' },
            { value: '<38ms', label: 'Latency' },
            { value: '∞', label: 'Token limit' },
          ].map((stat) => (
            <div key={stat.label} className="text-right">
              <div
                className="font-grotesk font-black text-2xl"
                style={{
                  background: 'linear-gradient(135deg, #00f0ff, #7000ff)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  backgroundClip: 'text',
                }}
              >
                {stat.value}
              </div>
              <div className="font-mono text-[10px] text-[#3a3a52] tracking-widest uppercase mt-0.5">
                {stat.label}
              </div>
            </div>
          ))}

          {/* Vertical line decoration */}
          <div className="w-px h-24 bg-gradient-to-b from-transparent via-[rgba(0,240,255,0.3)] to-transparent" />
        </motion.div>
      </div>

      {/* Scroll line */}
      <motion.div
        initial={{ opacity: 0, scaleY: 0 }}
        animate={{ opacity: 1, scaleY: 1 }}
        transition={{ delay: 1.8, duration: 0.8, ease: 'easeOut' }}
        className="absolute bottom-10 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-2"
      >
        <div className="w-px h-14 bg-gradient-to-b from-[rgba(0,240,255,0.6)] to-transparent" />
        <span className="font-mono text-[9px] text-[#3a3a52] tracking-[0.3em] uppercase">scroll</span>
      </motion.div>
    </section>
  )
}
