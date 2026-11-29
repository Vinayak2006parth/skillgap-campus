"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

const NODE_COUNT = 56;
const PALETTE = ["#6366F1", "#22D3EE", "#8B5CF6"];

function SkillConstellation({ pointer }: { pointer: React.MutableRefObject<{ x: number; y: number }> }) {
  const groupRef = useRef<THREE.Group>(null);
  const elapsedRef = useRef(0);

  const { nodes, linePositions } = useMemo(() => {
    const pts: { pos: [number, number, number]; color: string; radius: number }[] = [];
    // Deterministic pseudo-random layout so hydration stays clean
    let seed = 42;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < NODE_COUNT; i++) {
      const x = (rand() - 0.5) * 14;
      const y = (rand() - 0.5) * 8;
      const z = (rand() - 0.5) * 6 - 1;
      pts.push({
        pos: [x, y, z],
        color: PALETTE[i % PALETTE.length],
        radius: 0.055 + rand() * 0.055,
      });
    }

    const segments: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[i].pos[0] - pts[j].pos[0];
        const dy = pts[i].pos[1] - pts[j].pos[1];
        const dz = pts[i].pos[2] - pts[j].pos[2];
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < 2.9) {
          segments.push(...pts[i].pos, ...pts[j].pos);
        }
      }
    }

    return {
      nodes: pts,
      linePositions: new Float32Array(segments),
    };
  }, []);

  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g) return;
    elapsedRef.current += delta;
    const t = elapsedRef.current;
    // Gentle autonomous drift + max 8 deg pointer parallax (~0.14 rad)
    const targetY = pointer.current.x * 0.14 + Math.sin(t * 0.18) * 0.08;
    const targetX = -pointer.current.y * 0.12 + Math.cos(t * 0.14) * 0.05;
    g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, targetY, Math.min(1, delta * 2.5));
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, targetX, Math.min(1, delta * 2.5));
  });

  return (
    <group ref={groupRef}>
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[linePositions, 3]}
          />
        </bufferGeometry>
        <lineBasicMaterial color="#6366F1" transparent opacity={0.22} />
      </lineSegments>

      {nodes.map((node, idx) => (
        <mesh key={idx} position={node.pos}>
          <sphereGeometry args={[node.radius, 12, 12]} />
          <meshBasicMaterial color={node.color} transparent opacity={0.85} />
        </mesh>
      ))}
    </group>
  );
}

export default function HeroRadar3D() {
  const [canRender3D, setCanRender3D] = useState(false);
  const [hidden, setHidden] = useState(false);
  const pointer = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const checkSupport = () => {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const mobile = window.innerWidth < 768;
      if (reduced || mobile) {
        setCanRender3D(false);
        return;
      }
      try {
        const testCanvas = document.createElement("canvas");
        const gl = testCanvas.getContext("webgl2") || testCanvas.getContext("webgl");
        setCanRender3D(Boolean(gl));
      } catch {
        setCanRender3D(false);
      }
    };
    const rafId = requestAnimationFrame(checkSupport);

    const onVisibility = () => setHidden(document.hidden);
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.current.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Static radial glow backdrop (always present & mobile/reduced-motion fallback) */}
      <div
        className="absolute inset-0 opacity-75"
        style={{
          background:
            "radial-gradient(circle at 20% 25%, rgba(99,102,241,0.22), transparent 45%), radial-gradient(circle at 80% 30%, rgba(34,211,238,0.16), transparent 45%), radial-gradient(circle at 50% 80%, rgba(139,92,246,0.14), transparent 50%)",
        }}
      />
      {canRender3D && (
        <Canvas
          dpr={[1, 2]}
          frameloop={hidden ? "never" : "always"}
          camera={{ position: [0, 0, 7.2], fov: 50 }}
          gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
          style={{ background: "transparent" }}
        >
          <SkillConstellation pointer={pointer} />
        </Canvas>
      )}
    </div>
  );
}
