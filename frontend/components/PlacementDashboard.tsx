"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Award, BookOpen, CheckCircle2, Plus, Users, X } from "lucide-react";
import { fetchCampusReport, submitConsentedSurvey } from "@/lib/api";
import type { CampusReportResponse } from "@/lib/types";
import { TiltCard } from "./TiltCard";

interface PlacementDashboardProps {
  roles: string[];
  branches: string[];
  defaultRole: string;
  defaultCity: string;
}

export function PlacementDashboard({
  roles,
  branches,
  defaultRole,
  defaultCity,
}: PlacementDashboardProps) {
  const [branch, setBranch] = useState("ALL");
  const [role, setRole] = useState(defaultRole);
  const [includeSample, setIncludeSample] = useState(true);
  const [report, setReport] = useState<CampusReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Anonymous consented survey state
  const [surveyBranch, setSurveyBranch] = useState(branches[0] || "CSE");
  const [surveyRole, setSurveyRole] = useState(defaultRole);
  const [surveySkills, setSurveySkills] = useState<string[]>(["HTML", "CSS", "JavaScript"]);
  const [surveySkillInput, setSurveySkillInput] = useState("");
  const [consent, setConsent] = useState(false);
  const [surveyBusy, setSurveyBusy] = useState(false);
  const [surveyMsg, setSurveyMsg] = useState("");
  const [surveyErr, setSurveyErr] = useState("");

  const [reloadTick, setReloadTick] = useState(0);

  const loadReport = () => setReloadTick((t) => t + 1);

  useEffect(() => {
    let cancelled = false;
    fetchCampusReport({
      branch,
      role,
      city: defaultCity,
      include_sample: includeSample,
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
  }, [branch, role, defaultCity, includeSample, reloadTick]);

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
      });
      setSurveyMsg(`Saved anonymous profile (${res.student_id}, is_sample=false). Dashboard updated!`);
      setConsent(false);
      await loadReport();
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

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-6">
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

          <label className="flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-medium" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
            <input
              type="checkbox"
              checked={includeSample}
              onChange={(e) => setIncludeSample(e.target.checked)}
              className="h-4 w-4 accent-indigo-500"
            />
            <span>Include sample data</span>
          </label>
        </div>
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
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Cohort Data Source:</strong> {report.data_label}
            </span>
          </div>
          <span className="tabular-nums text-xs" style={{ color: "var(--muted)" }}>
            Real survey rows: {report.real_count} · Sample rows: {report.sample_count}
          </span>
        </div>
      )}

      {/* Branch Filter Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter by branch">
        {["ALL", ...branches].map((b) => {
          const active = branch === b;
          return (
            <button
              key={b}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setBranch(b)}
              className="min-h-[40px] cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition-colors"
              style={
                active
                  ? { background: "var(--brand-gradient)", color: "#ffffff" }
                  : { background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)" }
              }
            >
              {b === "ALL" ? "All Branches" : b}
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
          {/* Branch Summary TiltCards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {report.branch_breakdown.map((b) => (
              <TiltCard key={b.branch} className="p-4">
                <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                  {b.branch}
                </p>
                <p className="tabular-nums mt-1 text-2xl font-bold">{b.avg_match_score}%</p>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  Avg match · n={b.student_count} ({b.real_count} real)
                </p>
              </TiltCard>
            ))}
          </div>

          {/* Chart + Workshops */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="glass-card p-5 sm:p-6 lg:col-span-6">
              <h3 className="text-xl font-bold">Top Campus Skill Gaps</h3>
              <p className="text-sm" style={{ color: "var(--muted)" }}>
                Workshop Priority = (% students lacking skill) × (market demand share).
              </p>

              {chartData.length === 0 ? (
                <p className="mt-6 text-sm" style={{ color: "var(--muted)" }}>
                  No student profiles available for this filter yet. Toggle sample data or submit a
                  consented survey below.
                </p>
              ) : (
                <div
                  className="mt-4 h-[340px] w-full"
                  role="img"
                  aria-label="Campus skill gap priority chart"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} layout="vertical" margin={{ left: 8, right: 18 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                      <XAxis type="number" stroke="var(--muted)" fontSize={12} />
                      <YAxis type="category" dataKey="skill" width={110} stroke="var(--text)" fontSize={12} />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const d = payload[0].payload;
                          return (
                            <div
                              className="rounded-xl border px-3 py-2 text-xs shadow-lg"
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
                      <Bar dataKey="priority" radius={[0, 8, 8, 0]}>
                        {chartData.map((entry) => (
                          <Cell
                            key={entry.skill}
                            fill={entry.priority >= 25 ? "#F87171" : entry.priority >= 12 ? "#FBBF24" : "#34D399"}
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
                {report.workshops.map((w) => (
                  <article
                    key={w.title}
                    className="interactive-card rounded-xl border p-4"
                    style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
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
                    <div className="mt-2.5 flex flex-wrap gap-3 text-xs" style={{ color: "var(--muted)" }}>
                      <span className="tabular-nums">
                        <strong style={{ color: "var(--danger)" }}>{w.lacking_percent}%</strong> of students lack{" "}
                        {w.target_skill}
                      </span>
                      <span className="tabular-nums">
                        <strong style={{ color: "var(--accent)" }}>{w.demand_percent}%</strong> employer demand
                      </span>
                    </div>
                  </article>
                ))}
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
              Contribute real campus skill profiles (<code className="tabular-nums">is_sample=false</code>).
              Zero PII is collected—no names, emails, or phone numbers.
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
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="survey-skill"
                    type="text"
                    value={surveySkillInput}
                    onChange={(e) => setSurveySkillInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addSurveySkill(surveySkillInput);
                      }
                    }}
                    placeholder="Add skill (e.g. React, SQL)"
                    className="min-h-[44px] flex-1 rounded-xl border px-3 text-sm"
                    style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                  />
                  <button
                    type="button"
                    onClick={() => addSurveySkill(surveySkillInput)}
                    className="btn-secondary flex min-h-[44px] items-center gap-1 px-3 text-sm"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add
                  </button>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {surveySkills.map((sk) => (
                    <span
                      key={sk}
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
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-12">
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="h-4 w-4 accent-indigo-500"
                  />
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
            {surveyMsg && (
              <p className="mt-3 flex items-center gap-1.5 text-xs" style={{ color: "var(--success)" }}>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {surveyMsg}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
