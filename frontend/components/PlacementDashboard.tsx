"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  BookOpen,
  Building2,
  CalendarCheck,
  Check,
  CheckCircle2,
  Copy,
  Database,
  FileSpreadsheet,
  Lock,
  Printer,
  RefreshCw,
  Trophy,
  X,
} from "lucide-react";
import { fetchCampusReport, submitConsentedSurvey } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { downloadCampusTpoCsv } from "@/lib/reportExport";
import { getSuggestedSkillsForRole } from "@/lib/skillCatalog";
import type { CampusReportResponse } from "@/lib/types";
import { SkillInputAutocomplete } from "./SkillInputAutocomplete";
import { TiltCard } from "./TiltCard";

interface PlacementDashboardProps {
  roles: string[];
  branches: string[];
  defaultRole: string;
  defaultCity: string;
}

function CountUpPercent({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const duration = 700;
    const start = performance.now();
    const tick = (now: number) => {
      if (reduced) {
        setDisplay(value);
        return;
      }
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Number((value * eased).toFixed(1)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <span className="tabular-nums count-up mt-1 text-2xl font-bold">{display}%</span>;
}

export function PlacementDashboard({
  roles,
  branches,
  defaultRole,
  defaultCity,
}: PlacementDashboardProps) {
  const chartUid = useId().replace(/:/g, "");
  const [branch, setBranch] = useState("ALL");
  const [role, setRole] = useState(defaultRole);
  const [includeSample, setIncludeSample] = useState(true);
  const [report, setReport] = useState<CampusReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scheduledWorkshops, setScheduledWorkshops] = useState<Record<string, boolean>>({});

  // Anonymous consented survey state
  const [surveyBranch, setSurveyBranch] = useState(branches[0] || "CSE");
  const [surveyRole, setSurveyRole] = useState(defaultRole);
  const [surveySkills, setSurveySkills] = useState<string[]>(["HTML", "CSS", "JavaScript"]);
  const [surveySkillInput, setSurveySkillInput] = useState("");
  const [consent, setConsent] = useState(false);
  const [surveyBusy, setSurveyBusy] = useState(false);
  const [surveyMsg, setSurveyMsg] = useState("");
  const [surveyErr, setSurveyErr] = useState("");

  const { user, openAuthModal } = useAuth();
  const isTpo = user?.role === "tpo" && Boolean(user?.college_code);
  const [copiedCode, setCopiedCode] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);

  const loadReport = () => setReloadTick((t) => t + 1);

  useEffect(() => {
    let cancelled = false;
    fetchCampusReport({
      branch,
      role,
      city: defaultCity,
      include_sample: includeSample,
      college_code: isTpo ? user?.college_code : null,
    })
      .then((data) => {
        if (!cancelled) {
          setReport(data);
          setError("");
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load campus report.");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [branch, role, defaultCity, includeSample, reloadTick, isTpo, user?.college_code]);

  const addSurveySkill = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (!surveySkills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSurveySkills([...surveySkills, clean]);
    }
    setSurveySkillInput("");
  };

  const handleSurveySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSurveyErr("");
    setSurveyMsg("");
    if (!consent) {
      setSurveyErr("Please check the consent box before submitting an anonymous profile.");
      return;
    }
    if (surveySkills.length === 0) {
      setSurveyErr("Add at least one skill before submitting.");
      return;
    }
    setSurveyBusy(true);
    try {
      const res = await submitConsentedSurvey({
        branch: surveyBranch,
        target_role: surveyRole,
        skills: surveySkills,
        consent: true,
        college_code: user?.college_code ?? null,
      });
      setSurveyMsg(`Saved anonymously (${res.student_id}). Your profile is now live in the campus report!`);
      setConsent(false);
      loadReport();
    } catch (err) {
      setSurveyErr(err instanceof Error ? err.message : "Survey submission failed.");
    } finally {
      setSurveyBusy(false);
    }
  };

  const chartData = (report?.top_gaps || []).slice(0, 10).map((g) => ({
    skill: g.skill,
    priority: Number((g.workshop_priority * 100).toFixed(1)),
    lackingPct: Number((g.lacking_share * 100).toFixed(1)),
    demandPct: Number((g.demand_share * 100).toFixed(1)),
  }));

  // Rank branches by avg_match_score for the Campus Readiness Leaderboard
  const rankedBranches = useMemo(() => {
    const list = [...(report?.branch_breakdown || [])];
    list.sort((a, b) => b.avg_match_score - a.avg_match_score);
    const rankMap = new Map<string, number>();
    list.forEach((b, i) => rankMap.set(b.branch, i + 1));
    return rankMap;
  }, [report]);

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-6">
      {/* Print-Only TPO Report Header */}
      {report && (
        <div className="hidden border-b pb-4 print:block" style={{ borderColor: "#cbd5e1" }}>
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
            SkillGap Campus · Placement Cell Intelligence Brief
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Campus Readiness Report — {report.role} ({report.city})
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Scope: {report.branch} · {report.total_students} student profiles ({report.real_count} real,{" "}
            {report.sample_count} sample) · Generated {new Date().toLocaleDateString()}
          </p>
        </div>
      )}

      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold sm:text-3xl">Placement Cell Intelligence</h2>
          <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
            Campus-wide skill gaps aggregated by branch — decide which workshops to run this semester.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Target role for campus report"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="min-h-[42px] rounded-xl border px-3 text-sm"
            style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
          >
            {roles.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <label
            className="no-print flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-medium"
            style={{ borderColor: "var(--border)", background: "var(--surface)" }}
          >
            <input
              type="checkbox"
              checked={includeSample}
              onChange={(e) => setIncludeSample(e.target.checked)}
              className="h-4 w-4 accent-indigo-500"
            />
            <span>Include sample data</span>
          </label>

          {report && (
            <div className="no-print flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadCampusTpoCsv(report)}
                className="btn-secondary flex min-h-[42px] items-center gap-1.5 px-3 text-xs font-semibold"
                title="Download Campus TPO CSV report"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>TPO CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-secondary flex min-h-[42px] items-center gap-1.5 px-3 text-xs font-semibold"
                title="Print or Export Placement Cell PDF"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>TPO PDF</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* TPO Separate Portal Banner */}
      <div
        className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm"
        style={{
          background: isTpo ? "rgba(99, 102, 241, 0.12)" : "var(--surface)",
          borderColor: isTpo ? "var(--primary)" : "var(--border)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <Building2 className="h-4 w-4 text-indigo-400" aria-hidden="true" />
          {isTpo ? (
            <div>
              <p className="text-xs font-bold">
                TPO Workspace Active: {user?.college_name || user?.college_code}
                {typeof report?.affiliated_applications === "number" && (
                  <span className="ml-2 font-normal" style={{ color: "var(--muted)" }}>
                    · {report.affiliated_applications} affiliated application(s) logged
                  </span>
                )}
              </p>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                Showing affiliated campus cohort only — normal non-affiliated users remain 100% private.
              </p>
            </div>
          ) : (
            <div>
              <p className="text-xs font-bold">Public Campus Demo Preview</p>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                Sign in as a Placement Officer (TPO) to view private real student data for your university.
              </p>
            </div>
          )}
        </div>

        {isTpo ? (
          <button
            type="button"
            onClick={async () => {
              if (!user?.college_code) return;
              try {
                await navigator.clipboard.writeText(user.college_code);
                setCopiedCode(true);
                setTimeout(() => setCopiedCode(false), 2000);
              } catch {
                // ignore
              }
            }}
            className="btn-secondary flex min-h-[34px] items-center gap-1.5 px-3 py-1 text-xs font-semibold"
          >
            {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>Code: {user?.college_code}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => openAuthModal("tpo", "Access private Placement Cell analytics with your College Code")}
            className="btn-primary flex min-h-[36px] items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Placement Cell (TPO) Sign In</span>
          </button>
        )}
      </div>

      {/* Data Provenance Banner */}
      {report && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm"
          style={{
            background:
              report.real_count > 0 && report.sample_count === 0
                ? "rgba(52, 211, 153, 0.1)"
                : "rgba(251, 191, 36, 0.1)",
            borderColor:
              report.real_count > 0 && report.sample_count === 0
                ? "rgba(52, 211, 153, 0.35)"
                : "rgba(251, 191, 36, 0.35)",
          }}
        >
          <div className="flex items-center gap-2.5">
            {report.is_cached ? (
              <Database className="h-4 w-4 shrink-0 animate-pulse text-amber-400" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-emerald-400" aria-hidden="true" />
            )}
            <span>
              <strong>Cohort Data Source:</strong> {report.data_label}
            </span>
          </div>
          <span className="tabular-nums text-xs" style={{ color: "var(--muted)" }}>
            Real survey rows: {report.real_count} · Sample rows: {report.sample_count}
          </span>
        </div>
      )}

      {/* Branch Filter Tabs with sliding layout pill */}
      <div
        className="inline-flex flex-wrap gap-1.5 rounded-2xl border p-1.5"
        role="tablist"
        aria-label="Filter by branch"
        style={{ background: "var(--surface)", borderColor: "var(--border)" }}
      >
        {["ALL", ...branches].map((b) => {
          const active = branch === b;
          return (
            <button
              key={b}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setBranch(b)}
              className="relative min-h-[38px] cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition-colors"
              style={{ color: active ? "#ffffff" : "var(--text)" }}
            >
              {active && (
                <motion.span
                  layoutId="branch-tab-pill"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  className="absolute inset-0 rounded-full"
                  style={{ background: "var(--brand-gradient)" }}
                />
              )}
              <span className="relative z-10">{b === "ALL" ? "All Branches" : b}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div
          className="flex items-center justify-between rounded-2xl border p-4 text-sm"
          style={{ borderColor: "var(--danger)", background: "rgba(248, 113, 113, 0.1)" }}
        >
          <span>{error}</span>
          <button type="button" onClick={loadReport} className="btn-secondary px-3 py-1.5 text-xs">
            Retry
          </button>
        </div>
      )}

      {loading && (
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="skeleton-shimmer h-36" />
          ))}
        </div>
      )}

      {!loading && report && (
        <>
          {/* Branch Summary TiltCards with Campus Readiness Leaderboard Ranks */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {report.branch_breakdown.map((b) => {
              const rank = rankedBranches.get(b.branch) || 0;
              const healthColor =
                b.avg_match_score >= 50
                  ? "var(--success)"
                  : b.avg_match_score >= 25
                    ? "var(--warning)"
                    : "var(--danger)";
              return (
                <TiltCard key={b.branch} className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                      {b.branch}
                    </p>
                    {rank > 0 && (
                      <span
                        className="tabular-nums inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                        style={
                          rank === 1
                            ? { background: "rgba(52, 211, 153, 0.18)", color: "var(--success)" }
                            : { background: "rgba(99, 102, 241, 0.14)", color: "var(--muted)" }
                        }
                      >
                        {rank === 1 && <Trophy className="h-2.5 w-2.5" aria-hidden="true" />}#{rank}
                      </span>
                    )}
                  </div>
                  <div className="mt-1">
                    <CountUpPercent value={b.avg_match_score} />
                  </div>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    Avg match · {b.student_count} students ({b.real_count} surveys)
                  </p>
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full" style={{ background: "var(--surface)" }}>
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${Math.min(100, Math.max(8, b.avg_match_score))}%`,
                        background: healthColor,
                      }}
                    />
                  </div>
                </TiltCard>
              );
            })}
          </div>

          {/* Chart + Workshops */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="glass-card p-5 sm:p-6 lg:col-span-6">
              <h3 className="text-xl font-bold">Top Campus Skill Gaps</h3>
              <p className="text-sm" style={{ color: "var(--muted)" }}>
                Workshop Priority = (% students lacking skill) × (market demand share). Dashed line marks critical threshold (25).
              </p>

              {chartData.length === 0 ? (
                <p className="mt-6 text-sm" style={{ color: "var(--muted)" }}>
                  No student profiles available for this filter yet. Toggle sample data or submit a
                  consented survey below.
                </p>
              ) : (
                <div
                  className="mt-4 h-[350px] w-full"
                  role="img"
                  aria-label="Campus skill gap priority chart"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} layout="vertical" margin={{ left: 8, right: 18 }}>
                      <defs>
                        <linearGradient id={`${chartUid}-high`} x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#E11D48" />
                          <stop offset="100%" stopColor="#FB7185" />
                        </linearGradient>
                        <linearGradient id={`${chartUid}-med`} x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#D97706" />
                          <stop offset="100%" stopColor="#FBBF24" />
                        </linearGradient>
                        <linearGradient id={`${chartUid}-low`} x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#10B981" />
                          <stop offset="100%" stopColor="#34D399" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                      <XAxis type="number" stroke="var(--muted)" fontSize={12} />
                      <YAxis type="category" dataKey="skill" width={110} stroke="var(--text)" fontSize={12} />
                      <ReferenceLine
                        x={25}
                        stroke="var(--danger)"
                        strokeDasharray="4 4"
                        label={{ value: "Critical (25)", fill: "#F87171", fontSize: 10, position: "top" }}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const d = payload[0].payload;
                          return (
                            <div
                              className="tooltip-enter rounded-xl border px-3 py-2 text-xs shadow-lg"
                              style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
                            >
                              <p className="font-semibold">{d.skill}</p>
                              <p className="tabular-nums mt-1">Priority Score: {d.priority}</p>
                              <p className="tabular-nums" style={{ color: "var(--muted)" }}>
                                Lacking: {d.lackingPct}% · Demand: {d.demandPct}%
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Bar
                        dataKey="priority"
                        radius={[0, 8, 8, 0]}
                        isAnimationActive={true}
                        animationDuration={800}
                      >
                        {chartData.map((entry) => (
                          <Cell
                            key={entry.skill}
                            fill={
                              entry.priority >= 25
                                ? `url(#${chartUid}-high)`
                                : entry.priority >= 12
                                  ? `url(#${chartUid}-med)`
                                  : `url(#${chartUid}-low)`
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="glass-card p-5 sm:p-6 lg:col-span-6">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-cyan-400" aria-hidden="true" />
                <h3 className="text-xl font-bold">Suggested Campus Workshops</h3>
              </div>
              <p className="text-sm" style={{ color: "var(--muted)" }}>
                Ranked by highest ROI for {branch === "ALL" ? "all branches" : branch} targeting{" "}
                {report.role}.
              </p>

              <div className="mt-4 space-y-3">
                {report.workshops.map((w) => {
                  const accentColor =
                    w.priority_score >= 25
                      ? "var(--danger)"
                      : w.priority_score >= 12
                        ? "var(--warning)"
                        : "var(--success)";
                  const isScheduled = Boolean(scheduledWorkshops[w.title]);
                  return (
                    <article
                      key={w.title}
                      className="interactive-card rounded-xl border border-l-4 p-4"
                      style={{
                        background: "var(--elevated)",
                        borderColor: "var(--border)",
                        borderLeftColor: accentColor,
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold">{w.title}</h4>
                          <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
                            {w.suggested_duration} · {w.recommended_format}
                          </p>
                        </div>
                        <span
                          className="tabular-nums shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                          style={{
                            background: "rgba(99, 102, 241, 0.18)",
                            color: "var(--primary-hover)",
                          }}
                        >
                          Score {w.priority_score}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-3 text-xs" style={{ color: "var(--muted)" }}>
                          <span className="tabular-nums">
                            <strong style={{ color: "var(--danger)" }}>{w.lacking_percent}%</strong> lack{" "}
                            {w.target_skill}
                          </span>
                          <span className="tabular-nums">
                            <strong style={{ color: "var(--accent)" }}>{w.demand_percent}%</strong> demand
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setScheduledWorkshops((prev) => ({
                              ...prev,
                              [w.title]: !prev[w.title],
                            }))
                          }
                          className="btn-secondary flex min-h-[32px] items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold"
                          style={
                            isScheduled
                              ? {
                                  borderColor: "var(--success)",
                                  background: "rgba(52, 211, 153, 0.14)",
                                  color: "var(--success)",
                                }
                              : undefined
                          }
                        >
                          {isScheduled ? (
                            <>
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Draft Scheduled</span>
                            </>
                          ) : (
                            <>
                              <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Schedule Workshop</span>
                            </>
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Anonymous Consented Student Survey */}
          <section className="glass-card p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              <h3 className="text-xl font-bold">Anonymous Student Skill Survey</h3>
            </div>
            <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
              Share your skills anonymously to improve your college&apos;s workshop plan. Zero personal details are collected (no names, emails, or phone numbers).
            </p>

            <form onSubmit={handleSurveySubmit} className="mt-4 grid gap-4 md:grid-cols-12">
              <div className="md:col-span-3">
                <label htmlFor="survey-branch" className="block text-xs font-medium uppercase" style={{ color: "var(--muted)" }}>
                  Branch
                </label>
                <select
                  id="survey-branch"
                  value={surveyBranch}
                  onChange={(e) => setSurveyBranch(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border px-3 text-sm"
                  style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                >
                  {branches.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label htmlFor="survey-role" className="block text-xs font-medium uppercase" style={{ color: "var(--muted)" }}>
                  Target Role
                </label>
                <select
                  id="survey-role"
                  value={surveyRole}
                  onChange={(e) => setSurveyRole(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border px-3 text-sm"
                  style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                >
                  {roles.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-6">
                <label htmlFor="survey-skill" className="block text-xs font-medium uppercase" style={{ color: "var(--muted)" }}>
                  Your Skills
                </label>
                <div className="mt-1.5">
                  <SkillInputAutocomplete
                    inputId="survey-skill"
                    value={surveySkillInput}
                    onChangeValue={setSurveySkillInput}
                    existingSkills={surveySkills}
                    rolePreferredSkills={getSuggestedSkillsForRole(surveyRole)}
                    onAddSkill={addSurveySkill}
                    placeholder="Type skill (e.g. React, py, SQL, Docker)..."
                  />
                </div>

                <div className="mt-2.5 flex min-h-[30px] flex-wrap gap-1.5">
                  <AnimatePresence mode="popLayout">
                    {surveySkills.map((sk) => (
                      <motion.span
                        key={sk}
                        layout
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.75 }}
                        transition={{ duration: 0.18 }}
                        className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-white"
                        style={{ background: "var(--primary)" }}
                      >
                        {sk}
                        <button
                          type="button"
                          onClick={() => setSurveySkills(surveySkills.filter((x) => x !== sk))}
                          aria-label={`Remove ${sk}`}
                          className="cursor-pointer rounded-full p-0.5 hover:bg-white/20"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </motion.span>
                    ))}
                  </AnimatePresence>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-12">
                <label className="flex cursor-pointer items-center gap-2.5 text-xs">
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors"
                    style={{
                      background: consent ? "var(--primary)" : "var(--surface)",
                      borderColor: consent ? "var(--primary)" : "var(--border)",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="sr-only"
                    />
                    {consent && <Check className="h-3.5 w-3.5 text-white" aria-hidden="true" />}
                  </span>
                  <span>
                    I consent to anonymously store my branch, target role, and skill list for campus
                    workshop planning.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={surveyBusy}
                  className="btn-primary min-h-[44px] px-5 py-2 text-sm font-semibold"
                >
                  {surveyBusy ? "Saving..." : "Submit Anonymous Profile"}
                </button>
              </div>
            </form>

            {surveyErr && (
              <p className="mt-3 text-xs" style={{ color: "var(--danger)" }}>
                {surveyErr}
              </p>
            )}
            <AnimatePresence>
              {surveyMsg && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.92, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ type: "spring", stiffness: 320, damping: 22 }}
                  className="mt-3 inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium"
                  style={{
                    background: "rgba(52, 211, 153, 0.12)",
                    borderColor: "rgba(52, 211, 153, 0.35)",
                    color: "var(--success)",
                  }}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{surveyMsg}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </>
      )}
    </div>
  );
}
