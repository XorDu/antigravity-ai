'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { gsap } from 'gsap'

export default function IntroAnimation({ onComplete }: { onComplete: () => void }) {
  const topRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const counterRef = useRef<HTMLSpanElement>(null)
  const lineRef = useRef<HTMLDivElement>(null)
  const [blockerNode, setBlockerNode] = useState<HTMLElement | null>(null)

  useEffect(() => {
    const blocker = document.getElementById('page-intro-blocker')
    if (!blocker) {
      onComplete()
      return
    }
    setBlockerNode(blocker)
  }, [onComplete])

  useEffect(() => {
    if (!blockerNode) return

    const blocker = blockerNode
    const ctx = gsap.context(() => {
      const top = topRef.current
      const bottom = bottomRef.current
      const line = lineRef.current
      const content = contentRef.current
      const counter = counterRef.current
      
      const tl = gsap.timeline({
        onComplete: () => {
          gsap.to(blocker, {
            autoAlpha: 0,
            duration: 0.15,
            onComplete: () => {
              blocker.style.display = 'none'
              onComplete()
            },
          })
        },
      })

      const obj = { v: 0 }
      tl.to(obj, {
        v: 100,
        duration: 1.5,
        ease: 'power2.inOut',
        onUpdate() {
          if (counter) {
            counter.textContent = String(Math.round(obj.v)).padStart(3, '0')
          }
        },
      }, 0)

      if (line) {
        tl.fromTo(line, { scaleX: 0 }, { scaleX: 1, duration: 1.3, ease: 'power3.inOut' }, 0)
      }
      
      if (content) {
        tl.fromTo(content, { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0.2)
        tl.to(content, { opacity: 0, duration: 0.2 }, 1.55)
      }

      if (top && bottom) {
        tl.to(top, { yPercent: -100, duration: 0.9, ease: 'power4.inOut' }, 1.65)
        tl.to(bottom, { yPercent: 100, duration: 0.9, ease: 'power4.inOut' }, 1.65)
      }
    })

    return () => ctx.revert()
  }, [blockerNode, onComplete])

  if (!blockerNode) return null

  return createPortal(
    <>
      {/* Top panel — server-side black blocker is replaced by these */}
      <div
        ref={topRef}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '50%',
          background: '#050505',
          overflow: 'hidden',
        }}
      >
        {/* Grid lines decoration */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            opacity: 0.1,
            backgroundImage:
              'linear-gradient(rgba(0,240,255,0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(0,240,255,0.4) 1px, transparent 1px)',
            backgroundSize: '80px 80px',
            transform: 'perspective(500px) rotateX(40deg)',
            transformOrigin: 'bottom center',
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: 1,
            background: 'linear-gradient(90deg, transparent, #00f0ff, transparent)',
          }}
        />
      </div>

      {/* Bottom panel */}
      <div
        ref={bottomRef}
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: '50%',
          background: '#050505',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            opacity: 0.1,
            backgroundImage:
              'linear-gradient(rgba(0,240,255,0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(0,240,255,0.4) 1px, transparent 1px)',
            backgroundSize: '80px 80px',
            transform: 'perspective(500px) rotateX(-40deg)',
            transformOrigin: 'top center',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 1,
            background: 'linear-gradient(90deg, transparent, #00f0ff, transparent)',
          }}
        />
      </div>

      {/* Center content overlay */}
      <div
        ref={contentRef}
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10,
          pointerEvents: 'none',
          opacity: 0,
          gap: 16,
        }}
      >
        {/* Logo mark */}
        <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
          <polygon
            points="24,4 44,16 44,32 24,44 4,32 4,16"
            stroke="#00f0ff"
            strokeWidth="1.5"
            fill="none"
            opacity="0.4"
          />
          <polygon
            points="24,10 38,18 38,30 24,38 10,30 10,18"
            stroke="#00f0ff"
            strokeWidth="1"
            fill="none"
            opacity="0.6"
          />
          <circle cx="24" cy="24" r="5" fill="#00f0ff" opacity="0.9" />
        </svg>

        <div
          style={{
            fontFamily: 'var(--font-grotesk), sans-serif',
            fontWeight: 900,
            fontSize: 'clamp(1.8rem, 5vw, 3rem)',
            background: 'linear-gradient(135deg, #00f0ff 0%, #7000ff 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
            letterSpacing: '-0.02em',
          }}
        >
          ANTIGRAVITY
        </div>

        <div
          style={{
            fontFamily: 'var(--font-mono), monospace',
            fontSize: 10,
            color: '#666680',
            letterSpacing: '0.3em',
            textTransform: 'uppercase',
          }}
        >
          Uncensored Agent
        </div>

        {/* Progress line */}
        <div style={{ width: 200, height: 1, overflow: 'hidden', marginTop: 16, position: 'relative' }}>
          <div
            ref={lineRef}
            style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(90deg, #7000ff, #00f0ff, #7000ff)',
              transformOrigin: 'left',
              transform: 'scaleX(0)',
            }}
          />
        </div>

        {/* Counter */}
        <div
          style={{
            fontFamily: 'var(--font-mono), monospace',
            fontSize: 10,
            color: '#3a3a52',
            letterSpacing: '0.2em',
            marginTop: 4,
          }}
        >
          INIT <span ref={counterRef} style={{ color: '#00f0ff' }}>000</span>%
        </div>
      </div>
    </>,
    blockerNode
  )
}
