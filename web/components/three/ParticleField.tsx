'use client'

import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

interface Props {
  mouseX: React.MutableRefObject<number>
  mouseY: React.MutableRefObject<number>
  isMobile: boolean
}

// Custom Shader for particles - runs entirely on GPU
const vertexShader = `
  uniform float uTime;
  uniform vec2 uMouse;
  attribute vec3 color;
  varying vec3 vColor;
  
  void main() {
    vColor = color;
    vec3 pos = position;
    
    pos.x += sin(uTime * 0.3 + position.x * 0.4) * 0.06 + uMouse.x * 0.18;
    pos.y += cos(uTime * 0.25 + position.y * 0.5) * 0.06 + uMouse.y * 0.1;
    pos.z += sin(uTime * 0.2 + position.x * 0.3) * 0.05;
    
    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = (28.0 / -mvPosition.z);
  }
`

const fragmentShader = `
  varying vec3 vColor;
  void main() {
    float d = distance(gl_PointCoord, vec2(0.5));
    if (d > 0.5) discard;
    float alpha = smoothstep(0.5, 0.1, d) * 0.65;
    gl_FragColor = vec4(vColor, alpha);
  }
`

export default function ParticleField({ mouseX, mouseY, isMobile }: Props) {
  const meshRef     = useRef<THREE.Points>(null!)
  const materialRef = useRef<THREE.ShaderMaterial>(null!)
  const frameRef    = useRef(0)

  // Reduced particle count for better performance
  const count = isMobile ? 600 : 1400

  const { positions, colors } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const colors    = new Float32Array(count * 3)

    for (let i = 0; i < count; i++) {
      const i3 = i * 3
      const r  = Math.pow(Math.random(), 0.5) * 6 + 0.5
      const theta = Math.random() * Math.PI * 2
      const phi   = Math.acos(2 * Math.random() - 1)

      positions[i3]     = r * Math.sin(phi) * Math.cos(theta)
      positions[i3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.5
      positions[i3 + 2] = r * Math.cos(phi)

      const t = (positions[i3 + 1] + 4) / 8
      colors[i3]     = t * 0.44
      colors[i3 + 1] = (1 - t) * 0.94
      colors[i3 + 2] = 1.0
    }
    return { positions, colors }
  }, [count])

  const uniforms = useMemo(() => ({
    uTime:  { value: 0 },
    uMouse: { value: new THREE.Vector2(0, 0) }
  }), [])

  useFrame((state) => {
    if (!meshRef.current || !materialRef.current) return

    // Throttle to ~30fps equivalent by updating every other frame
    frameRef.current++
    if (frameRef.current % 2 !== 0) return

    const t = state.clock.elapsedTime
    materialRef.current.uniforms.uTime.value = t
    materialRef.current.uniforms.uMouse.value.set(mouseX.current, mouseY.current)

    meshRef.current.rotation.y = t * 0.02
    meshRef.current.rotation.x = t * 0.007
  })

  return (
    <points ref={meshRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color"    args={[colors,    3]} />
      </bufferGeometry>
      <shaderMaterial
        ref={materialRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  )
}
