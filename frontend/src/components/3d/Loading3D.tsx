import { Canvas, useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';

function SpinningCapsule() {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ref.current) {
      ref.current.rotation.y += delta * 2.2;
      ref.current.rotation.z += delta * 0.8;
    }
  });
  return (
    <group ref={ref}>
      <mesh position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.32, 0.32, 0.56, 24]} />
        <meshStandardMaterial color="#0A58CA" roughness={0.2} metalness={0.15} />
      </mesh>
      <mesh position={[0, -0.28, 0]}>
        <cylinderGeometry args={[0.31, 0.31, 0.56, 24]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.3} metalness={0.05} />
      </mesh>
    </group>
  );
}

export function Loading3D({ label = 'Loading MediPredict…' }: { label?: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F7FB] gap-3">
      <div className="h-24 w-24">
        <Canvas camera={{ position: [0, 0, 3.2], fov: 45 }} dpr={[1, 2]}>
          <ambientLight intensity={1.1} />
          <directionalLight position={[4, 6, 4]} intensity={1.3} />
          <SpinningCapsule />
        </Canvas>
      </div>
      <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">{label}</p>
    </div>
  );
}
