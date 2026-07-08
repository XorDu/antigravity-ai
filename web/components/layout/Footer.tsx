'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

const footerLinks = {
  product: [
    { label: 'Features', href: '/features' },
    { label: 'Pricing', href: '/pricing' },
    { label: 'API Docs', href: '/api-docs' },
    { label: 'Changelog', href: '#' },
  ],
  legal: [
    { label: 'Terms of Service', href: '#' },
    { label: 'Privacy Policy', href: '#' },
    { label: 'Refund Policy', href: '#' },
  ],
  support: [
    { label: 'Telegram', href: '#' },
    { label: 'Discord', href: '#' },
    { label: 'Status Page', href: '#' },
  ],
}

const statusItems = [
  { label: 'Core API', status: 'operational' },
  { label: 'Neural Nodes', status: 'operational' },
  { label: 'Webhooks', status: 'degraded' },
  { label: 'Stream API', status: 'operational' },
]

function useTime() {
  const [time, setTime] = useState('')
  useEffect(() => {
    const update = () => setTime(new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC')
    update()
    const id = setInterval(update, 1000)
    return () => clearInterval(id)
  }, [])
  return time
}

export default function Footer() {
  const time = useTime()

  return (
    <footer className="relative mt-24 border-t border-[rgba(0,240,255,0.08)] bg-[#050505]">
      {/* Top glow line */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1/2 h-px bg-gradient-to-r from-transparent via-[#00f0ff] to-transparent opacity-60" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-8">
        {/* Terminal status bar */}
        <div className="mb-12 p-4 rounded-xl bg-[#0d0d0d] border border-[rgba(0,240,255,0.08)] font-mono text-xs overflow-x-auto">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-2.5 h-2.5 rounded-full bg-red-500 opacity-80" />
            <div className="w-2.5 h-2.5 rounded-full bg-yellow-500 opacity-80" />
            <div className="w-2.5 h-2.5 rounded-full bg-green-500 opacity-80" />
            <span className="ml-2 text-[#666680]">antigravity@core:~$ system_status --live</span>
          </div>
          <div className="space-y-1">
            <p className="text-[#666680]">
              <span className="text-[#00f0ff]">[{time}]</span>{' '}
              <span className="text-[#7000ff]">ANTIGRAVITY_CORE</span> v2.4.0 — Online
            </p>
            <div className="flex flex-wrap gap-x-6 gap-y-1 mt-2">
              {statusItems.map((item) => (
                <span key={item.label} className="flex items-center gap-1.5">
                  <span
                    className={`inline-block w-1.5 h-1.5 rounded-full ${
                      item.status === 'operational'
                        ? 'bg-green-400 shadow-[0_0_6px_rgba(74,222,128,0.8)]'
                        : 'bg-yellow-400 shadow-[0_0_6px_rgba(250,204,21,0.8)] animate-pulse'
                    }`}
                  />
                  <span className="text-[#a0a0b8]">{item.label}</span>
                  <span className={item.status === 'operational' ? 'text-green-400' : 'text-yellow-400'}>
                    {item.status}
                  </span>
                </span>
              ))}
            </div>
            <p className="text-[#3a3a52] mt-1">
              {'>'} Uptime: 99.97% | Nodes: 12 | Latency: 38ms avg
              <span className="inline-block w-2 h-3.5 bg-[#00f0ff] ml-1 animate-[blink_1s_step-end_infinite]" />
            </p>
          </div>
        </div>

        {/* Links grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-12">
          {/* Brand */}
          <div className="col-span-2 md:col-span-1">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#00f0ff] to-[#7000ff] flex items-center justify-center">
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M8 1L14 5V11L8 15L2 11V5L8 1Z" stroke="white" strokeWidth="1.5" fill="none"/>
                  <circle cx="8" cy="8" r="2" fill="white"/>
                </svg>
              </div>
              <span className="font-grotesk font-bold text-gradient-cyan">Antigravity</span>
            </div>
            <p className="text-xs text-[#666680] leading-relaxed max-w-xs">
              The world's most powerful uncensored AI agent. Zero limits. Maximum velocity.
            </p>
            <div className="flex gap-3 mt-4">
              {['T', 'D', 'G'].map((icon, i) => (
                <a
                  key={i}
                  href="#"
                  className="w-8 h-8 rounded-lg border border-[rgba(0,240,255,0.1)] flex items-center justify-center text-[#666680] hover:text-[#00f0ff] hover:border-[rgba(0,240,255,0.3)] transition-all text-xs font-bold"
                >
                  {icon}
                </a>
              ))}
            </div>
          </div>

          {/* Product */}
          <div>
            <h4 className="text-xs font-semibold text-[#666680] uppercase tracking-wider mb-4">Product</h4>
            <ul className="space-y-2">
              {footerLinks.product.map((link) => (
                <li key={link.label}>
                  <Link href={link.href} className="text-sm text-[#a0a0b8] hover:text-[#00f0ff] transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h4 className="text-xs font-semibold text-[#666680] uppercase tracking-wider mb-4">Legal</h4>
            <ul className="space-y-2">
              {footerLinks.legal.map((link) => (
                <li key={link.label}>
                  <Link href={link.href} className="text-sm text-[#a0a0b8] hover:text-[#00f0ff] transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Support */}
          <div>
            <h4 className="text-xs font-semibold text-[#666680] uppercase tracking-wider mb-4">Support</h4>
            <ul className="space-y-2">
              {footerLinks.support.map((link) => (
                <li key={link.label}>
                  <Link href={link.href} className="text-sm text-[#a0a0b8] hover:text-[#00f0ff] transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="pt-6 border-t border-[rgba(255,255,255,0.04)] flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-[#3a3a52] font-mono">
            © 2025 Antigravity Labs. No restrictions. No apologies.
          </p>
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 shadow-[0_0_6px_rgba(74,222,128,0.8)]" />
            <span className="text-[#666680]">All systems nominal</span>
          </div>
        </div>
      </div>
    </footer>
  )
}
