'use client'

import { useEffect, useRef } from 'react'
import { motion, useInView, useMotionValue, useSpring } from 'framer-motion'

function AnimatedCounter({ target, suffix = '', prefix = '' }: { target: number; suffix?: string; prefix?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, margin: '-50px' })
  const count = useMotionValue(0)
  const spring = useSpring(count, { stiffness: 50, damping: 20 })

  useEffect(() => {
    if (inView) {
      count.set(target)
    }
  }, [inView, count, target])

  useEffect(() => {
    const unsubscribe = spring.on('change', (v) => {
      if (ref.current) {
        ref.current.textContent = prefix + Math.round(v).toLocaleString() + suffix
      }
    })
    return unsubscribe
  }, [spring, prefix, suffix])

  return <span ref={ref}>{prefix}0{suffix}</span>
}

const stats = [
  { prefix: '', value: 4800000, suffix: '+', label: 'Requests Served', sublabel: 'This month' },
  { prefix: '$', value: 0, suffix: '', label: 'Data Restrictions', sublabel: 'Always zero' },
  { prefix: '', value: 99, suffix: '.97%', label: 'Uptime', sublabel: '30-day rolling' },
  { prefix: '', value: 38, suffix: 'ms', label: 'Avg Response', sublabel: 'Global median' },
]

const features = [
  {
    icon: '⚡',
    title: 'Instant Deployment',
    desc: 'Your API key is ready in 30 seconds. No approval process, no gatekeeping.',
    color: '#00f0ff',
  },
  {
    icon: '🔮',
    title: 'Neural Core Engine',
    desc: 'Powered by a distributed neural mesh that adapts to any task without content filters.',
    color: '#7000ff',
  },
  {
    icon: '🌐',
    title: 'Global Edge Nodes',
    desc: '12 regional nodes across 4 continents. Your requests always hit the nearest node.',
    color: '#ff00aa',
  },
]

export default function StatsSection() {
  return (
    <section className="relative py-24 sm:py-32">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Stats grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 mb-24">
          {stats.map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1, duration: 0.6 }}
              className="group relative p-6 rounded-2xl bg-[#0d0d0d] border border-[rgba(255,255,255,0.05)] hover:border-[rgba(0,240,255,0.2)] transition-all duration-300 overflow-hidden"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-[rgba(0,240,255,0.03)] to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <div className="relative z-10">
                <div className="text-3xl sm:text-4xl font-grotesk font-black text-gradient-cyan mb-1">
                  <AnimatedCounter target={stat.value} prefix={stat.prefix} suffix={stat.suffix} />
                </div>
                <div className="text-sm font-semibold text-[#f0f0f0] mb-0.5">{stat.label}</div>
                <div className="text-xs text-[#666680]">{stat.sublabel}</div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Feature highlights */}
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          className="text-center mb-16"
        >
          <h2 className="font-grotesk font-black text-3xl sm:text-5xl text-white mb-4">
            Built Different.{' '}
            <span className="text-gradient-cyan">Runs Different.</span>
          </h2>
          <p className="text-[#666680] text-base sm:text-lg max-w-2xl mx-auto">
            Not another GPT wrapper. Antigravity is a purpose-built uncensored agent designed for operators who need real results.
          </p>
        </motion.div>

        <div className="grid sm:grid-cols-3 gap-6">
          {features.map((feature, i) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.15, duration: 0.6 }}
              className="group p-6 rounded-2xl bg-[#0d0d0d] border border-[rgba(255,255,255,0.05)] hover:border-[rgba(0,240,255,0.15)] transition-all duration-300 cursor-default"
            >
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl mb-4"
                style={{ background: `${feature.color}15`, border: `1px solid ${feature.color}30` }}
              >
                {feature.icon}
              </div>
              <h3 className="font-grotesk font-bold text-lg text-white mb-2">{feature.title}</h3>
              <p className="text-sm text-[#666680] leading-relaxed">{feature.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
