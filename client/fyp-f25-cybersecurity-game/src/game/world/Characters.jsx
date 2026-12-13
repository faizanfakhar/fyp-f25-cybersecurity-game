// ============================================================
// Placeholder low-poly humanoid. Built from primitives so no model
// files are needed; swap `Humanoid` for a GLTF later without touching
// the stage logic (it only needs `walking` + a ref to the group).
// ============================================================

import { forwardRef, useRef } from "react";
import { useFrame } from "@react-three/fiber";

const SKIN = "#e0b894";

export const Humanoid = forwardRef(function Humanoid(
  { body = "#3b82f6", legs = "#1f2937", hood = false, laptop = false, walking = false, scale = 1, children, ...props },
  ref
) {
  const armL = useRef();
  const armR = useRef();
  const legL = useRef();
  const legR = useRef();
  const bob = useRef();

  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 7;
    const swing = walking ? Math.sin(t) * 0.7 : 0;
    if (armL.current) armL.current.rotation.x = laptop ? -1.0 : swing;
    if (armR.current) armR.current.rotation.x = laptop ? -1.0 : -swing;
    if (legL.current) legL.current.rotation.x = -swing;
    if (legR.current) legR.current.rotation.x = swing;
    if (bob.current) bob.current.position.y = walking ? Math.abs(Math.sin(t)) * 0.05 : 0;
  });

  return (
    <group ref={ref} scale={scale} {...props}>
      <group ref={bob}>
        {/* legs */}
        <group ref={legL} position={[-0.14, 0.8, 0]}>
          <mesh position={[0, -0.4, 0]} castShadow>
            <boxGeometry args={[0.2, 0.8, 0.22]} />
            <meshStandardMaterial color={legs} />
          </mesh>
        </group>
        <group ref={legR} position={[0.14, 0.8, 0]}>
          <mesh position={[0, -0.4, 0]} castShadow>
            <boxGeometry args={[0.2, 0.8, 0.22]} />
            <meshStandardMaterial color={legs} />
          </mesh>
        </group>
        {/* torso */}
        <mesh position={[0, 1.2, 0]} castShadow>
          <boxGeometry args={[0.56, 0.75, 0.3]} />
          <meshStandardMaterial color={body} />
        </mesh>
        {/* arms */}
        <group ref={armL} position={[-0.37, 1.52, 0]}>
          <mesh position={[0, -0.32, 0]} castShadow>
            <boxGeometry args={[0.15, 0.68, 0.18]} />
            <meshStandardMaterial color={body} />
          </mesh>
        </group>
        <group ref={armR} position={[0.37, 1.52, 0]}>
          <mesh position={[0, -0.32, 0]} castShadow>
            <boxGeometry args={[0.15, 0.68, 0.18]} />
            <meshStandardMaterial color={body} />
          </mesh>
        </group>
        {/* head */}
        <mesh position={[0, 1.8, 0]} castShadow>
          <sphereGeometry args={[0.22, 16, 16]} />
          <meshStandardMaterial color={hood ? "#111827" : SKIN} />
        </mesh>
        {hood && (
          <mesh position={[0, 1.84, -0.02]} castShadow>
            <sphereGeometry args={[0.27, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
            <meshStandardMaterial color={body} />
          </mesh>
        )}
        {hood && (
          // glowing "mask" visor
          <mesh position={[0, 1.8, 0.2]}>
            <boxGeometry args={[0.26, 0.07, 0.04]} />
            <meshBasicMaterial color="#ef4444" />
          </mesh>
        )}
        {laptop && (
          <group position={[0, 1.2, 0.34]} rotation={[-0.3, 0, 0]}>
            <mesh>
              <boxGeometry args={[0.44, 0.03, 0.3]} />
              <meshStandardMaterial color="#374151" />
            </mesh>
            <mesh position={[0, 0.16, -0.14]} rotation={[-1.2, 0, 0]}>
              <boxGeometry args={[0.44, 0.3, 0.02]} />
              <meshStandardMaterial color="#111827" emissive="#22d3ee" emissiveIntensity={0.7} />
            </mesh>
          </group>
        )}
      </group>
      {children}
    </group>
  );
});
