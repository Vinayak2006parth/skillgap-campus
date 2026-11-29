"use client";

import { useState } from "react";

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
}

export function TiltCard({ children, className = "" }: TiltCardProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, mx: 50, my: 50, active: false });

  const isTiltAllowed = () => {
    if (typeof window === "undefined") return false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    return !reduced && !coarse;
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isTiltAllowed()) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    // Max ±8 deg tilt per UI spec 10.7
    const ry = (px - 0.5) * 16;
    const rx = -(py - 0.5) * 16;
    setTilt({ rx, ry, mx: px * 100, my: py * 100, active: true });
  };

  const handleLeave = () => {
    setTilt({ rx: 0, ry: 0, mx: 50, my: 50, active: false });
  };

  return (
    <div
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`glass-card relative overflow-hidden transition-transform duration-200 ${className}`}
      style={{
        transform: tilt.active
          ? `perspective(1000px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) translateY(-4px)`
          : undefined,
        borderColor: tilt.active ? "rgba(99, 102, 241, 0.5)" : undefined,
        boxShadow: tilt.active ? "var(--glow-shadow)" : undefined,
      }}
    >
      {tilt.active && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at ${tilt.mx}% ${tilt.my}%, rgba(34, 211, 238, 0.14), transparent 55%)`,
          }}
        />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
