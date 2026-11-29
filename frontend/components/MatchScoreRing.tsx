"use client";

import { useEffect, useId, useState } from "react";

interface MatchScoreRingProps {
  score: number;
  size?: number;
}

export function MatchScoreRing({ score, size = 168 }: MatchScoreRingProps) {
  const gradId = useId();
  const [displayScore, setDisplayScore] = useState(0);

  const clamped = Math.max(0, Math.min(100, score));
  const strokeWidth = 12;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const duration = 900;
    const start = performance.now();

    const tick = (now: number) => {
      if (reduced) {
        setDisplayScore(clamped);
        return;
      }
      const t = Math.min(1, (now - start) / duration);
      // cubic-bezier(0.22, 1, 0.36, 1) ease-out approximation
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayScore(clamped * eased);
      if (t < 1) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [clamped]);

  const offset = circumference - (displayScore / 100) * circumference;

  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: size, height: size }}
      aria-label={`Market match score: ${clamped.toFixed(1)} percent`}
    >
      <div
        aria-hidden="true"
        className="absolute inset-4 rounded-full blur-xl opacity-35"
        style={{ background: "var(--brand-gradient)" }}
      />
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6366F1" />
            <stop offset="50%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border)"
          strokeWidth={strokeWidth}
          opacity={0.55}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="tabular-nums text-4xl font-bold tracking-tight">
          {Math.round(displayScore)}%
        </span>
        <span className="text-xs font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
          Match Score
        </span>
      </div>
    </div>
  );
}
