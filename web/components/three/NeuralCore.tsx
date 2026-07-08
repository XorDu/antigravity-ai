'use client'

import { Suspense, useRef, useCallback, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { AdaptiveDpr, AdaptiveEvents } from '@react-three/drei'

import ParticleField from './ParticleField'
import GlowSphere from './GlowSphere'
import FloatingGeometry from './FloatingGeometry'

function Scene({
  mouseX,
  mouseY,
  isMobile,
}: {
  mouseX: React.MutableRefObject<number>
  mouseY: React.MutableRefObject<number>
  isMobile: boolean
}) {
  return (
    <>
      <ambientLight intensity={0.05} />
      {!isMobile && <FloatingGeometry />}
      <ParticleField mouseX={mouseX} mouseY={mouseY} isMobile={isMobile} />
      <GlowSphere isMobile={isMobile} />

      <AdaptiveDpr pixelated />
      <AdaptiveEvents />
    </>
  )
}

export default function NeuralCore() {
  const mouseX  = useRef(0)
  const mouseY  = useRef(0)
  const targetX = useRef(0)
  const targetY = useRef(0)
  const animRef = useRef<number>(0)
  const [isMounted, setIsMounted] = useState(false)
  const [isMobile,  setIsMobile]  = useState(false)
  const [isVisible, setIsVisible] = useState(true) // pause when tab hidden

  useEffect(() => {
    const mobile = window.innerWidth < 768
    setIsMobile(mobile)
    setIsMounted(true)

    // Pause canvas when tab is hidden to save CPU/GPU
    const onVisibility = () => setIsVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const handleMouseMove = useCallback((e: MouseEvent) => {
    targetX.current = (e.clientX / window.innerWidth - 0.5) * 2
    targetY.current = -(e.clientY / window.innerHeight - 0.5) * 2
  }, [])

  useEffect(() => {
    // Mouse lerp at 30fps to reduce CPU load
    let lastTime = 0
    const lerp = (time: number) => {
      if (time - lastTime > 33) { // ~30fps
        mouseX.current += (targetX.current - mouseX.current) * 0.05
        mouseY.current += (targetY.current - mouseY.current) * 0.05
        lastTime = time
      }
      animRef.current = requestAnimationFrame(lerp)
    }
    animRef.current = requestAnimationFrame(lerp)
    window.addEventListener('mousemove', handleMouseMove, { passive: true })
    return () => {
      cancelAnimationFrame(animRef.current)
      window.removeEventListener('mousemove', handleMouseMove)
    }
  }, [handleMouseMove])

  if (!isMounted) return null

  return (
    <Canvas
      camera={{ position: [0, 0, 6], fov: 55 }}
      // Lower DPR cap for better performance
      dpr={isMobile ? [0.5, 0.75] : [0.75, 1.2]}
      gl={{
        antialias: false,
        alpha: true,
        powerPreference: 'high-performance',
        stencil: false,
        depth: false,
      }}
      style={{ background: 'transparent' }}
      performance={{ min: 0.3 }}
      // Pause rendering when tab hidden
      frameloop={isVisible ? 'always' : 'never'}
    >
      <Suspense fallback={null}>
        <Scene mouseX={mouseX} mouseY={mouseY} isMobile={isMobile} />
      </Suspense>
    </Canvas>
  )
}
