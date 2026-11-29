"use client";

import { useEffect, useId, useState } from "react";
import { motion } from "framer-motion";

interface MatchScoreRingProps {
  score: number;
  size?: number;
}

function getScoreTier(score: number): { label: string; color: string; bg: string } {
  if (score >= 75) {
    return {
      label: "Excellent Fit",
      color: "var(--success)",
      bg: "rgba(52, 211, 153, 0.14)",
    };
  }
  if (score >= 50) {
    return {
      label: "Good Foundation",
      color: "var(--accent)",
      bg: "rgba(34, 211, 238, 0.14)",
    };
  }
  if (score >= 25) {
    return {
      label: "Needs Work",
      color: "var(--warning)",
      bg: "rgba(251, 191, 36, 0.14)",
    };
  }
  return {
    label: "Critical Gap",
    color: "var(--danger)",
    bg: "rgba(248, 113, 113, 0.14)",
  };
}

export function MatchScoreRing({ score, size = 180 }: MatchScoreRingProps) {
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
  const tier = getScoreTier(clamped);

  return (
    <div className="flex flex-col items-center">
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
        aria-label={`Market match score: ${clamped.toFixed(1)} percent (${tier.label})`}
      >
        {/* Pulsing glow behind the ring */}
        <motion.div
          aria-hidden="true"
          animate={{ scale: [0.95, 1.07, 0.95], opacity: [0.28, 0.48, 0.28] }}
          transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
          className="absolute inset-4 rounded-full blur-2xl"
          style={{ background: "var(--brand-gradient)" }}
        />

        {/* Orbiting subtle particle dots */}
        <motion.div
          aria-hidden="true"
          animate={{ rotate: 360 }}
          transition={{ duration: 18, repeat: Infinity, ease: "linear" }}
          className="pointer-events-none absolute inset-0"
        >
          <span
            className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 rounded-full shadow-sm"
            style={{ background: "#22D3EE", boxShadow: "0 0 8px #22D3EE" }}
          />
          <span
            className="absolute bottom-2 right-4 h-1.5 w-1.5 rounded-full"
            style={{ background: "#8B5CF6", boxShadow: "0 0 8px #8B5CF6" }}
          />
          <span
            className="absolute left-3 top-1/2 h-1.5 w-1.5 rounded-full"
            style={{ background: "#6366F1", boxShadow: "0 0 8px #6366F1" }}
          />
        </motion.div>

        <svg width={size} height={size} className="relative z-10 -rotate-90">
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
            opacity={0.5}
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

        <div className="relative z-10 -ml-[180px] flex w-[180px] flex-col items-center justify-center text-center pointer-events-none">
          <span className="tabular-nums text-4xl font-bold tracking-tight">
            {Math.round(displayScore)}%
          </span>
          <span
            className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--muted)" }}
          >
            Match Score
          </span>
        </div>
      </div>

      <span
        className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
        style={{ background: tier.bg, color: tier.color }}
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: tier.color }} />
        {tier.label}
      </span>
    </div>
  );
}
