"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Building,
  CheckCircle2,
  Database,
  ExternalLink,
  RefreshCw,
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
}

export function ResultsView({
  result,
  roadmap,
  roadmapLoading,
  refreshing,
  onGenerateRoadmap,
  onRefreshLive,
  onBackToForm,
}: ResultsViewProps) {
  const [selectedSkill, setSelectedSkill] = useState<SkillDemandItem | null>(null);

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-6">
      {/* Top Status & Badges */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToForm}
            className="btn-secondary flex min-h-[40px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Edit Profile</span>
          </button>
          <h2 className="text-xl font-bold sm:text-2xl">
            {result.role} · {result.city}
          </h2>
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
            n = <span className="tabular-nums font-semibold">{result.total_postings}</span> postings ·{" "}
            {result.extraction_mode === "gemini" ? "Gemini Flash" : "Deterministic Extractor"}
          </span>
        </div>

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

      {/* Row 1: Match Score Summary (left) + Demand Chart (center/right) */}
      <div className="grid gap-6 lg:grid-cols-12">
        <TiltCard className="p-6 lg:col-span-4">
          <div className="flex flex-col items-center text-center">
            <MatchScoreRing score={result.match_score} />
            <p className="mt-4 text-sm" style={{ color: "var(--muted)" }}>
              Weighted overlap of your{" "}
              <span className="tabular-nums font-semibold" style={{ color: "var(--text)" }}>
                {result.student_skills.length}
              </span>{" "}
              skills against the top-15 employer requirements for{" "}
              <strong style={{ color: "var(--text)" }}>{result.role}</strong>.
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
      </div>

      {/* Row 2: Ranked Missing Skills + Hiring Companies */}
      <div className="grid gap-6 lg:grid-cols-12">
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
                const pct = (item.demand_share * 100).toFixed(1);
                const isHigh = Number(pct) >= 20;
                return (
                  <button
                    key={item.skill}
                    type="button"
                    onClick={() => setSelectedSkill(item)}
                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left transition-colors hover:border-indigo-400"
                    style={{
                      background: "var(--elevated)",
                      borderColor: "var(--border)",
                    }}
                  >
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
                      <span className="text-xs font-medium" style={{ color: "var(--accent)" }}>
                        Evidence →
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="glass-card p-5 sm:p-6 lg:col-span-5">
          <h3 className="text-xl font-bold">Active Hiring Companies</h3>
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Employers observed in the current {result.city} posting sample.
          </p>

          <div className="mt-4 space-y-2.5">
            {result.hiring_companies.map((lead) => (
              <div
                key={lead.company}
                className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3"
                style={{
                  background: "var(--elevated)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                    <Building className="h-3.5 w-3.5 shrink-0 text-indigo-400" aria-hidden="true" />
                    <span className="truncate">{lead.company}</span>
                  </p>
                  <p className="truncate text-xs" style={{ color: "var(--muted)" }}>
                    {lead.sample_title} · {lead.location || result.city}
                  </p>
                </div>
                {lead.apply_link && (
                  <a
                    href={lead.apply_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary flex min-h-[36px] shrink-0 items-center gap-1 px-2.5 py-1 text-xs"
                  >
                    <span>Apply</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Row 3: 30-Day Roadmap Timeline */}
      <RoadmapTimeline
        roadmap={roadmap}
        loading={roadmapLoading}
        onGenerate={onGenerateRoadmap}
      />

      {/* Evidence Drawer (native <dialog>) */}
      <EvidenceDrawer
        skillItem={selectedSkill}
        onClose={() => setSelectedSkill(null)}
      />
    </div>
  );
}
