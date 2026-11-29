"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  Building,
  Check,
  CheckCircle2,
  Columns2,
  Database,
  ExternalLink,
  Printer,
  RefreshCw,
  Share2,
} from "lucide-react";
import type { AnalyzeResponse, RoadmapResponse, SkillDemandItem } from "@/lib/types";
import { DemandChart } from "./DemandChart";
import { EvidenceDrawer } from "./EvidenceDrawer";
import { MatchScoreRing } from "./MatchScoreRing";
import { RoadmapTimeline } from "./RoadmapTimeline";
import { TiltCard } from "./TiltCard";

interface ResultsViewProps {
  result: AnalyzeResponse;
  roadmap: RoadmapResponse | null;
  roadmapLoading: boolean;
  refreshing: boolean;
  onGenerateRoadmap: () => void;
  onRefreshLive: () => void;
  onBackToForm: () => void;
  onOpenCompare?: () => void;
}

const AVATAR_PALETTE = [
  "#6366F1",
  "#8B5CF6",
  "#06B6D4",
  "#10B981",
  "#F59E0B",
  "#EC4899",
];

function getCompanyInitials(name: string): { initials: string; color: string } {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : name.slice(0, 2).toUpperCase();
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const color = AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
  return { initials: initials || "CO", color };
}

function AnimatedStatValue({ target, suffix = "" }: { target: number; suffix?: string }) {
  const [val, setVal] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const duration = 700;
    const start = performance.now();
    const tick = (now: number) => {
      if (reduced) {
        setVal(target);
        return;
      }
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  return (
    <span className="tabular-nums count-up text-2xl font-bold">
      {val}
      {suffix}
    </span>
  );
}

export function ResultsView({
  result,
  roadmap,
  roadmapLoading,
  refreshing,
  onGenerateRoadmap,
  onRefreshLive,
  onBackToForm,
  onOpenCompare,
}: ResultsViewProps) {
  const [selectedSkill, setSelectedSkill] = useState<SkillDemandItem | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const selectedRank = selectedSkill
    ? result.top_skills.findIndex((s) => s.skill === selectedSkill.skill) + 1 || null
    : null;

  const handleCopyShareLink = async () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("role", result.role);
      url.searchParams.set("city", result.city);
      url.searchParams.set("branch", result.branch);
      url.searchParams.set("skills", result.student_skills.join(","));
      url.searchParams.set("view", "results");
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Fallback ignored if clipboard unavailable
    }
  };

  const quickStats = [
    {
      label: "Match Score",
      value: Math.round(result.match_score),
      suffix: "%",
      color: "var(--accent)",
    },
    {
      label: "Live Postings",
      value: result.total_postings,
      suffix: "",
      color: "var(--primary-hover)",
    },
    {
      label: "Skills Matched",
      value: result.covered_skills.length,
      suffix: "",
      color: "var(--success)",
    },
    {
      label: "Gaps Found",
      value: result.missing_skills.length,
      suffix: "",
      color: "var(--danger)",
    },
  ];

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-6">
      {/* Top Status & Action Toolbar */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToForm}
            className="no-print btn-secondary flex min-h-[40px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Edit Profile</span>
          </button>
          <h2 className="text-xl font-bold sm:text-2xl">
            {result.role} · {result.city}
          </h2>
          <motion.span
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.15, type: "spring", stiffness: 320, damping: 20 }}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium"
            style={{ background: "rgba(52, 211, 153, 0.14)", color: "var(--success)" }}
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Analysis Ready
          </motion.span>
          <span
            className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium"
            style={{
              background: result.is_cached
                ? "rgba(34, 211, 238, 0.14)"
                : "rgba(52, 211, 153, 0.14)",
              color: result.is_cached ? "var(--accent)" : "var(--success)",
            }}
          >
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            {result.is_cached ? "Cached" : "Live Scrapingdog"}
          </span>
          <span
            className="rounded-full border px-3 py-1 text-xs"
            style={{ borderColor: "var(--border)", color: "var(--muted)" }}
          >
            Based on <span className="tabular-nums font-semibold">{result.total_postings}</span> real jobs
          </span>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {onOpenCompare && (
            <button
              type="button"
              onClick={onOpenCompare}
              className="btn-secondary flex min-h-[40px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
            >
              <Columns2 className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              <span>Compare Roles</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="btn-secondary flex min-h-[40px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span style={{ color: "var(--success)" }}>Link Copied!</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Share Link</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-secondary flex min-h-[40px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={onRefreshLive}
            disabled={refreshing}
            className="btn-secondary flex min-h-[40px] items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>{refreshing ? "Refreshing..." : "Force Live Refresh"}</span>
          </button>
        </div>
      </motion.div>

      {/* Quick Stats Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {quickStats.map((st, idx) => (
          <motion.div
            key={st.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.06, duration: 0.3 }}
            className="glass-card stat-pulse flex items-center justify-between px-4 py-3"
          >
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                {st.label}
              </p>
              <div style={{ color: st.color }}>
                <AnimatedStatValue target={st.value} suffix={st.suffix} />
              </div>
            </div>
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ background: st.color, boxShadow: `0 0 10px ${st.color}` }}
            />
          </motion.div>
        ))}
      </div>

      {/* Row 1: Match Score Summary + Demand Chart */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12, duration: 0.35 }}
        className="grid gap-6 lg:grid-cols-12"
      >
        <TiltCard className="p-6 lg:col-span-4">
          <div className="flex flex-col items-center text-center">
            <MatchScoreRing score={result.match_score} />
            <p className="mt-4 text-sm" style={{ color: "var(--muted)" }}>
              How well your{" "}
              <span className="tabular-nums font-semibold" style={{ color: "var(--text)" }}>
                {result.student_skills.length}
              </span>{" "}
              skills match what employers ask for in{" "}
              <strong style={{ color: "var(--text)" }}>{result.role}</strong> jobs.
            </p>
            <p
              className="mt-2 rounded-xl px-3 py-2 text-xs font-medium"
              style={{ background: "var(--elevated)", color: "var(--accent)" }}
            >
              {result.match_score >= 70
                ? "You're job-ready! Start applying to the companies listed below."
                : result.match_score >= 40
                  ? "Solid base! Follow the 30-day plan below to close your top gaps."
                  : "Great start! Learning the top 3 missing skills below will boost your match fast."}
            </p>
          </div>

          <div className="mt-6 border-t pt-4" style={{ borderColor: "var(--border)" }}>
            <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
              Covered Top-15 Skills ({result.covered_skills.length})
            </h3>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {result.covered_skills.length === 0 ? (
                <span className="text-xs" style={{ color: "var(--muted)" }}>
                  None of the top-15 market skills matched yet.
                </span>
              ) : (
                result.covered_skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium"
                    style={{
                      background: "rgba(52, 211, 153, 0.15)",
                      color: "var(--success)",
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {skill}
                  </span>
                ))
              )}
            </div>
          </div>
        </TiltCard>

        <div className="lg:col-span-8">
          <DemandChart
            skills={result.top_skills}
            coveredSkills={result.covered_skills}
            onSelectSkill={setSelectedSkill}
          />
        </div>
      </motion.div>

      {/* Subtle gradient section divider */}
      <div
        aria-hidden="true"
        className="h-px w-full opacity-40"
        style={{ background: "var(--brand-gradient)" }}
      />

      {/* Row 2: Ranked Missing Skills + Hiring Companies */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.18, duration: 0.35 }}
        className="grid gap-6 lg:grid-cols-12"
      >
        <section className="glass-card p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xl font-bold">Missing Skills Ranked by Demand</h3>
              <p className="text-sm" style={{ color: "var(--muted)" }}>
                Click any skill to inspect the exact postings asking for it.
              </p>
            </div>
            <span className="tabular-nums text-sm font-semibold" style={{ color: "var(--danger)" }}>
              {result.missing_skills.length} gaps
            </span>
          </div>

          {result.missing_skills.length === 0 ? (
            <div
              className="mt-4 rounded-xl border p-4 text-sm"
              style={{ borderColor: "var(--success)", background: "rgba(52, 211, 153, 0.08)" }}
            >
              You already cover all top-15 market skills for {result.role}! Focus on portfolio projects
              and interview practice.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {result.missing_skills.map((item, idx) => {
                const pct = Number((item.demand_share * 100).toFixed(1));
                const isHigh = pct >= 20;
                return (
                  <motion.button
                    key={item.skill}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(idx * 0.06, 0.5), duration: 0.28 }}
                    onClick={() => setSelectedSkill(item)}
                    className="group flex min-h-[54px] w-full cursor-pointer flex-col gap-2 rounded-xl border px-4 py-3 text-left transition-all hover:-translate-y-0.5 hover:border-indigo-400 hover:shadow-[0_0_20px_rgba(99,102,241,0.18)]"
                    style={{
                      background: "var(--elevated)",
                      borderColor: "var(--border)",
                    }}
                  >
                    <div className="flex w-full items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="tabular-nums w-5 text-xs font-semibold" style={{ color: "var(--muted)" }}>
                          #{idx + 1}
                        </span>
                        <AlertTriangle
                          className="h-4 w-4 shrink-0"
                          style={{ color: isHigh ? "var(--danger)" : "var(--warning)" }}
                          aria-hidden="true"
                        />
                        <div>
                          <span className="block text-sm font-semibold">{item.skill}</span>
                          <span className="text-xs" style={{ color: "var(--muted)" }}>
                            {item.mention_count} of {item.total_postings} postings
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span
                          className="tabular-nums rounded-full px-2.5 py-0.5 text-xs font-semibold"
                          style={
                            isHigh
                              ? { background: "rgba(248, 113, 113, 0.16)", color: "var(--danger)" }
                              : { background: "rgba(251, 191, 36, 0.16)", color: "var(--warning)" }
                          }
                        >
                          {pct}% demand
                        </span>
                        <span
                          className="text-xs font-medium transition-transform group-hover:translate-x-0.5"
                          style={{ color: "var(--accent)" }}
                        >
                          Evidence →
                        </span>
                      </div>
                    </div>

                    {/* Inline mini demand bar */}
                    <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: "var(--surface)" }}>
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, Math.max(4, pct))}%`,
                          background: isHigh
                            ? "linear-gradient(90deg, #E11D48, #FB7185)"
                            : "linear-gradient(90deg, #D97706, #FBBF24)",
                        }}
                      />
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}
        </section>

        <section className="glass-card p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xl font-bold">Active Hiring Companies</h3>
              <p className="text-sm" style={{ color: "var(--muted)" }}>
                Employers observed in the current {result.city} posting sample.
              </p>
            </div>
            <span
              className="tabular-nums inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold"
              style={{ background: "rgba(99, 102, 241, 0.16)", color: "var(--primary-hover)" }}
            >
              <Building className="h-3.5 w-3.5" aria-hidden="true" />
              {result.hiring_companies.length}
            </span>
          </div>

          <div className="mt-4 space-y-2.5">
            {result.hiring_companies.map((lead, idx) => {
              const avatar = getCompanyInitials(lead.company);
              return (
                <motion.div
                  key={lead.company}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: Math.min(idx * 0.05, 0.4), duration: 0.28 }}
                  className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors hover:border-indigo-400/50"
                  style={{
                    background: "var(--elevated)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white shadow-sm"
                      style={{ background: avatar.color }}
                      aria-hidden="true"
                    >
                      {avatar.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{lead.company}</p>
                      <p className="truncate text-xs" style={{ color: "var(--muted)" }}>
                        {lead.sample_title} · {lead.location || result.city}
                      </p>
                    </div>
                  </div>
                  {lead.apply_link && (
                    <a
                      href={lead.apply_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="no-print btn-secondary flex min-h-[36px] shrink-0 items-center gap-1 px-2.5 py-1 text-xs"
                    >
                      <span>Apply</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </motion.div>
              );
            })}
          </div>
        </section>
      </motion.div>

      <div
        aria-hidden="true"
        className="h-px w-full opacity-40"
        style={{ background: "var(--brand-gradient)" }}
      />

      {/* Row 3: 30-Day Roadmap Timeline */}
      <RoadmapTimeline
        roadmap={roadmap}
        loading={roadmapLoading}
        onGenerate={onGenerateRoadmap}
      />

      {/* Evidence Drawer (native <dialog>) */}
      <EvidenceDrawer
        skillItem={selectedSkill}
        skillRank={selectedRank}
        onClose={() => setSelectedSkill(null)}
      />
    </div>
  );
}
