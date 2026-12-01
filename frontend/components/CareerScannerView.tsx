"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  IndianRupee,
  Link2,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { scanCareerSource } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { CareerScanResponse } from "@/lib/types";

function InstagramBadgeIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

interface CareerScannerViewProps {
  role: string;
  city: string;
  skills: string[];
}

type ScanMode = "auto" | "web_url" | "instagram_search" | "instagram";

const PORTAL_PRESETS = [
  {
    label: "Naukri.com Live",
    url: (role: string, city: string) => {
      const r = role.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const c = city.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      return `https://www.naukri.com/${r}-jobs-in-${c}`;
    },
    dynamic: true,
  },
  {
    label: "Internshala.com Live",
    url: () => "https://internshala.com/internships/web-development-internship/",
    dynamic: false,
  },
  {
    label: "Unstop.com Jobs",
    url: () => "https://unstop.com/jobs?searchTerm=developer",
    dynamic: true,
  },
  {
    label: "RemoteOK (.com)",
    url: () => "https://remoteok.com/remote-dev-jobs",
    dynamic: false,
  },
  {
    label: "Razorpay Careers (Greenhouse)",
    url: () => "https://boards.greenhouse.io/razorpaysoftwareprivatelimited",
    dynamic: false,
  },
  {
    label: "Swiggy Careers",
    url: () => "Swiggy",
    dynamic: false,
  },
];

const INSTAGRAM_ID_PRESETS = [
  { label: "@tech_jobs.hub", handle: "tech_jobs.hub" },
  { label: "@career_junction_", handle: "career_junction_" },
  { label: "@internshala", handle: "internshala" },
  { label: "@tcsglobal", handle: "tcsglobal" },
];

const IG_SEARCH_PRESETS = [
  "Web Developer fresher",
  "Software Engineer intern",
  "Python Developer hiring",
  "Data Analyst offcampus",
];

export function CareerScannerView({ role, city, skills }: CareerScannerViewProps) {
  const { user, openGuidedApply } = useAuth();
  const [mode, setMode] = useState<ScanMode>("auto");
  const [target, setTarget] = useState(
    () => `https://www.naukri.com/${role.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-jobs-in-${city.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
  );
  const [dynamicRender, setDynamicRender] = useState(true);
  const [sourceFilter, setSourceFilter] = useState<"all" | "naukri" | "internshala" | "instagram">("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CareerScanResponse | null>(null);

  const runScan = useCallback(
    async (
      nextMode: ScanMode,
      nextTarget: string,
      dyn: boolean,
      forceRefresh = false
    ) => {
      const clean = nextTarget.trim() || "auto";
      setBusy(true);
      setError("");
      setSourceFilter("all");
      try {
        const res = await scanCareerSource({
          mode: nextMode,
          target: clean,
          role_hint: role,
          city_hint: city,
          skills,
          dynamic_render: dyn,
          force_refresh: forceRefresh,
        });
        setResult(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not scan that source right now.");
      } finally {
        setBusy(false);
      }
    },
    [role, city, skills]
  );

  // Auto-fetch suitable Naukri + Internshala + Instagram jobs immediately when opening this tab
  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      void runScan("auto", role, true, false);
    });
    return () => cancelAnimationFrame(rafId);
  }, [runScan, role]);

  const filteredOpportunities = useMemo(() => {
    const opps = result?.opportunities || [];
    if (sourceFilter === "all") return opps;
    return opps.filter((o) => o.source.toLowerCase().includes(sourceFilter));
  }, [result, sourceFilter]);

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-6">
      <div className="glass-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold"
              style={{
                borderColor: "rgba(34, 211, 238, 0.35)",
                background: "rgba(34, 211, 238, 0.1)",
                color: "var(--accent)",
              }}
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Powered by Scrapingdog /scrape + /instagram/profile + /instagram/posts + /google
            </span>
            <h2 className="mt-2 text-2xl font-bold sm:text-3xl">
              Live Career Page &amp; Instagram Job Scanner
            </h2>
            <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
              Automatically matches suitable jobs &amp; internships from <strong>Naukri.com, Internshala.com &amp; Instagram</strong> for <strong>{role} ({city})</strong>—or scan any custom <code>.com</code> career URL or <code>@handle</code>.
            </p>
          </div>

          <div
            className="inline-flex flex-wrap rounded-2xl border p-1"
            style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
          >
            <button
              type="button"
              onClick={() => {
                setMode("auto");
                void runScan("auto", role, true, false);
              }}
              className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-all"
              style={
                mode === "auto"
                  ? { background: "var(--brand-gradient)", color: "#ffffff" }
                  : { color: "var(--muted)" }
              }
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Suitable Mix</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("web_url");
                setTarget(PORTAL_PRESETS[0].url(role, city));
                setDynamicRender(true);
              }}
              className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-all"
              style={
                mode === "web_url"
                  ? { background: "var(--brand-gradient)", color: "#ffffff" }
                  : { color: "var(--muted)" }
              }
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>.com Job Sites</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("instagram_search");
                setTarget(`${role} fresher`);
              }}
              className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-all"
              style={
                mode === "instagram_search"
                  ? { background: "var(--brand-gradient)", color: "#ffffff" }
                  : { color: "var(--muted)" }
              }
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Find IG IDs</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("instagram");
                setTarget("tech_jobs.hub");
              }}
              className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-all"
              style={
                mode === "instagram"
                  ? { background: "var(--brand-gradient)", color: "#ffffff" }
                  : { color: "var(--muted)" }
              }
            >
              <InstagramBadgeIcon className="h-3.5 w-3.5" />
              <span>Scan IG @handle</span>
            </button>
          </div>
        </div>

        {/* Controls / Presets */}
        {mode === "auto" ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "All (.com + IG)" },
                  { id: "naukri", label: "Naukri.com" },
                  { id: "internshala", label: "Internshala" },
                  { id: "instagram", label: "Instagram" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSourceFilter(f.id)}
                  className="cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
                  style={
                    sourceFilter === f.id
                      ? { background: "var(--primary)", borderColor: "var(--primary)", color: "#ffffff" }
                      : { background: "var(--elevated)", borderColor: "var(--border)", color: "var(--muted)" }
                  }
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void runScan("auto", role, true, true)}
              className="btn-secondary flex min-h-[36px] items-center gap-1.5 px-3 text-xs font-semibold"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>{busy ? "Fetching Live..." : "Refresh Live Mix"}</span>
            </button>
          </div>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
                Quick Presets:
              </span>
              {mode === "web_url" &&
                PORTAL_PRESETS.map((p) => {
                  const presetUrl = p.url(role, city);
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setTarget(presetUrl);
                        setDynamicRender(p.dynamic);
                        void runScan("web_url", presetUrl, p.dynamic);
                      }}
                      className="btn-secondary px-3 py-1.5 text-xs font-semibold"
                    >
                      {p.label}
                    </button>
                  );
                })}

              {mode === "instagram_search" &&
                IG_SEARCH_PRESETS.map((kw) => (
                  <button
                    key={kw}
                    type="button"
                    onClick={() => {
                      setTarget(kw);
                      void runScan("instagram_search", kw, false);
                    }}
                    className="btn-secondary px-3 py-1.5 text-xs font-semibold"
                  >
                    {kw}
                  </button>
                ))}

              {mode === "instagram" &&
                INSTAGRAM_ID_PRESETS.map((ig) => (
                  <button
                    key={ig.handle}
                    type="button"
                    onClick={() => {
                      setTarget(ig.handle);
                      void runScan("instagram", ig.handle, false);
                    }}
                    className="btn-secondary px-3 py-1.5 text-xs font-semibold"
                  >
                    {ig.label}
                  </button>
                ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runScan(mode, target, dynamicRender);
              }}
              className="mt-4 flex flex-wrap items-center gap-2.5"
            >
              <div className="relative min-w-[260px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 opacity-60" aria-hidden="true" />
                <input
                  type="text"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  placeholder={
                    mode === "instagram"
                      ? "Enter @handle or https://instagram.com/..."
                      : mode === "instagram_search"
                        ? "Search Instagram hiring pages & posts (e.g. React intern Bengaluru)..."
                        : "Enter Naukri / Internshala / company.com/careers / Greenhouse URL OR Company Name (e.g. Razorpay, Swiggy)"
                  }
                  className="min-h-[44px] w-full rounded-xl border pl-10 pr-3 text-sm"
                  style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
                />
              </div>

              {mode === "web_url" && (
                <label
                  className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-medium"
                  style={{ borderColor: "var(--border)", background: "var(--elevated)" }}
                >
                  <input
                    type="checkbox"
                    checked={dynamicRender}
                    onChange={(e) => setDynamicRender(e.target.checked)}
                    className="h-4 w-4 accent-indigo-500"
                  />
                  <span>JS Render (Naukri / React Sites)</span>
                </label>
              )}

              <button
                type="submit"
                disabled={busy}
                className="btn-primary min-h-[44px] px-5 text-sm font-semibold"
              >
                {busy
                  ? "Searching Live..."
                  : mode === "instagram_search"
                    ? "Search IG IDs & Jobs"
                    : mode === "instagram"
                      ? "Scan IG Profile & Posts"
                      : "Scrape .com Jobs"}
              </button>
            </form>
          </>
        )}

        {error && (
          <p className="mt-3 text-xs font-medium" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        )}
      </div>

      {busy && !result && (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="skeleton-shimmer h-40" />
          ))}
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="space-y-5">
          {/* Discovered Instagram Hiring IDs */}
          {result.discovered_accounts && result.discovered_accounts.length > 0 && (
            <div className="glass-card space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold">
                  Discovered Instagram Hiring Accounts ({result.discovered_accounts.length})
                </p>
                <span className="text-xs" style={{ color: "var(--muted)" }}>
                  Click any @handle to inspect its bio + latest 12 job posts
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {result.discovered_accounts.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => {
                      setMode("instagram");
                      setTarget(acc.username);
                      void runScan("instagram", acc.username, false);
                    }}
                    className="cursor-pointer rounded-xl border p-3.5 text-left transition-colors hover:border-pink-400/60"
                    style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold"
                        style={{ background: "rgba(236, 72, 153, 0.16)", color: "#F472B6" }}
                      >
                        <InstagramBadgeIcon className="h-3 w-3" />@{acc.username}
                      </span>
                      <span className="text-[11px] font-semibold" style={{ color: "var(--accent)" }}>
                        Scan ID →
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-1 text-xs font-semibold">{acc.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px]" style={{ color: "var(--muted)" }}>
                      {acc.snippet}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Instagram Profile Card if Instagram @handle mode */}
          {result.instagram_profile && (
            <div className="glass-card flex flex-wrap items-start justify-between gap-4 p-5">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold"
                    style={{ background: "rgba(236, 72, 153, 0.16)", color: "#F472B6" }}
                  >
                    <InstagramBadgeIcon className="h-3.5 w-3.5" />
                    @{result.instagram_profile.username}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs" style={{ color: "var(--muted)" }}>
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {result.instagram_profile.followers_count.toLocaleString()} followers
                  </span>
                </div>
                <h3 className="text-lg font-bold">{result.instagram_profile.full_name}</h3>
                {result.instagram_profile.bio && (
                  <p className="max-w-2xl whitespace-pre-line text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
                    {result.instagram_profile.bio}
                  </p>
                )}
              </div>

              {result.linked_career_urls.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
                    Bio Career Links Detected
                  </p>
                  {result.linked_career_urls.slice(0, 3).map((u) => (
                    <a
                      key={u}
                      href={u}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1.5 text-xs font-semibold hover:underline"
                      style={{ color: "var(--accent)" }}
                    >
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="max-w-[260px] truncate">{u}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Summary Strip & Discovered Skills */}
          <div className="glass-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-bold">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <span>{result.note}</span>
              </p>
              <span className="text-xs" style={{ color: "var(--muted)" }}>
                {result.is_cached ? "Served from cache" : "Fresh live Scrapingdog fetch"}
              </span>
            </div>

            {result.discovered_skills.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
                  Skills Spotted:
                </span>
                {result.discovered_skills.map((sk) => {
                  const has = skills.some((u) => u.toLowerCase() === sk.toLowerCase());
                  return (
                    <span
                      key={sk}
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={
                        has
                          ? { background: "rgba(52, 211, 153, 0.16)", color: "var(--success)" }
                          : { background: "var(--elevated)", color: "var(--text)" }
                      }
                    >
                      {sk}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* Opportunities Grid */}
          {filteredOpportunities.length === 0 ? (
            <div className="glass-card p-6 text-center text-xs" style={{ color: "var(--muted)" }}>
              No openings match the active source filter. Switch to <strong>All (.com + IG)</strong> or run a custom scan above.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredOpportunities.map((opp) => (
                <article
                  key={opp.job_id}
                  className="glass-card flex flex-col justify-between gap-3 p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className="inline-block rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{ background: "rgba(99, 102, 241, 0.16)", color: "var(--accent)" }}
                        >
                          {opp.source}
                        </span>
                        <h4 className="mt-1.5 text-sm font-bold leading-snug">{opp.title}</h4>
                        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs" style={{ color: "var(--muted)" }}>
                          <span>{opp.company}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" aria-hidden="true" />
                            {opp.location}
                          </span>
                        </p>
                      </div>
                      <span
                        className="tabular-nums shrink-0 rounded-full px-2.5 py-1 text-xs font-bold"
                        style={{
                          background: opp.match_percent >= 70 ? "rgba(52, 211, 153, 0.16)" : "var(--elevated)",
                          color: opp.match_percent >= 70 ? "var(--success)" : "var(--accent)",
                        }}
                      >
                        {opp.match_percent}% match
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {opp.salary_text && (
                        <span
                          className="tabular-nums inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{ background: "rgba(52, 211, 153, 0.14)", color: "var(--success)" }}
                        >
                          <IndianRupee className="h-2.5 w-2.5" aria-hidden="true" />
                          {opp.salary_text}
                        </span>
                      )}
                      {opp.posted_date && (
                        <span
                          className="rounded-full border px-2 py-0.5 text-[10px]"
                          style={{ borderColor: "var(--border)", color: "var(--muted)" }}
                        >
                          {opp.posted_date}
                        </span>
                      )}
                      {opp.extracted_skills.slice(0, 5).map((sk) => (
                        <span
                          key={`${opp.job_id}-${sk}`}
                          className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                          style={{ background: "var(--elevated)", color: "var(--text)" }}
                        >
                          {sk}
                        </span>
                      ))}
                    </div>

                    <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
                      {opp.snippet}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t pt-2.5" style={{ borderColor: "var(--border)" }}>
                    <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                      {opp.missing_skills.length > 0
                        ? `Learn: ${opp.missing_skills.slice(0, 3).join(", ")}`
                        : "Great skill alignment"}
                    </span>
                    {opp.apply_link &&
                      (user ? (
                        <button
                          type="button"
                          onClick={() =>
                            openGuidedApply({
                              job_id: opp.job_id,
                              title: opp.title,
                              company: opp.company,
                              location: opp.location,
                              apply_link: opp.apply_link,
                              salary_text: opp.salary_text,
                              match_percent: opp.match_percent,
                              matched_skills: opp.matched_skills,
                              missing_skills: opp.missing_skills,
                            })
                          }
                          className="btn-secondary inline-flex min-h-[32px] items-center gap-1 px-3 py-1 text-xs font-semibold"
                        >
                          <span>Open &amp; Apply</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </button>
                      ) : (
                        <a
                          href={opp.apply_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary inline-flex min-h-[32px] items-center gap-1 px-3 py-1 text-xs font-semibold"
                        >
                          <span>Open &amp; Apply</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ))}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
