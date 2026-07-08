'use client'

import { useState, useEffect } from 'react'

import dynamic from 'next/dynamic'

const CursorGlow = dynamic(() => import('@/components/animations/CursorGlow'), { ssr: false })
const IntroAnimation = dynamic(() => import('@/components/animations/IntroAnimation'), { ssr: false })

export function Providers({ children }: { children: React.ReactNode }) {
  // Always start true to match server HTML (avoids hydration mismatch)
  const [showIntro, setShowIntro] = useState(true)

  useEffect(() => {
    // Run only on client after hydration
    if (sessionStorage.getItem('ag-intro') === '1') {
      setShowIntro(false)
      const blocker = document.getElementById('page-intro-blocker')
      if (blocker) blocker.style.display = 'none'
    }
  }, [])

  const handleIntroComplete = () => {
    sessionStorage.setItem('ag-intro', '1')
    setShowIntro(false)
  }

  return (
    <>
      <CursorGlow />
      {showIntro && <IntroAnimation onComplete={handleIntroComplete} />}
      {children}
    </>
  )
}
