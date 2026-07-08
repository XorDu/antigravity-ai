'use client'

import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

export default function GlowSphere({ isMobile }: { isMobile: boolean }) {
  const coreRef = useRef<THREE.Mesh>(null!)
  const innerRef = useRef<THREE.Mesh>(null!)
  const ring1Ref = useRef<THREE.Mesh>(null!)
  const ring2Ref = useRef<THREE.Mesh>(null!)
  const knot1Ref = useRef<THREE.Mesh>(null!)

  useFrame((state) => {
    const t = state.clock.elapsedTime

    if (coreRef.current) {
      coreRef.current.scale.setScalar(1 + Math.sin(t * 1.4) * 0.04)
    }
    if (innerRef.current) {
      innerRef.current.rotation.y = t * 0.5
      innerRef.current.rotation.z = t * 0.3
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.x = t * 0.45
      ring1Ref.current.rotation.y = t * 0.28
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.x = -t * 0.3
      ring2Ref.current.rotation.z = t * 0.35
    }
    if (knot1Ref.current) {
      knot1Ref.current.rotation.x = t * 0.12
      knot1Ref.current.rotation.y = t * 0.18
    }
  })

  return (
    <group>
      {/* Torus knot — only on desktop */}
      {!isMobile && (
        <mesh ref={knot1Ref}>
          <torusKnotGeometry args={[1.4, 0.022, 180, 10, 2, 3]} />
          <meshBasicMaterial
            color="#00f0ff"
            transparent
            opacity={0.22}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      {/* Orbit rings */}
      <mesh ref={ring1Ref}>
        <torusGeometry args={[0.9, 0.008, 6, 80]} />
        <meshBasicMaterial
          color="#00f0ff"
          transparent
          opacity={0.5}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {!isMobile && (
        <mesh ref={ring2Ref}>
          <torusGeometry args={[1.1, 0.005, 6, 80]} />
          <meshBasicMaterial
            color="#7000ff"
            transparent
            opacity={0.35}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      {/* Inner wireframe */}
      <mesh ref={innerRef}>
        <icosahedronGeometry args={[0.32, 1]} />
        <meshBasicMaterial
          color="#00f0ff"
          wireframe
          transparent
          opacity={0.3}
        />
      </mesh>

      {/* Core */}
      <mesh ref={coreRef}>
        <sphereGeometry args={[0.28, 24, 24]} />
        <meshStandardMaterial
          color="#00f0ff"
          emissive="#00f0ff"
          emissiveIntensity={0.7}
          roughness={0.05}
          metalness={0.9}
          transparent
          opacity={0.9}
        />
      </mesh>

      {/* Glow inner */}
      <mesh>
        <sphereGeometry args={[0.2, 12, 12]} />
        <meshBasicMaterial
          color="#7000ff"
          transparent
          opacity={0.45}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      <pointLight color="#00f0ff" intensity={2.5} distance={4} decay={2} />
      <pointLight color="#7000ff" intensity={1.5} distance={3} decay={2} position={[0.5, 0.5, 0.5]} />
    </group>
  )
}
