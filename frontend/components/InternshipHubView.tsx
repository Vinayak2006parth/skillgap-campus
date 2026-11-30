"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Building,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  Flame,
  Globe,
  GraduationCap,
  IndianRupee,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { fetchInternshipsHub } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getSuggestedSkillsForRole } from "@/lib/skillCatalog";
import { getJobSourceStyle } from "@/lib/sourceBadge";
import type { InternshipsResponse } from "@/lib/types";
import { MatchScoreRing } from "./MatchScoreRing";
import { SkillInputAutocomplete } from "./SkillInputAutocomplete";
import { TiltCard } from "./TiltCard";

const TRACK_OPTIONS = [
  "Software Engineer Intern",
  "Web Developer Intern",
  "Data Analyst Intern",
  "Python Developer Intern",
];

interface InternshipHubViewProps {
  cities: string[];
  branch: string;
  city: string;
  skills: string[];
  onChangeCity: (v: string) => void;
  onChangeSkills: (skills: string[]) => void;
  onOpenRoadmapForTrack: (trackRole: string) => void;
}

export function InternshipHubView({
  cities,
  branch,
  city,
  skills,
  onChangeCity,
  onChangeSkills,
  onOpenRoadmapForTrack,
}: InternshipHubViewProps) {
  const { openGuidedApply } = useAuth();
  const [year, setYear] = useState<"2nd" | "3rd">("3rd");
  const [track, setTrack] = useState<string>("Software Engineer Intern");
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [stipendOnly, setStipendOnly] = useState(false);
  const [freshFilter, setFreshFilter] = useState<"all" | "new" | "closing">("all");
  const [sortBy, setSortBy] = useState<"priority" | "match" | "stipend">("priority");
  const [skillInput, setSkillInput] = useState("");
  const [report, setReport] = useState<InternshipsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadInternships = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchInternshipsHub({
        year,
        track,
        city,
        branch,
        skills,
        fetch_live: true,
        remote_only: remoteOnly,
      });
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load internship opportunities.");
    } finally {
      setLoading(false);
    }
  }, [year, track, city, branch, skills, remoteOnly]);

  const newCount = useMemo(
    () => (report?.postings || []).filter((p) => p.is_new_job).length,
    [report]
  );
  const closingCount = useMemo(
    () => (report?.postings || []).filter((p) => p.is_closing_soon || Boolean(p.deadline_text)).length,
    [report]
  );

  const filteredPostings = useMemo(() => {
    if (!report) return [];
    let list = report.postings;
    if (stipendOnly) {
      list = list.filter((p) => Boolean(p.salary_text));
    }
    if (freshFilter === "new") {
      list = list.filter((p) => p.is_new_job);
    } else if (freshFilter === "closing") {
      list = list.filter((p) => p.is_closing_soon || Boolean(p.deadline_text));
    }
    if (sortBy === "match") {
      list = [...list].sort((a, b) => b.match_percent - a.match_percent);
    } else if (sortBy === "stipend") {
      list = [...list].sort((a, b) => {
        const aVal = a.salary_max_monthly_inr ?? (a.salary_max_lpa ? (a.salary_max_lpa * 100000) / 12 : 0);
        const bVal = b.salary_max_monthly_inr ?? (b.salary_max_lpa ? (b.salary_max_lpa * 100000) / 12 : 0);
        if (bVal !== aVal) return bVal - aVal;
        return b.match_percent - a.match_percent;
      });
    }
    return list;
  }, [report, stipendOnly, freshFilter, sortBy]);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      void loadInternships();
    });
    return () => cancelAnimationFrame(rafId);
  }, [loadInternships]);

  const addSkill = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (!skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      onChangeSkills([...skills, clean]);
    }
    setSkillInput("");
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-6">
      {/* Header + 2nd/3rd Year Toggle */}
      <div className="glass-card-elevated p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-cyan-400" aria-hidden="true" />
              <h2 className="text-2xl font-bold sm:text-3xl">2nd &amp; 3rd Year Internship Hub</h2>
            </div>
            <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
              Year-calibrated internship readiness, AICTE foundation vs. summer PPO checklists, and verified intern postings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* 2nd Year vs 3rd Year Pill Switcher */}
            <div
              className="inline-flex rounded-2xl border p-1"
              role="tablist"
              aria-label="Select academic year"
              style={{ background: "var(--surface)", borderColor: "var(--border)" }}
            >
              {(["2nd", "3rd"] as const).map((yr) => {
                const active = year === yr;
                return (
                  <button
                    key={yr}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setYear(yr)}
                    className="relative min-h-[38px] cursor-pointer rounded-xl px-4 py-1.5 text-xs font-semibold transition-colors"
                    style={{ color: active ? "#ffffff" : "var(--text)" }}
                  >
                    {active && (
                      <motion.span
                        layoutId="intern-year-pill"
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                        className="absolute inset-0 rounded-xl"
                        style={{ background: "var(--brand-gradient)" }}
                      />
                    )}
                    <span className="relative z-10">
                      {yr === "2nd" ? "2nd Year (Starter)" : "3rd Year (Summer & Job Offer)"}
                    </span>
                  </button>
                );
              })}
            </div>

            <select
              aria-label="Target city for internships"
              value={Array.from(new Set([city, ...cities])).includes(city) ? city : cities[0]}
              onChange={(e) => onChangeCity(e.target.value)}
              className="min-h-[42px] rounded-xl border px-3 text-sm"
              style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
            >
              {Array.from(new Set([city, ...cities])).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={loadInternships}
              disabled={loading}
              className="btn-secondary flex min-h-[42px] items-center gap-1.5 px-3.5 text-xs font-semibold"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Track Pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          {TRACK_OPTIONS.map((opt) => {
            const active = track === opt;
            const summary = report?.track_summaries.find((s) => s.track === opt);
            return (
              <button
                key={opt}
                type="button"
                onClick={() => setTrack(opt)}
                className="flex min-h-[38px] cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all"
                style={
                  active
                    ? {
                        background: "var(--brand-gradient)",
                        borderColor: "transparent",
                        color: "#ffffff",
                      }
                    : {
                        background: "var(--surface)",
                        borderColor: "var(--border)",
                        color: "var(--text)",
                      }
                }
              >
                <span>{opt}</span>
                {summary && (
                  <span
                    className="tabular-nums rounded-full px-1.5 py-0.5 text-[10px]"
                    style={{
                      background: active ? "rgba(255,255,255,0.22)" : "var(--elevated)",
                    }}
                  >
                    {summary.match_score}%
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Quick Skill Editor */}
        <div className="mt-4 border-t pt-4" style={{ borderColor: "var(--border)" }}>
          <SkillInputAutocomplete
            inputId="intern-skill-input"
            value={skillInput}
            onChangeValue={setSkillInput}
            existingSkills={skills}
            rolePreferredSkills={getSuggestedSkillsForRole(track)}
            onAddSkill={addSkill}
            placeholder="Add your current skills (e.g. Python, DSA, React, Git, SQL)..."
          />
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {skills.length === 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs" style={{ color: "var(--warning)" }}>
                  Add your skills above to personalize internship match scores, or
                </span>
                <button
                  type="button"
                  onClick={() => onChangeSkills(["HTML", "CSS", "JavaScript", "Git", "Python"])}
                  className="btn-secondary px-2.5 py-1 text-xs font-semibold"
                >
                  + Add Starter Skills
                </button>
              </div>
            ) : (
              skills.map((sk) => (
                <span
                  key={sk}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-white"
                  style={{ background: "var(--primary)" }}
                >
                  {sk}
                  <button
                    type="button"
                    onClick={() => onChangeSkills(skills.filter((s) => s !== sk))}
                    aria-label={`Remove ${sk}`}
                    className="cursor-pointer rounded-full p-0.5 hover:bg-white/20"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border px-4 py-3 text-sm"
          style={{ borderColor: "var(--danger)", background: "rgba(248, 113, 113, 0.12)" }}
        >
          {error}
        </div>
      )}

      {loading && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="skeleton-shimmer h-96 lg:col-span-5" />
          <div className="skeleton-shimmer h-96 lg:col-span-7" />
        </div>
      )}

      {!loading && report && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Calibrated Year Readiness + Checklist */}
          <div className="space-y-6 lg:col-span-5">
            <TiltCard className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="rounded-full px-3 py-1 text-xs font-semibold"
                  style={{ background: "rgba(99, 102, 241, 0.18)", color: "var(--primary-hover)" }}
                >
                  {report.year_label}
                </span>
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px]"
                  style={{
                    background: report.market_backed
                      ? "rgba(52, 211, 153, 0.14)"
                      : "rgba(251, 191, 36, 0.14)",
                    color: report.market_backed ? "var(--success)" : "var(--warning)",
                  }}
                >
                  <Database className="h-3 w-3" aria-hidden="true" />
                  {report.market_backed ? `${report.total_internships} verified internships` : "Starter skill guide"}
                </span>
              </div>

              <div className="mt-4 flex justify-center">
                <MatchScoreRing score={report.match_score} size={164} />
              </div>

              <p className="mt-4 text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
                {report.guidance_summary}
              </p>

              <div className="mt-4 space-y-3 border-t pt-4" style={{ borderColor: "var(--border)" }}>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                    Covered Skills ({report.covered_skills.length})
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {report.covered_skills.map((sk) => (
                      <span
                        key={sk}
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium"
                        style={{ background: "rgba(52, 211, 153, 0.14)", color: "var(--success)" }}
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>

                {report.missing_skills.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                      Top Gaps to Crack {report.year} Year Internships
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {report.missing_skills.slice(0, 6).map((m) => (
                        <span
                          key={m.skill}
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs"
                          style={{ background: "rgba(248, 113, 113, 0.14)", color: "var(--danger)" }}
                        >
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          {m.skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onOpenRoadmapForTrack(report.track)}
                className="btn-primary mt-5 flex min-h-[44px] w-full items-center justify-center gap-2 px-4 py-2 text-sm font-semibold"
              >
                <span>Build 30-Day Plan for {report.track}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </TiltCard>

            {/* Year-Specific Action Checklist */}
            <section className="glass-card p-5">
              <h3 className="text-base font-bold">
                {report.year === "2nd" ? "2nd Year Starter Playbook" : "3rd Year Summer PPO Playbook"}
              </h3>
              <ul className="mt-3 space-y-2.5">
                {report.starter_checklist.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs leading-relaxed">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Right: Live Verified Internship Listings */}
          <section className="glass-card p-5 sm:p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xl font-bold">
                  Live {report.track} Openings · {remoteOnly ? "Remote / WFH" : report.city}
                </h3>
                <p className="text-sm" style={{ color: "var(--muted)" }}>
                  Screened for paid-training fees with Scrapingdog Google Jobs stipend &amp; work-mode tags.
                </p>
              </div>
              <span
                className="tabular-nums rounded-full px-2.5 py-1 text-xs font-semibold"
                style={{ background: "rgba(34, 211, 238, 0.14)", color: "var(--accent)" }}
              >
                {filteredPostings.length} openings
              </span>
            </div>

            {/* Work-Mode & Stipend Filters */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: "var(--border)" }}>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRemoteOnly((v) => !v)}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all"
                  style={
                    remoteOnly
                      ? { background: "var(--brand-gradient)", borderColor: "transparent", color: "#ffffff" }
                      : { background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }
                  }
                >
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remote / WFH{(report.remote_count ?? 0) > 0 ? ` (${report.remote_count})` : ""}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStipendOnly((v) => !v)}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all"
                  style={
                    stipendOnly
                      ? { background: "rgba(52, 211, 153, 0.2)", borderColor: "var(--success)", color: "var(--success)" }
                      : { background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }
                  }
                >
                  <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Stipend Listed{(report.stipend_count ?? 0) > 0 ? ` (${report.stipend_count})` : ""}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFreshFilter((f) => (f === "new" ? "all" : "new"))}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all"
                  style={
                    freshFilter === "new"
                      ? { background: "rgba(34, 211, 238, 0.2)", borderColor: "var(--accent)", color: "var(--accent)" }
                      : { background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }
                  }
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>New (≤3d){newCount > 0 ? ` (${newCount})` : ""}</span>
                </button>

                {closingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFreshFilter((f) => (f === "closing" ? "all" : "closing"))}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all"
                    style={
                      freshFilter === "closing"
                        ? { background: "rgba(251, 191, 36, 0.2)", borderColor: "var(--warning)", color: "var(--warning)" }
                        : { background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }
                    }
                  >
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Closing Soon ({closingCount})</span>
                  </button>
                )}
              </div>

              <select
                aria-label="Sort internship openings"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as "priority" | "match" | "stipend")}
                className="min-h-[34px] rounded-xl border px-2.5 text-xs font-medium"
                style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
              >
                <option value="priority">Sort: New &amp; Closing First</option>
                <option value="match">Sort: Best Skill Match</option>
                <option value="stipend">Sort: Highest Stipend / Pay</option>
              </select>
            </div>

            {filteredPostings.length === 0 ? (
              <div
                className="mt-5 rounded-xl border p-5 text-sm"
                style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
              >
                No matching postings found for the active filters.{" "}
                {(remoteOnly || stipendOnly || freshFilter !== "all") ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRemoteOnly(false);
                      setStipendOnly(false);
                      setFreshFilter("all");
                    }}
                    className="font-semibold underline"
                    style={{ color: "var(--accent)" }}
                  >
                    Reset filters
                  </button>
                ) : (
                  <>
                    Try switching city to <strong>Jaipur</strong>, <strong>Bengaluru</strong>, or{" "}
                    <strong>India</strong>.
                  </>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {filteredPostings.map((job, idx) => (
                  <motion.article
                    key={job.job_id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.04, duration: 0.24 }}
                    className="rounded-xl border p-4 transition-colors hover:border-indigo-400/60"
                    style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        {job.thumbnail && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={job.thumbnail}
                            alt=""
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                            className="mt-0.5 h-8 w-8 shrink-0 rounded-lg border bg-white object-contain p-0.5"
                            style={{ borderColor: "var(--border)" }}
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h4 className="text-sm font-bold leading-snug">{job.title}</h4>
                            {job.is_new_job && (
                              <span
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                                style={{ background: "rgba(34, 211, 238, 0.18)", color: "var(--accent)" }}
                              >
                                <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                                New{job.posted_date ? ` · ${job.posted_date}` : ""}
                              </span>
                            )}
                            {job.deadline_text && (
                              <span
                                className="tabular-nums inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                style={{
                                  background: job.is_closing_soon ? "rgba(248, 113, 113, 0.18)" : "rgba(251, 191, 36, 0.16)",
                                  color: job.is_closing_soon ? "var(--danger)" : "var(--warning)",
                                }}
                              >
                                <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                                {job.deadline_text}
                              </span>
                            )}
                            {job.salary_text && (
                              <span
                                className="tabular-nums inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                style={{ background: "rgba(52, 211, 153, 0.18)", color: "var(--success)" }}
                              >
                                <IndianRupee className="h-2.5 w-2.5" aria-hidden="true" />
                                {job.salary_text}
                              </span>
                            )}
                            {job.is_remote && (
                              <span
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                style={{ background: "rgba(34, 211, 238, 0.14)", color: "var(--accent)" }}
                              >
                                <Globe className="h-2.5 w-2.5" aria-hidden="true" />
                                Remote
                              </span>
                            )}
                            {job.is_verified_title && (
                              <span
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                style={{ background: "rgba(52, 211, 153, 0.14)", color: "var(--success)" }}
                              >
                                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                                Intern Title
                              </span>
                            )}
                            {job.has_fee_warning && (
                              <span
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                style={{ background: "rgba(248, 113, 113, 0.16)", color: "var(--danger)" }}
                              >
                                <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                                Check Fee Terms
                              </span>
                            )}
                          </div>
                          <div
                            className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                            style={{ color: "var(--muted)" }}
                          >
                            <span className="inline-flex items-center gap-1">
                              <Building className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
                              {job.company}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                              {job.location || report.city}
                            </span>
                            {(() => {
                              const badge = getJobSourceStyle(job.source);
                              return (
                                <span
                                  className="rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
                                  style={{ background: badge.bg, color: badge.color, borderColor: badge.border }}
                                >
                                  {badge.label}
                                </span>
                              );
                            })()}
                            {!job.is_new_job && job.posted_date && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                {job.posted_date}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="tabular-nums rounded-full px-2.5 py-0.5 text-xs font-bold"
                          style={{ background: "rgba(99, 102, 241, 0.18)", color: "var(--accent)" }}
                        >
                          {job.match_percent}% match
                        </span>
                        {job.apply_link && (
                          <button
                            type="button"
                            onClick={() =>
                              openGuidedApply({
                                job_id: job.job_id,
                                title: job.title,
                                company: job.company,
                                location: job.location || report.city,
                                apply_link: job.apply_link,
                                salary_text: job.salary_text,
                                match_percent: job.match_percent,
                                matched_skills: job.matched_skills,
                                missing_skills: job.missing_skills,
                              })
                            }
                            className="btn-primary flex min-h-[34px] items-center gap-1 px-3 py-1 text-xs font-semibold"
                          >
                            <span>Apply</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                        {job.apply_options &&
                          job.apply_options
                            .filter((o) => o.link !== job.apply_link)
                            .slice(0, 2)
                            .map((opt, oi) => (
                              <a
                                key={`${job.job_id}-ap-${oi}`}
                                href={opt.link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium hover:border-cyan-400"
                                style={{
                                  borderColor: "var(--border)",
                                  background: "var(--surface)",
                                  color: "var(--text)",
                                }}
                              >
                                {opt.platform}
                              </a>
                            ))}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {job.matched_skills.map((sk) => (
                        <span
                          key={`im-${job.job_id}-${sk}`}
                          className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                          style={{ background: "rgba(52, 211, 153, 0.14)", color: "var(--success)" }}
                        >
                          ✓ {sk}
                        </span>
                      ))}
                      {job.missing_skills.slice(0, 4).map((sk) => (
                        <span
                          key={`ix-${job.job_id}-${sk}`}
                          className="rounded-full px-2 py-0.5 text-[11px]"
                          style={{ background: "rgba(251, 191, 36, 0.12)", color: "var(--warning)" }}
                        >
                          + {sk}
                        </span>
                      ))}
                    </div>
                  </motion.article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
