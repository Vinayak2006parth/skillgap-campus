"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Building,
  Check,
  CheckCircle2,
  Clock,
  Columns2,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Globe,
  IndianRupee,
  MapPin,
  Printer,
  RefreshCw,
  Rocket,
  Share2,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { fetchReportEvidence } from "@/lib/api";
import { downloadStudentCsvReport, downloadStudentMarkdownReport } from "@/lib/reportExport";
import { getJobSourceStyle } from "@/lib/sourceBadge";
import type { AnalyzeResponse, RoadmapResponse, SkillDemandItem } from "@/lib/types";
import { saveReportPayload } from "@/lib/reportStore";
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
  onOpenSheets?: () => void;
}

async function handleExportPDF(result: AnalyzeResponse, roadmap: RoadmapResponse | null, candidateName?: string) {
  // Save payload first so it is available regardless of how the report tab opens.
  // Uses localStorage so the data is readable from any new tab on the same origin.
  let evidence = null;
  try {
    evidence = await fetchReportEvidence({
      role: result.role,
      city: result.city,
      branch: result.branch,
      skills: result.student_skills,
    });
  } catch (error) {
    console.error("Could not load full report evidence:", error);
  }

  saveReportPayload({
    analysis: result,
    roadmap,
    evidence,
    candidateName,
    generatedAt: new Date().toISOString(),
  });

  // Open report in a new tab. If the browser blocks the popup (returns null or 0),
  // fall back to same-tab navigation — the user can hit Back to return to the dashboard.
  const newTab = window.open("/report", "_blank");
  if (!newTab || newTab.closed) {
    window.location.assign("/report");
  }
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
  onOpenSheets,
}: ResultsViewProps) {
  // const { openGuidedApply, user } = useAuth();
  const { openGuidedApply, user, requireAuth } = useAuth();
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
      {/* Print-Only Structured Executive Brief Header */}
      <div className="hidden border-b pb-4 print:block" style={{ borderColor: "#cbd5e1" }}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
              SkillGap Campus · Career Readiness Report
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              {result.role} · {result.city} ({result.branch})
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Generated {new Date().toLocaleDateString()} · {result.total_postings} live postings analyzed (
              {result.google_jobs_count ?? 0} Google Jobs + {result.linkedin_jobs_count ?? 0} LinkedIn)
            </p>
          </div>
          <div className="rounded-xl border border-slate-300 px-4 py-2 text-right">
            <p className="text-[11px] uppercase text-slate-500">Readiness Score</p>
            <p className="tabular-nums text-2xl font-bold text-indigo-700">{result.match_score}%</p>
            {result.post_skill_match_score && (
              <p className="tabular-nums text-[11px] text-emerald-700">
                After Top 3 Gaps: {result.post_skill_match_score}%
              </p>
            )}
          </div>
        </div>
      </div>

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
            {(result.google_jobs_count || result.linkedin_jobs_count || result.scraped_jobs_count || result.instagram_jobs_count) ? (
              <span className="ml-1 opacity-85">
                ({result.google_jobs_count ?? 0} Google + {result.linkedin_jobs_count ?? 0} LinkedIn
                {(result.scraped_jobs_count ?? 0) > 0 ? ` + ${result.scraped_jobs_count} Naukri/Web` : ""}
                {(result.instagram_jobs_count ?? 0) > 0 ? ` + ${result.instagram_jobs_count} IG` : ""})
              </span>
            ) : null}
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
          {onOpenSheets && (
            <button
              type="button"
              onClick={() =>
                requireAuth(
                  "Sign in once to create & auto-update your personal Google Sheet tracker",
                  onOpenSheets,
                  "student"
                )
              }
              className="btn-secondary flex min-h-[40px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
              style={{ borderColor: "rgba(52, 211, 153, 0.45)", color: "var(--success)" }}
              title="Create & sync live Google Sheet tracker"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Google Sheet</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => downloadStudentCsvReport(result)}
            className="btn-secondary flex min-h-[40px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
            title="Download Excel-ready CSV spreadsheet"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => downloadStudentMarkdownReport(result, roadmap)}
            className="btn-secondary flex min-h-[40px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
            title="Download Markdown summary & 30-day plan"
          >
            <Download className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            <span>Markdown</span>
          </button>
          {/* <button
            type="button"
            onClick={() => window.print()}
            className="btn-secondary flex min-h-[40px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
            title="Print this report or save it as a PDF"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print / PDF</span>
          </button> */}
          <button
            type="button"
            onClick={() => void handleExportPDF(result, roadmap, user?.full_name || undefined)}
            className="btn-secondary flex min-h-[40px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
            title="Open professional PDF report in a new tab"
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

      {/* Live Compensation & Work-Mode Pulse from Scrapingdog Google Jobs */}
      {result.compensation &&
        (result.compensation.disclosed_count > 0 || result.compensation.remote_count > 0) && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.28 }}
            className="glass-card flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
          >
            <div className="flex flex-wrap items-center gap-4">
              {result.compensation.disclosed_count > 0 && (
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-xl"
                    style={{ background: "rgba(52, 211, 153, 0.15)", color: "var(--success)" }}
                  >
                    <IndianRupee className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                      Market Pay ({result.compensation.disclosed_count} disclosed)
                    </p>
                    <p className="tabular-nums text-sm font-bold" style={{ color: "var(--text)" }}>
                      {result.compensation.annual_median_lpa !== null &&
                      result.compensation.annual_median_lpa !== undefined
                        ? `Median ₹${result.compensation.annual_median_lpa}L/yr (Range ₹${result.compensation.annual_min_lpa}L–₹${result.compensation.annual_max_lpa}L)`
                        : result.compensation.monthly_median_inr
                          ? `Median ₹${Math.round(result.compensation.monthly_median_inr / 1000)}K/mo`
                          : result.compensation.sample_ranges[0]}
                    </p>
                  </div>
                </div>
              )}

              {result.compensation.remote_count > 0 && (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                  style={{ background: "rgba(34, 211, 238, 0.14)", color: "var(--accent)" }}
                >
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="tabular-nums">{result.compensation.remote_count}</span> Work-from-Home / Remote
                </span>
              )}
            </div>

            {result.compensation.sample_ranges.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {result.compensation.sample_ranges.slice(0, 3).map((rng) => (
                  <span
                    key={rng}
                    className="tabular-nums rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                    style={{ borderColor: "var(--border)", color: "var(--muted)", background: "var(--elevated)" }}
                  >
                    {rng}
                  </span>
                ))}
              </div>
            )}
          </motion.div>
        )}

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

                      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        {(item.median_annual_lpa || item.median_monthly_inr) && (
                          <span
                            className="tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold"
                            style={{ background: "rgba(52, 211, 153, 0.14)", color: "var(--success)" }}
                            title="Median pay across postings mentioning this skill"
                          >
                            {item.median_annual_lpa
                              ? `~₹${item.median_annual_lpa}L/yr`
                              : `~₹${Math.round((item.median_monthly_inr || 0) / 1000)}K/mo`}
                          </span>
                        )}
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
                    <button
                      type="button"
                      onClick={() =>
                        openGuidedApply({
                          job_id: `lead_${lead.company.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
                          title: lead.sample_title,
                          company: lead.company,
                          location: lead.location || result.city,
                          apply_link: lead.apply_link,
                          match_percent: result.match_score,
                          matched_skills: result.covered_skills,
                          missing_skills: result.missing_skills.slice(0, 3).map((m) => m.skill),
                        })
                      }
                      className="no-print btn-secondary flex min-h-[36px] shrink-0 items-center gap-1 px-2.5 py-1 text-xs"
                    >
                      <span>Apply</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </motion.div>
              );
            })}
          </div>
        </section>
      </motion.div>

      {/* Most Suitable Live Jobs & Internships For Your Current Skills (Multi-Portal + IG) */}
      {result.matching_jobs && result.matching_jobs.length > 0 && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.18, duration: 0.3 }}
          className="glass-card p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Briefcase className="h-5 w-5 text-cyan-400" aria-hidden="true" />
                <h3 className="text-xl font-bold">Most Suitable Live Jobs &amp; Internships For You</h3>
              </div>
              <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
                Top live openings matching your current skills across Google Jobs, LinkedIn, Naukri.com, Internshala &amp; Instagram.
              </p>
            </div>
            <span
              className="tabular-nums rounded-full border px-3 py-1 text-xs font-semibold"
              style={{ borderColor: "var(--border)", color: "var(--accent)" }}
            >
              Top {result.matching_jobs.length} matched
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {result.matching_jobs.map((job) => {
              const badge = getJobSourceStyle(job.source);
              return (
                <article
                  key={`match-${job.job_id}`}
                  className="flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors hover:border-cyan-400/60"
                  style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h4 className="text-sm font-bold leading-snug">{job.title}</h4>
                      <span
                        className="tabular-nums shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                        style={{
                          background: job.job_match_percent >= 70 ? "rgba(52, 211, 153, 0.18)" : "rgba(34, 211, 238, 0.16)",
                          color: job.job_match_percent >= 70 ? "var(--success)" : "var(--accent)",
                        }}
                      >
                        {job.job_match_percent}% match
                      </span>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs" style={{ color: "var(--muted)" }}>
                      <span>{job.company}</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        {job.location || result.city}
                      </span>
                      <span
                        className="rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{ background: badge.bg, color: badge.color, borderColor: badge.border }}
                      >
                        {badge.label}
                      </span>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {job.salary_text && (
                        <span
                          className="tabular-nums inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{ background: "rgba(52, 211, 153, 0.16)", color: "var(--success)" }}
                        >
                          <IndianRupee className="h-2.5 w-2.5" aria-hidden="true" />
                          {job.salary_text}
                        </span>
                      )}
                      {job.matched_skills.slice(0, 4).map((sk) => (
                        <span
                          key={`rm-${job.job_id}-${sk}`}
                          className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                          style={{ background: "rgba(52, 211, 153, 0.14)", color: "var(--success)" }}
                        >
                          ✓ {sk}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5" style={{ borderColor: "var(--border)" }}>
                    <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                      {job.missing_skills.length > 0 ? `+ learn ${job.missing_skills.slice(0, 2).join(", ")}` : "Ready to apply"}
                    </span>
                    {job.apply_link && (
                      <button
                        type="button"
                        onClick={() =>
                          openGuidedApply({
                            job_id: job.job_id,
                            title: job.title,
                            company: job.company,
                            location: job.location || result.city,
                            apply_link: job.apply_link,
                            salary_text: job.salary_text,
                            match_percent: job.job_match_percent,
                            matched_skills: job.matched_skills,
                            missing_skills: job.missing_skills,
                          })
                        }
                        className="no-print btn-primary inline-flex min-h-[30px] items-center gap-1 px-2.5 py-1 text-[11px] font-semibold"
                      >
                        <span>Confirm &amp; Apply</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </motion.section>
      )}

      {/* Feature 6: Jobs Unlocked After Learning Top Missing Skills */}
      {result.unlock_opportunities && result.unlock_opportunities.length > 0 && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.3 }}
          className="glass-card p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Rocket className="h-5 w-5 text-emerald-400" aria-hidden="true" />
                <h3 className="text-xl font-bold">Jobs You Unlock After Learning Top Missing Skills</h3>
              </div>
              <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
                Real {result.city} &amp; India openings that become strong matches once you learn{" "}
                <strong style={{ color: "var(--text)" }}>
                  {(result.unlocked_target_skills || []).join(", ")}
                </strong>
                .
              </p>
            </div>
            {result.post_skill_match_score && (
              <div
                className="flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-semibold"
                style={{
                  borderColor: "rgba(52, 211, 153, 0.35)",
                  background: "rgba(52, 211, 153, 0.1)",
                  color: "var(--success)",
                }}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="tabular-nums">
                  Readiness Uplift: {result.match_score}% → {result.post_skill_match_score}%
                </span>
              </div>
            )}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {result.unlock_opportunities.slice(0, 6).map((opp) => (
              <article
                key={`unlock-${opp.job_id}`}
                className="flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors hover:border-emerald-400/60"
                style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h4 className="text-sm font-bold leading-snug">{opp.title}</h4>
                    <span
                      className="tabular-nums shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                      style={{ background: "rgba(52, 211, 153, 0.16)", color: "var(--success)" }}
                    >
                      {opp.current_match_percent}% → {opp.after_learning_match_percent}%
                    </span>
                  </div>
                  <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                    {opp.company} · {opp.location || result.city}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {opp.is_new_job && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                        style={{ background: "rgba(34, 211, 238, 0.16)", color: "var(--accent)" }}
                      >
                        <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                        New{opp.posted_date ? ` · ${opp.posted_date}` : ""}
                      </span>
                    )}
                    {opp.deadline_text && (
                      <span
                        className="tabular-nums inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style={{
                          background: opp.is_closing_soon ? "rgba(248, 113, 113, 0.16)" : "rgba(251, 191, 36, 0.16)",
                          color: opp.is_closing_soon ? "var(--danger)" : "var(--warning)",
                        }}
                      >
                        <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                        {opp.deadline_text}
                      </span>
                    )}
                    {opp.salary_text && (
                      <span
                        className="tabular-nums rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style={{ background: "rgba(52, 211, 153, 0.14)", color: "var(--success)" }}
                      >
                        {opp.salary_text}
                      </span>
                    )}
                    {opp.skills_needed_to_unlock.map((sk) => (
                      <span
                        key={`${opp.job_id}-need-${sk}`}
                        className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                        style={{ background: "rgba(251, 191, 36, 0.14)", color: "var(--warning)" }}
                      >
                        Learn: {sk}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5" style={{ borderColor: "var(--border)" }}>
                  <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                    {opp.source === "linkedin"
                      ? "LinkedIn"
                      : opp.source === "naukri"
                        ? "Naukri.com"
                        : opp.source === "internshala"
                          ? "Internshala"
                          : opp.source === "instagram"
                            ? "Instagram Career"
                            : opp.source === "web_scrape"
                              ? "Web (.com)"
                              : "Google Jobs"}
                  </span>
                  {opp.apply_link && (
                    <button
                      type="button"
                      onClick={() =>
                        openGuidedApply({
                          job_id: opp.job_id,
                          title: opp.title,
                          company: opp.company,
                          location: opp.location || result.city,
                          apply_link: opp.apply_link,
                          salary_text: opp.salary_text,
                          match_percent: opp.current_match_percent,
                          matched_skills: result.covered_skills,
                          missing_skills: opp.skills_needed_to_unlock,
                        })
                      }
                      className="no-print btn-secondary inline-flex min-h-[30px] items-center gap-1 px-2.5 py-1 text-[11px] font-semibold"
                    >
                      <span>Apply</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </motion.section>
      )}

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
