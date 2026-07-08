'use client'

import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

// Floating geometric shapes scattered in space
export default function FloatingGeometry() {
  const { size } = useThree()
  const isMobile = size.width < 768

  const geo1 = useRef<THREE.Mesh>(null!)
  const geo2 = useRef<THREE.Mesh>(null!)
  const geo3 = useRef<THREE.Mesh>(null!)
  const geo4 = useRef<THREE.Mesh>(null!)
  const geo5 = useRef<THREE.Mesh>(null!)
  const wireframe1 = useRef<THREE.LineSegments>(null!)
  const wireframe2 = useRef<THREE.LineSegments>(null!)

  useFrame((state) => {
    const t = state.clock.elapsedTime

    if (geo1.current) {
      geo1.current.rotation.x = t * 0.3
      geo1.current.rotation.y = t * 0.5
      geo1.current.position.y = Math.sin(t * 0.4) * 0.3 + 1.2
    }
    if (geo2.current) {
      geo2.current.rotation.x = -t * 0.4
      geo2.current.rotation.z = t * 0.3
      geo2.current.position.y = Math.cos(t * 0.35) * 0.25 - 1.0
    }
    if (geo3.current) {
      geo3.current.rotation.y = t * 0.6
      geo3.current.rotation.x = t * 0.2
      geo3.current.position.x = Math.sin(t * 0.3) * 0.15 - 2.5
      geo3.current.position.y = Math.cos(t * 0.45) * 0.2 + 0.5
    }
    if (geo4.current) {
      geo4.current.rotation.y = -t * 0.45
      geo4.current.rotation.z = t * 0.2
      geo4.current.position.x = Math.sin(t * 0.25) * 0.15 + 2.5
      geo4.current.position.y = Math.cos(t * 0.38) * 0.2 - 0.3
    }
    if (geo5.current) {
      geo5.current.rotation.x = t * 0.2
      geo5.current.rotation.y = t * 0.35
      geo5.current.position.x = Math.sin(t * 0.2) * 0.2
      geo5.current.position.y = Math.sin(t * 0.3) * 0.15 - 2.0
    }
    if (wireframe1.current) {
      wireframe1.current.rotation.y = t * 0.15
      wireframe1.current.rotation.x = t * 0.08
    }
    if (wireframe2.current) {
      wireframe2.current.rotation.y = -t * 0.12
      wireframe2.current.rotation.z = t * 0.06
    }
  })

  if (isMobile) return null

  return (
    <group>
      {/* Wireframe icosahedron large — outer ring */}
      <lineSegments ref={wireframe1}>
        <edgesGeometry args={[new THREE.IcosahedronGeometry(3.5, 1)]} />
        <lineBasicMaterial color="#00f0ff" transparent opacity={0.04} />
      </lineSegments>

      <lineSegments ref={wireframe2}>
        <edgesGeometry args={[new THREE.OctahedronGeometry(4.5, 0)]} />
        <lineBasicMaterial color="#7000ff" transparent opacity={0.03} />
      </lineSegments>

      {/* Small floating octahedron top */}
      <mesh ref={geo1} position={[0.8, 1.2, 0.5]}>
        <octahedronGeometry args={[0.18, 0]} />
        <meshBasicMaterial color="#00f0ff" transparent opacity={0.6} wireframe />
      </mesh>

      {/* Small floating tetrahedron bottom */}
      <mesh ref={geo2} position={[-0.6, -1.0, 0.3]}>
        <tetrahedronGeometry args={[0.22, 0]} />
        <meshBasicMaterial color="#7000ff" transparent opacity={0.5} wireframe />
      </mesh>

      {/* Left floating icosahedron */}
      <mesh ref={geo3} position={[-2.5, 0.5, -0.5]}>
        <icosahedronGeometry args={[0.15, 0]} />
        <meshStandardMaterial
          color="#00f0ff"
          emissive="#00f0ff"
          emissiveIntensity={0.8}
          transparent
          opacity={0.4}
          wireframe
        />
      </mesh>

      {/* Right floating dodecahedron */}
      <mesh ref={geo4} position={[2.5, -0.3, -0.3]}>
        <dodecahedronGeometry args={[0.14, 0]} />
        <meshBasicMaterial color="#ff00aa" transparent opacity={0.45} wireframe />
      </mesh>

      {/* Bottom ring shape */}
      <mesh ref={geo5} position={[0, -2.0, 0.2]}>
        <torusGeometry args={[0.3, 0.04, 8, 30]} />
        <meshBasicMaterial color="#7000ff" transparent opacity={0.5} />
      </mesh>

      {/* Solid tiny glowing spheres as accent nodes */}
      {[
        { pos: [-1.8, 0.8, 0.2], color: '#00f0ff' },
        { pos: [1.6, 1.4, -0.4], color: '#7000ff' },
        { pos: [-1.2, -1.6, 0.1], color: '#ff00aa' },
        { pos: [2.0, -1.2, 0.3], color: '#00f0ff' },
        { pos: [0.5, 2.2, -0.2], color: '#7000ff' },
      ].map((node, i) => (
        <mesh key={i} position={node.pos as [number, number, number]}>
          <sphereGeometry args={[0.04, 8, 8]} />
          <meshBasicMaterial
            color={node.color}
            transparent
            opacity={0.9}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}
    </group>
  )
}
