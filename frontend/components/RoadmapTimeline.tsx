"use client";

import { Calendar, CheckCircle2, ExternalLink, Sparkles } from "lucide-react";
import type { RoadmapResponse } from "@/lib/types";

interface RoadmapTimelineProps {
  roadmap: RoadmapResponse | null;
  loading: boolean;
  onGenerate: () => void;
}

export function RoadmapTimeline({ roadmap, loading, onGenerate }: RoadmapTimelineProps) {
  return (
    <section className="glass-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xl font-bold">30-Day Learning Roadmap</h3>
            {roadmap && (
              <span
                className="rounded-full px-2.5 py-0.5 text-xs font-medium"
                style={{
                  background: roadmap.is_cached
                    ? "rgba(34, 211, 238, 0.14)"
                    : "rgba(52, 211, 153, 0.14)",
                  color: roadmap.is_cached ? "var(--accent)" : "var(--success)",
                }}
              >
                {roadmap.is_cached ? "Cached links" : "Live Scrapingdog links"}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm" style={{ color: "var(--muted)" }}>
            4-week action plan built strictly from verified Scrapingdog Google Search links.
          </p>
        </div>

        <button
          type="button"
          onClick={onGenerate}
          disabled={loading}
          className="btn-secondary flex min-h-[44px] items-center gap-2 px-4 py-2 text-sm font-medium"
        >
          <Sparkles className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <span>{loading ? "Building Roadmap..." : roadmap ? "Refresh Roadmap" : "Generate 30-Day Plan"}</span>
        </button>
      </div>

      {loading && (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((w) => (
            <div key={w} className="skeleton-shimmer h-44 w-full" />
          ))}
        </div>
      )}

      {!loading && roadmap && (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {roadmap.weeks.map((week) => (
            <article
              key={week.week}
              className="interactive-card rounded-2xl border p-5"
              style={{
                background: "var(--elevated)",
                borderColor: "var(--border)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                  style={{
                    background: "rgba(99, 102, 241, 0.18)",
                    color: "var(--primary-hover)",
                  }}
                >
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  Week {week.week}
                </span>
                <span className="text-sm font-bold" style={{ color: "var(--accent)" }}>
                  {week.focus_skill}
                </span>
              </div>

              <p className="mt-3 text-sm" style={{ color: "var(--muted)" }}>
                {week.summary}
              </p>

              <ul className="mt-3 space-y-2">
                {week.tasks.map((task, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-sm">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                      aria-hidden="true"
                    />
                    <span>{task}</span>
                  </li>
                ))}
              </ul>

              {week.resources.length > 0 && (
                <div className="mt-4 space-y-2 border-t pt-3" style={{ borderColor: "var(--border)" }}>
                  <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                    Verified Free Resources
                  </p>
                  {week.resources.map((res) => (
                    <a
                      key={res.url}
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-xl border p-2.5 transition-colors hover:border-indigo-400"
                      style={{
                        background: "var(--surface)",
                        borderColor: "var(--border)",
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold leading-snug" style={{ color: "var(--accent)" }}>
                          {res.title}
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--muted)" }} aria-hidden="true" />
                      </div>
                      {res.snippet && (
                        <p className="mt-1 line-clamp-2 text-[11px]" style={{ color: "var(--muted)" }}>
                          {res.snippet}
                        </p>
                      )}
                    </a>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
