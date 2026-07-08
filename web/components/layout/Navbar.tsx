'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import LanguageSwitcher from '@/components/ui/LanguageSwitcher'

interface NavbarProps {
  dict: {
    features: string
    pricing: string
    developers: string
    getAccess: string
  }
  lang: string
}

export default function Navbar({ dict, lang }: NavbarProps) {
  const pathname = usePathname()
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const navLinks = [
    { href: `/${lang}`, exact: `/${lang}`, label: 'Home' },
    { href: `/${lang}/features`, exact: `/${lang}/features`, label: dict.features },
    { href: `/${lang}/pricing`, exact: `/${lang}/pricing`, label: dict.pricing },
    { href: `/${lang}/api-docs`, exact: `/${lang}/api-docs`, label: dict.developers },
  ]

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20)
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
        scrolled
          ? 'bg-[rgba(5,5,5,0.85)] backdrop-blur-xl border-b border-[rgba(0,240,255,0.08)]'
          : 'bg-transparent'
      }`}
    >
      <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 lg:h-20">
          {/* Logo */}
          <Link href={`/${lang}`} className="flex items-center gap-3 group">
            <div className="relative">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#00f0ff] to-[#7000ff] flex items-center justify-center">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M8 1L14 5V11L8 15L2 11V5L8 1Z" stroke="white" strokeWidth="1.5" fill="none"/>
                  <circle cx="8" cy="8" r="2" fill="white"/>
                </svg>
              </div>
              <div className="absolute inset-0 rounded-lg bg-[#00f0ff] opacity-0 group-hover:opacity-30 blur-md transition-opacity duration-300" />
            </div>
            <span className="font-grotesk font-bold text-lg tracking-tight">
              <span className="text-gradient-cyan">Antigravity</span>
            </span>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => {
              // Exact match for home, startsWith for others
              const isActive = link.exact === `/${lang}` 
                ? pathname === link.exact 
                : pathname.startsWith(link.exact)

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`relative px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 group ${
                    isActive
                      ? 'text-[#00f0ff]'
                      : 'text-[#666680] hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="navbar-indicator"
                      className="absolute inset-0 bg-[rgba(0,240,255,0.05)] rounded-lg"
                      initial={false}
                      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    >
                      <div className="absolute bottom-0 left-4 right-4 h-px bg-gradient-to-r from-transparent via-[#00f0ff] to-transparent opacity-50" />
                    </motion.div>
                  )}
                  <span className="relative z-10">{link.label}</span>
                </Link>
              )
            })}
          </div>

          {/* Right Actions */}
          <div className="hidden md:flex items-center gap-4">
            <LanguageSwitcher />
            <Link
              href={`/${lang}/pricing`}
              className="relative group px-5 py-2.5 rounded-lg font-mono text-sm font-bold tracking-wider overflow-hidden"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-[#00f0ff] to-[#7000ff] opacity-10 group-hover:opacity-20 transition-opacity" />
              <div className="absolute inset-0 border border-[rgba(0,240,255,0.2)] rounded-lg group-hover:border-[rgba(0,240,255,0.5)] transition-colors" />
              <div className="absolute bottom-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-[#00f0ff] to-transparent scale-x-0 group-hover:scale-x-100 transition-transform duration-500" />
              <span className="relative z-10 text-transparent bg-clip-text bg-gradient-to-r from-white to-white group-hover:from-[#00f0ff] group-hover:to-white transition-all">
                {dict.getAccess}
              </span>
            </Link>
          </div>

          {/* Mobile menu button */}
          <div className="md:hidden flex items-center gap-4">
            <LanguageSwitcher />
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="p-2 text-[#666680] hover:text-white transition-colors"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                {mobileOpen ? (
                  <path d="M18 6L6 18M6 6l12 12" />
                ) : (
                  <path d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Nav */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="md:hidden overflow-hidden bg-[rgba(5,5,5,0.95)] backdrop-blur-xl border-b border-[rgba(0,240,255,0.08)]"
          >
            <div className="px-4 py-4 space-y-1">
              {navLinks.map((link) => {
                const isActive = link.exact === `/${lang}` 
                  ? pathname === link.exact 
                  : pathname.startsWith(link.exact)
                  
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={`block px-4 py-3 rounded-lg text-base font-medium transition-colors ${
                      isActive
                        ? 'text-[#00f0ff] bg-[rgba(0,240,255,0.05)]'
                        : 'text-[#666680] hover:text-white hover:bg-[rgba(255,255,255,0.02)]'
                    }`}
                  >
                    {link.label}
                  </Link>
                )
              })}
              <div className="pt-4 mt-4 border-t border-[rgba(255,255,255,0.05)]">
                <Link
                  href={`/${lang}/pricing`}
                  onClick={() => setMobileOpen(false)}
                  className="block w-full text-center px-4 py-3 rounded-lg bg-[rgba(0,240,255,0.1)] border border-[rgba(0,240,255,0.2)] text-[#00f0ff] font-mono font-bold"
                >
                  {dict.getAccess}
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
