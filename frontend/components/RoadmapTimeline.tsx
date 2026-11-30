"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Calendar, CheckCircle2, ExternalLink, Lock, PlayCircle, Rocket, Sparkles, Trophy, Video } from "lucide-react";
import { fetchVideosForSkills } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { RoadmapResponse, SkillVideosGroup } from "@/lib/types";

interface RoadmapTimelineProps {
  roadmap: RoadmapResponse | null;
  loading: boolean;
  onGenerate: () => void;
}

function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return "resource";
  }
}

export function RoadmapTimeline({ roadmap, loading, onGenerate }: RoadmapTimelineProps) {
  const { user, requireAuth } = useAuth();
  const storageKey = roadmap ? `sgc-roadmap-done:${roadmap.role}:${roadmap.city}` : "";
  const [checkedTasks, setCheckedTasks] = useState<Record<string, boolean>>({});
  const [videoGroups, setVideoGroups] = useState<SkillVideosGroup[]>([]);
  const [videosLoading, setVideosLoading] = useState(false);

  const loadCuratedVideos = useCallback(async () => {
    if (!roadmap || roadmap.weeks.length === 0) return;
    setVideosLoading(true);
    try {
      const skills = roadmap.weeks.map((w) => w.focus_skill);
      const res = await fetchVideosForSkills({ skills });
      setVideoGroups(res.groups || []);
    } catch {
      setVideoGroups([]);
    } finally {
      setVideosLoading(false);
    }
  }, [roadmap]);

  useEffect(() => {
    if (!user || !roadmap || roadmap.weeks.length === 0) return;
    const rafId = requestAnimationFrame(() => {
      void loadCuratedVideos();
    });
    return () => cancelAnimationFrame(rafId);
  }, [user, roadmap, loadCuratedVideos]);

  useEffect(() => {
    if (!storageKey) return;
    const rafId = requestAnimationFrame(() => {
      try {
        const raw = localStorage.getItem(storageKey);
        setCheckedTasks(raw ? (JSON.parse(raw) as Record<string, boolean>) : {});
      } catch {
        setCheckedTasks({});
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [storageKey]);

  const toggleTask = (taskKey: string) => {
    setCheckedTasks((prev) => {
      const next = { ...prev, [taskKey]: !prev[taskKey] };
      if (storageKey) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // ignore storage quota
        }
      }
      return next;
    });
  };

  const { totalTasks, completedTasks } = useMemo(() => {
    if (!roadmap) return { totalTasks: 0, completedTasks: 0 };
    let total = 0;
    let done = 0;
    for (const w of roadmap.weeks) {
      w.tasks.forEach((_, idx) => {
        total += 1;
        if (checkedTasks[`w${w.week}-t${idx}`]) done += 1;
      });
    }
    return { totalTasks: total, completedTasks: done };
  }, [roadmap, checkedTasks]);

  const progressPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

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
            4-week action plan built strictly from verified Scrapingdog Google Search links. Check off tasks to track progress.
          </p>
        </div>

        <button
          type="button"
          onClick={onGenerate}
          disabled={loading}
          className="no-print btn-secondary flex min-h-[44px] items-center gap-2 px-4 py-2 text-sm font-medium"
        >
          {!user ? (
            <Lock className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          )}
          <span>
            {loading
              ? "Building Roadmap..."
              : !user
                ? "Sign In to Unlock Roadmap"
                : roadmap
                  ? "Refresh Roadmap"
                  : "Generate 30-Day Plan"}
          </span>
        </button>
      </div>

      {!user && !loading && !roadmap && (
        <div
          className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
          style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
        >
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold">Login required for Personalized Roadmap &amp; Learning Videos</p>
              <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
                Sign in with your Supabase account to unlock your 4-week study roadmap and curated video lessons.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGenerate}
            className="btn-primary shrink-0 px-4 py-2 text-xs font-semibold"
          >
            Login to Unlock
          </button>
        </div>
      )}

      {/* Interactive completion bar */}
      {!loading && roadmap && totalTasks > 0 && (
        <div
          className="mt-4 rounded-xl border px-4 py-3"
          style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">Your 30-Day Execution Progress</span>
            <span className="tabular-nums font-bold" style={{ color: "var(--accent)" }}>
              {completedTasks} / {totalTasks} tasks ({progressPct}%)
            </span>
          </div>
          <div className="progress-bar mt-2">
            <div style={{ width: `${Math.max(2, progressPct)}%` }} />
          </div>
        </div>
      )}

      {loading && (
        <div className="mt-5 space-y-4">
          {[1, 2, 3, 4].map((w) => (
            <div key={w} className="skeleton-shimmer h-44 w-full" />
          ))}
        </div>
      )}

      {!loading && roadmap && (
        <div className="mt-6 space-y-5">
          {roadmap.weeks.map((week, weekIdx) => (
            <motion.div
              key={week.week}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: weekIdx * 0.12, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="timeline-connector"
            >
              <article
                className="interactive-card rounded-2xl border p-5"
                style={{
                  background: "var(--elevated)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="tabular-nums flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white shadow-md"
                      style={{ background: "var(--brand-gradient)" }}
                    >
                      W{week.week}
                    </span>
                    <div>
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: "var(--muted)" }}
                      >
                        <Calendar className="h-3 w-3" aria-hidden="true" />
                        Week {week.week} of {roadmap.weeks.length}
                      </span>
                      <h4 className="text-base font-bold" style={{ color: "var(--accent)" }}>
                        Focus: {week.focus_skill}
                      </h4>
                    </div>
                  </div>
                </div>

                <p className="mt-3 text-sm" style={{ color: "var(--muted)" }}>
                  {week.summary}
                </p>

                <ul className="mt-3.5 space-y-2">
                  {week.tasks.map((task, idx) => {
                    const taskKey = `w${week.week}-t${idx}`;
                    const isDone = Boolean(checkedTasks[taskKey]);
                    return (
                      <motion.li
                        key={taskKey}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: weekIdx * 0.1 + idx * 0.05, duration: 0.25 }}
                      >
                        <button
                          type="button"
                          onClick={() => toggleTask(taskKey)}
                          className="flex w-full cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2 text-left text-sm transition-colors hover:border-indigo-400/60"
                          style={{
                            background: isDone ? "rgba(52, 211, 153, 0.08)" : "var(--surface)",
                            borderColor: isDone ? "rgba(52, 211, 153, 0.35)" : "var(--border)",
                          }}
                        >
                          <CheckCircle2
                            className={`mt-0.5 h-4 w-4 shrink-0 transition-transform ${
                              isDone ? "scale-110 text-emerald-400" : "text-slate-400 opacity-65"
                            }`}
                            aria-hidden="true"
                          />
                          <span className={isDone ? "line-through opacity-75" : ""}>{task}</span>
                        </button>
                      </motion.li>
                    );
                  })}
                </ul>

                {week.resources.length > 0 && (
                  <div className="mt-4 border-t pt-3.5" style={{ borderColor: "var(--border)" }}>
                    <p
                      className="mb-2 text-xs font-semibold uppercase tracking-wider"
                      style={{ color: "var(--muted)" }}
                    >
                      Verified Free Resources
                    </p>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {week.resources.map((res) => {
                        const domain = extractDomain(res.url);
                        return (
                          <a
                            key={res.url}
                            href={res.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group block rounded-xl border p-3 transition-all hover:-translate-y-0.5 hover:border-cyan-400/60"
                            style={{
                              background: "var(--surface)",
                              borderColor: "var(--border)",
                            }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <span
                                  className="mb-1 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[10px] font-semibold"
                                  style={{
                                    background: "rgba(99, 102, 241, 0.14)",
                                    color: "var(--primary-hover)",
                                  }}
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=16`}
                                    alt=""
                                    width={12}
                                    height={12}
                                    className="rounded-xs"
                                  />
                                  <span className="truncate">{domain}</span>
                                </span>
                                <span
                                  className="block text-xs font-semibold leading-snug"
                                  style={{ color: "var(--accent)" }}
                                >
                                  {res.title}
                                </span>
                              </div>
                              <ExternalLink
                                className="h-3.5 w-3.5 shrink-0 transition-colors group-hover:text-cyan-400"
                                style={{ color: "var(--muted)" }}
                                aria-hidden="true"
                              />
                            </div>
                            {res.snippet && (
                              <p
                                className="mt-1.5 line-clamp-2 border-l-2 pl-2 text-[11px] italic"
                                style={{ color: "var(--muted)", borderColor: "var(--border)" }}
                              >
                                {res.snippet}
                              </p>
                            )}
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Curated Free YouTube Videos (Unlocked after Sign In) */}
                <div className="mt-4 border-t pt-3.5" style={{ borderColor: "var(--border)" }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p
                      className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
                      style={{ color: "var(--muted)" }}
                    >
                      <Video className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                      <span>Video Tutorials · {week.focus_skill}</span>
                    </p>
                    {!user && (
                      <button
                        type="button"
                        onClick={() =>
                          requireAuth(
                            `Sign in once to unlock curated YouTube video lessons for ${week.focus_skill}`,
                            () => void loadCuratedVideos()
                          )
                        }
                        className="btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold"
                        style={{ borderColor: "rgba(34, 211, 238, 0.4)", color: "var(--accent)" }}
                      >
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>Watch Free Videos (Sign In)</span>
                      </button>
                    )}
                  </div>

                  {user && videosLoading && videoGroups.length === 0 && (
                    <div className="skeleton-shimmer mt-2 h-16" />
                  )}

                  {user && (() => {
                    const grp = videoGroups.find((g) => g.skill.toLowerCase() === week.focus_skill.toLowerCase());
                    if (!grp || grp.videos.length === 0) {
                      return !videosLoading ? (
                        <button
                          type="button"
                          onClick={() => void loadCuratedVideos()}
                          className="btn-secondary mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                        >
                          <PlayCircle className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                          <span>Load Curated YouTube Videos</span>
                        </button>
                      ) : null;
                    }
                    return (
                      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                        {grp.videos.slice(0, 2).map((vid) => (
                          <a
                            key={vid.url}
                            href={vid.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-3 rounded-xl border p-2.5 transition-colors hover:border-red-400/60"
                            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                          >
                            {vid.thumbnail ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={vid.thumbnail}
                                alt=""
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="h-12 w-20 shrink-0 rounded-lg object-cover"
                              />
                            ) : (
                              <span className="flex h-12 w-20 shrink-0 items-center justify-center rounded-lg bg-red-500/15 text-red-400">
                                <PlayCircle className="h-5 w-5" aria-hidden="true" />
                              </span>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="line-clamp-2 text-xs font-semibold leading-snug">{vid.title}</p>
                              <p className="mt-0.5 truncate text-[10px]" style={{ color: "var(--muted)" }}>
                                {vid.channel}
                                {vid.duration ? ` · ${vid.duration}` : ""}
                                {vid.views ? ` · ${vid.views}` : ""}
                              </p>
                            </div>
                          </a>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </article>
            </motion.div>
          ))}

          {/* Timeline Completion Badge */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.45, duration: 0.35 }}
            className="glass-card-success flex flex-wrap items-center justify-between gap-3 px-5 py-4"
          >
            <div className="flex items-center gap-3">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-full text-white"
                style={{ background: "var(--brand-gradient)" }}
              >
                {progressPct === 100 ? (
                  <Trophy className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Rocket className="h-5 w-5" aria-hidden="true" />
                )}
              </span>
              <div>
                <p className="text-sm font-bold">
                  {progressPct === 100
                    ? "Roadmap Complete — You Are Interview Ready!"
                    : "4-Week Job-Ready Roadmap Mapped!"}
                </p>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  Every link above is grounded in live Scrapingdog search results for {roadmap.role}.
                </p>
              </div>
            </div>
            <span
              className="tabular-nums rounded-full px-3 py-1 text-xs font-semibold"
              style={{ background: "rgba(52, 211, 153, 0.18)", color: "var(--success)" }}
            >
              {completedTasks}/{totalTasks} Done
            </span>
          </motion.div>
        </div>
      )}
    </section>
  );
}
