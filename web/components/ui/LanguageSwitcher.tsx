'use client'

import { usePathname, useRouter } from 'next/navigation'

export default function LanguageSwitcher() {
  const pathname = usePathname()
  const router = useRouter()

  // pathname always starts with /en or /es since middleware redirects
  const segments = pathname.split('/')
  const currentLang = segments[1] || 'en'

  const toggleLanguage = () => {
    const nextLang = currentLang === 'en' ? 'es' : 'en'
    segments[1] = nextLang
    const nextUrl = segments.join('/') || '/'
    router.push(nextUrl)
  }

  return (
    <button
      onClick={toggleLanguage}
      className="flex items-center justify-center w-9 h-9 rounded-lg border border-[rgba(255,255,255,0.05)] bg-[rgba(255,255,255,0.02)] hover:bg-[rgba(255,255,255,0.06)] hover:border-[rgba(0,240,255,0.3)] transition-all font-mono text-xs font-bold text-[#f0f0f0]"
    >
      {currentLang.toUpperCase()}
    </button>
  )
}
