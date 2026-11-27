import { Float, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

function DualToneCapsule({
  position,
  rotation,
  scale = 1,
  topColor = '#0F766E',
  bottomColor = '#E2E8F0',
}: {
  position: [number, number, number];
  rotation: [number, number, number];
  scale?: number;
  topColor?: string;
  bottomColor?: string;
}) {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Upper glossy teal half */}
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.52, 0.52, 0.85, 32]} />
        <meshPhysicalMaterial color={topColor} roughness={0.18} metalness={0.1} clearcoat={0.9} />
      </mesh>
      <mesh position={[0, 0.84, 0]}>
        <sphereGeometry args={[0.52, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial color={topColor} roughness={0.18} metalness={0.1} clearcoat={0.9} />
      </mesh>
      {/* Lower porcelain half */}
      <mesh position={[0, -0.42, 0]}>
        <cylinderGeometry args={[0.5, 0.5, 0.85, 32]} />
        <meshPhysicalMaterial color={bottomColor} roughness={0.25} metalness={0.05} clearcoat={0.7} />
      </mesh>
      <mesh position={[0, -0.84, 0]} rotation={[Math.PI, 0, 0]}>
        <sphereGeometry args={[0.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial color={bottomColor} roughness={0.25} metalness={0.05} clearcoat={0.7} />
      </mesh>
    </group>
  );
}

function PharmaceuticalCluster() {
  const clusterRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    if (clusterRef.current) {
      clusterRef.current.rotation.y += delta * 0.22;
      clusterRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.35) * 0.06;
    }
  });

  useEffect(() => {
    const g = clusterRef.current;
    return () => {
      if (!g) return;
      g.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
    };
  }, []);

  const microSpheres: Array<{ pos: [number, number, number]; r: number; color: string }> = [
    { pos: [-2.1, 1.5, 0.6], r: 0.28, color: '#14B8A6' },
    { pos: [2.2, -1.3, 0.4], r: 0.34, color: '#0F766E' },
    { pos: [1.7, 1.9, -0.8], r: 0.22, color: '#CBD5E1' },
    { pos: [-1.8, -1.7, -0.5], r: 0.26, color: '#5EEAD4' },
    { pos: [0.3, 2.3, 0.9], r: 0.18, color: '#94A3B8' },
  ];

  return (
    <group ref={clusterRef}>
      <Float speed={1.5} rotationIntensity={0.25} floatIntensity={0.5}>
        <DualToneCapsule position={[0, 0.1, 0]} rotation={[0.35, 0.2, -0.45]} scale={1.15} topColor="#0F766E" bottomColor="#F1F5F9" />
      </Float>
      <Float speed={1.8} rotationIntensity={0.3} floatIntensity={0.6}>
        <DualToneCapsule position={[-1.6, -0.6, 0.8]} rotation={[-0.4, 0.6, 0.7]} scale={0.68} topColor="#14B8A6" bottomColor="#E2E8F0" />
      </Float>
      <Float speed={1.4} rotationIntensity={0.25} floatIntensity={0.55}>
        <DualToneCapsule position={[1.7, 0.7, -0.6]} rotation={[0.5, -0.4, 0.85]} scale={0.62} topColor="#0D9488" bottomColor="#F8FAFC" />
      </Float>

      {microSpheres.map((s, idx) => (
        <Float key={idx} speed={1.2 + idx * 0.2} floatIntensity={0.4}>
          <mesh position={s.pos}>
            <sphereGeometry args={[s.r, 24, 24]} />
            <meshPhysicalMaterial color={s.color} roughness={0.2} metalness={0.15} clearcoat={0.85} />
          </mesh>
        </Float>
      ))}
    </group>
  );
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
  } catch {
    return false;
  }
}

export function HeroScene3D() {
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    setSupported(hasWebGL());
  }, []);

  if (!supported) {
    return (
      <div className="w-full h-[360px] md:h-[440px] rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center p-6 text-center">
        <p className="text-xs text-slate-500">Interactive 3D pharmaceutical model unavailable on this device.</p>
      </div>
    );
  }

  return (
    <div
      className="w-full h-[360px] md:h-[440px] relative"
      role="region"
      aria-label="Interactive 3D pharmaceutical capsule cluster"
    >
      <Canvas
        camera={{ position: [0, 0, 7.2], fov: 42 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      >
        <ambientLight intensity={1.1} />
        <directionalLight position={[6, 8, 6]} intensity={1.6} color="#FFFFFF" />
        <directionalLight position={[-6, -4, 4]} intensity={0.8} color="#99F6E4" />
        <Suspense fallback={null}>
          <PharmaceuticalCluster />
        </Suspense>
        <OrbitControls enableZoom={false} enablePan={false} />
      </Canvas>
    </div>
  );
}
