import { Canvas, useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';

function RealTablet() {
  const groupRef = useRef<THREE.Group>(null);

  // Build a realistic beveled round pharmaceutical tablet profile via LatheGeometry
  const tabletGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -0.22),
      new THREE.Vector2(0.58, -0.22),
      new THREE.Vector2(0.72, -0.17),
      new THREE.Vector2(0.76, -0.10),
      new THREE.Vector2(0.76, 0.10),
      new THREE.Vector2(0.72, 0.17),
      new THREE.Vector2(0.58, 0.22),
      new THREE.Vector2(0.0, 0.22),
    ];
    const geo = new THREE.LatheGeometry(pts, 48);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useFrame((state, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 1.6;
      groupRef.current.rotation.x = 0.45 + Math.sin(state.clock.elapsedTime * 1.8) * 0.14;
      groupRef.current.position.y = Math.sin(state.clock.elapsedTime * 2.4) * 0.08;
    }
  });

  return (
    <group ref={groupRef}>
      {/* Main coated tablet body */}
      <mesh geometry={tabletGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#F8FAFC"
          roughness={0.28}
          metalness={0.02}
          clearcoat={0.35}
          clearcoatRoughness={0.25}
        />
      </mesh>

      {/* Clinical teal edge band */}
      <mesh>
        <cylinderGeometry args={[0.764, 0.764, 0.12, 48, 1, true]} />
        <meshStandardMaterial color="#0F766E" roughness={0.35} side={THREE.DoubleSide} />
      </mesh>

      {/* Top break-score groove */}
      <mesh position={[0, 0.222, 0]}>
        <boxGeometry args={[1.22, 0.018, 0.055]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.7} />
      </mesh>

      {/* Bottom break-score groove */}
      <mesh position={[0, -0.222, 0]}>
        <boxGeometry args={[1.22, 0.018, 0.055]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.7} />
      </mesh>
    </group>
  );
}

export function Loading3D({ label = 'Loading MediPredict…' }: { label?: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F7FB] gap-3 px-4">
      <div className="h-32 w-32">
        <Canvas camera={{ position: [0, 0.3, 2.7], fov: 42 }} dpr={[1, 2]}>
          <ambientLight intensity={1.15} />
          <directionalLight position={[3, 5, 4]} intensity={1.6} color="#FFFFFF" />
          <directionalLight position={[-3, -2, -3]} intensity={0.45} color="#99F6E4" />
          <RealTablet />
        </Canvas>
      </div>
      <div className="flex flex-col items-center gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">{label}</p>
        <div className="w-36 h-1 rounded-full bg-slate-200 overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-[#0F766E] animate-pulse" />
        </div>
      </div>
    </div>
  );
}
