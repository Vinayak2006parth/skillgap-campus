"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Briefcase,
  Building,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  Globe,
  IndianRupee,
  MapPin,
  RefreshCw,
  Rocket,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { recommendRoles } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getSuggestedSkillsForRole } from "@/lib/skillCatalog";
import { getJobSourceStyle } from "@/lib/sourceBadge";
import type { RecommendRolesResponse, RoleRecommendationItem } from "@/lib/types";
import { MatchScoreRing } from "./MatchScoreRing";
import { SkillInputAutocomplete } from "./SkillInputAutocomplete";
import { TiltCard } from "./TiltCard";

interface RoleFinderViewProps {
  cities: string[];
  branch: string;
  city: string;
  skills: string[];
  onChangeCity: (v: string) => void;
  onChangeSkills: (skills: string[]) => void;
  onSelectRoleForRoadmap: (role: string) => void;
}

export function RoleFinderView({
  cities,
  branch,
  city,
  skills,
  onChangeCity,
  onChangeSkills,
  onSelectRoleForRoadmap,
}: RoleFinderViewProps) {
  const { openGuidedApply } = useAuth();
  const [skillInput, setSkillInput] = useState("");
  const [data, setData] = useState<RecommendRolesResponse | null>(null);
  const [selectedRole, setSelectedRole] = useState<RoleRecommendationItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const findBestRoles = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await recommendRoles({
        city,
        branch,
        skills,
        fetch_live_top: true,
      });
      setData(res);
      setSelectedRole(res.best_role || res.recommendations[0] || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not evaluate role matches.");
    } finally {
      setLoading(false);
    }
  }, [city, branch, skills]);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      if (skills.length > 0) {
        void findBestRoles();
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [findBestRoles, skills.length]);

  const addSkill = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (!skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      onChangeSkills([...skills, clean]);
    }
    setSkillInput("");
  };

  const activeRole = selectedRole || data?.best_role || null;

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-6">
      {/* Header & Skill Input Controls */}
      <div className="glass-card-elevated p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-cyan-400" aria-hidden="true" />
              <h2 className="text-2xl font-bold sm:text-3xl">Best Role &amp; Job Finder</h2>
            </div>
            <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
              Enter your skills—we automatically rank all 15 tech roles and surface matching live job openings in{" "}
              <strong style={{ color: "var(--text)" }}>{city}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Target city for job matching"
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
              onClick={findBestRoles}
              disabled={loading || skills.length === 0}
              className="btn-primary flex min-h-[42px] items-center gap-2 px-4 py-2 text-xs font-semibold sm:text-sm"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>{loading ? "Matching Roles & Jobs..." : "Find Perfect Role"}</span>
            </button>
          </div>
        </div>

        <div className="mt-4">
          <SkillInputAutocomplete
            inputId="finder-skill-input"
            value={skillInput}
            onChangeValue={setSkillInput}
            existingSkills={skills}
            rolePreferredSkills={getSuggestedSkillsForRole(activeRole?.role || "Web Developer")}
            onAddSkill={addSkill}
            placeholder="Add more skills to refine your role match..."
          />

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {skills.length === 0 ? (
              <>
                <span className="text-xs" style={{ color: "var(--warning)" }}>
                  Add at least one skill above to find your best role, or
                </span>
                <button
                  type="button"
                  onClick={() => onChangeSkills(["HTML", "CSS", "JavaScript", "Python"])}
                  className="btn-secondary px-2.5 py-1 text-xs font-semibold"
                >
                  + Add Starter Skills
                </button>
              </>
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
          <div className="skeleton-shimmer h-80 lg:col-span-5" />
          <div className="skeleton-shimmer h-80 lg:col-span-7" />
        </div>
      )}

      {!loading && data && activeRole && (
        <>
          {/* Best Role Hero Card + Matching Live Jobs */}
          <div className="grid gap-6 lg:grid-cols-12">
            <TiltCard className="p-6 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white"
                  style={{ background: "var(--brand-gradient)" }}
                >
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  {activeRole.role === data.best_role?.role ? "#1 Best Fit Role" : "Selected Role Fit"}
                </span>

                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                  style={{
                    background: activeRole.market_backed
                      ? "rgba(52, 211, 153, 0.14)"
                      : "rgba(251, 191, 36, 0.14)",
                    color: activeRole.market_backed ? "var(--success)" : "var(--warning)",
                  }}
                >
                  <Database className="h-3 w-3" aria-hidden="true" />
                  {activeRole.market_backed
                    ? `Based on ${activeRole.total_postings} live jobs`
                    : "Based on skill guide"}
                </span>
              </div>

              <h3 className="mt-3 text-2xl font-bold">{activeRole.role}</h3>

              <div className="mt-4 flex justify-center">
                <MatchScoreRing score={activeRole.match_score} size={164} />
              </div>

              <div className="mt-5 space-y-3 border-t pt-4" style={{ borderColor: "var(--border)" }}>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                    Why You Fit ({activeRole.covered_skills.length} skills matched)
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeRole.covered_skills.length === 0 ? (
                      <span className="text-xs" style={{ color: "var(--muted)" }}>
                        Add skills closely aligned with this track.
                      </span>
                    ) : (
                      activeRole.covered_skills.map((sk) => (
                        <span
                          key={sk}
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium"
                          style={{ background: "rgba(52, 211, 153, 0.15)", color: "var(--success)" }}
                        >
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          {sk}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                {activeRole.quick_win_skills.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                      Quick-Win Skills to Boost Readiness
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {activeRole.quick_win_skills.map((sk) => (
                        <span
                          key={sk}
                          className="rounded-full border px-2.5 py-0.5 text-xs"
                          style={{
                            borderColor: "rgba(251, 191, 36, 0.4)",
                            background: "rgba(251, 191, 36, 0.1)",
                            color: "var(--warning)",
                          }}
                        >
                          + {sk}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onSelectRoleForRoadmap(activeRole.role)}
                className="btn-primary mt-6 flex min-h-[44px] w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold"
              >
                <span>Open Full Market &amp; 30-Day Roadmap</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </TiltCard>

            {/* Matching Job Openings for Active Role */}
            <section className="glass-card p-5 sm:p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xl font-bold">Best Matching Live Jobs · {activeRole.role}</h3>
                  <p className="text-sm" style={{ color: "var(--muted)" }}>
                    Real postings ranked by how many of your current skills already match the job.
                  </p>
                </div>
                <span
                  className="tabular-nums rounded-full px-2.5 py-1 text-xs font-semibold"
                  style={{ background: "rgba(34, 211, 238, 0.14)", color: "var(--accent)" }}
                >
                  {activeRole.matching_jobs.length} matches
                </span>
              </div>

              {activeRole.matching_jobs.length === 0 ? (
                <div
                  className="mt-5 rounded-xl border p-5 text-sm"
                  style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
                >
                  <p className="font-semibold">
                    {activeRole.market_backed
                      ? "None of the sampled postings overlapped directly with your current skills yet."
                      : "Live job openings have not been fetched for this role yet."}
                  </p>
                  <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                    Click &ldquo;Open Full Market &amp; 30-Day Roadmap&rdquo; to scrape live {activeRole.role} jobs in{" "}
                    {city} and build your 4-week study plan.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {activeRole.matching_jobs.map((job, idx) => (
                    <motion.article
                      key={job.job_id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.05, duration: 0.25 }}
                      className="rounded-xl border p-4 transition-colors hover:border-indigo-400/60"
                      style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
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
                                  background: job.is_closing_soon ? "rgba(248, 113, 113, 0.16)" : "rgba(251, 191, 36, 0.16)",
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
                                style={{ background: "rgba(52, 211, 153, 0.16)", color: "var(--success)" }}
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
                              {job.location || city}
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
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className="tabular-nums rounded-full px-2.5 py-0.5 text-xs font-bold"
                            style={{ background: "rgba(52, 211, 153, 0.16)", color: "var(--success)" }}
                          >
                            {job.job_match_percent}% skill overlap
                          </span>
                          {job.apply_link && (
                            <button
                              type="button"
                              onClick={() =>
                                openGuidedApply({
                                  job_id: job.job_id,
                                  title: job.title,
                                  company: job.company,
                                  location: job.location || city,
                                  apply_link: job.apply_link,
                                  salary_text: job.salary_text,
                                  match_percent: job.job_match_percent,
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
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {job.matched_skills.map((sk) => (
                          <span
                            key={`m-${job.job_id}-${sk}`}
                            className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                            style={{ background: "rgba(52, 211, 153, 0.14)", color: "var(--success)" }}
                          >
                            ✓ {sk}
                          </span>
                        ))}
                        {job.missing_skills.slice(0, 3).map((sk) => (
                          <span
                            key={`x-${job.job_id}-${sk}`}
                            className="rounded-full px-2 py-0.5 text-[11px]"
                            style={{ background: "rgba(251, 191, 36, 0.12)", color: "var(--warning)" }}
                          >
                            + learn {sk}
                          </span>
                        ))}
                      </div>
                    </motion.article>
                  ))}
                </div>
              )}

              {activeRole.unlock_opportunities && activeRole.unlock_opportunities.length > 0 && (
                <div className="mt-6 border-t pt-5" style={{ borderColor: "var(--border)" }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Rocket className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                      <h4 className="text-sm font-bold">
                        Jobs Unlocked After Learning Top Gaps
                        {activeRole.post_skill_match_score ? ` (${activeRole.match_score}% → ${activeRole.post_skill_match_score}%)` : ""}
                      </h4>
                    </div>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {activeRole.unlock_opportunities.slice(0, 4).map((opp) => (
                      <div
                        key={`rf-unlock-${opp.job_id}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
                        style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{opp.title}</p>
                          <p className="truncate text-[11px]" style={{ color: "var(--muted)" }}>
                            {opp.company} · Learn: {opp.skills_needed_to_unlock.join(" + ")}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className="tabular-nums rounded-full px-2 py-0.5 text-[11px] font-bold"
                            style={{ background: "rgba(52, 211, 153, 0.16)", color: "var(--success)" }}
                          >
                            {opp.current_match_percent}% → {opp.after_learning_match_percent}%
                          </span>
                          {opp.apply_link && (
                            <a
                              href={opp.apply_link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-secondary inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold"
                            >
                              <span>Open</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Other Top Matching Roles */}
          <section className="glass-card p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Briefcase className="h-5 w-5 text-indigo-400" aria-hidden="true" />
              <h3 className="text-xl font-bold">Top Role Matches Ranked for Your Skills</h3>
            </div>
            <p className="mt-0.5 text-sm" style={{ color: "var(--muted)" }}>
              Click any role below to inspect its matching jobs, or jump straight to its 30-day roadmap.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.recommendations.map((rec, idx) => {
                const isSelected = activeRole.role === rec.role;
                return (
                  <div
                    key={rec.role}
                    onClick={() => setSelectedRole(rec)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedRole(rec);
                      }
                    }}
                    className="interactive-card cursor-pointer rounded-2xl border p-4 text-left"
                    style={{
                      background: "var(--elevated)",
                      borderColor: isSelected ? "var(--accent)" : "var(--border)",
                      boxShadow: isSelected ? "0 0 0 1px var(--accent)" : undefined,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="tabular-nums text-xs font-bold" style={{ color: "var(--muted)" }}>
                        #{idx + 1} Match
                      </span>
                      <span
                        className="tabular-nums rounded-full px-2.5 py-0.5 text-xs font-bold"
                        style={{
                          background: "rgba(99, 102, 241, 0.18)",
                          color: "var(--accent)",
                        }}
                      >
                        {rec.match_score}%
                      </span>
                    </div>

                    <h4 className="mt-1.5 text-base font-bold">{rec.role}</h4>
                    <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                      {rec.covered_skills.length} matched ·{" "}
                      {rec.market_backed ? `${rec.matching_jobs.length} live job matches` : "Skill profile fit"}
                    </p>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-[11px]" style={{ color: "var(--accent)" }}>
                        {isSelected ? "Viewing details above" : "Click to preview"}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectRoleForRoadmap(rec.role);
                        }}
                        className="btn-secondary px-2.5 py-1 text-[11px] font-semibold"
                      >
                        Roadmap →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
