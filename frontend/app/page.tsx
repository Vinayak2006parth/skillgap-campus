"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  FileText,
  Loader2,
  Map as MapIcon,
  Search,
  Sparkles,
  Target,
} from "lucide-react";
import { AuthModal } from "@/components/AuthModal";
import { AutoApplyVaultModal } from "@/components/AutoApplyVaultModal";
import { CareerChatbot } from "@/components/CareerChatbot";
import { CareerScannerView } from "@/components/CareerScannerView";
import { ConfirmApplyModal } from "@/components/ConfirmApplyModal";
import { GoogleSheetsModal } from "@/components/GoogleSheetsModal";
import { Navbar, type AppView } from "@/components/Navbar";
import { InternshipHubView } from "@/components/InternshipHubView";
import { PlacementDashboard } from "@/components/PlacementDashboard";
import { ResultsView } from "@/components/ResultsView";
import { RoleCompareView } from "@/components/RoleCompareView";
import { RoleFinderView } from "@/components/RoleFinderView";
import { StudentForm } from "@/components/StudentForm";
import { analyzeStudent, fetchRolesMeta, generateRoadmap } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { DEFAULT_ROLES } from "@/lib/skillCatalog";
import type { AnalyzeResponse, RoadmapResponse } from "@/lib/types";

const DEFAULT_CITIES = ["Jaipur", "Bengaluru", "Delhi", "Pune", "Hyderabad", "India"];
const DEFAULT_BRANCHES = ["CSE", "IT", "AI & DS", "ECE", "MCA"];

const LOADING_STEPS = [
  { label: "Scraping live postings...", detail: "Fetching Google Jobs, LinkedIn, Naukri, Internshala & Instagram via Scrapingdog", icon: Search },
  { label: "Extracting skills from JDs...", detail: "Normalizing technical stack & weights", icon: FileText },
  { label: "Scoring your match...", detail: "Ranking covered & missing skills against market demand", icon: Target },
  { label: "Building your 30-day roadmap...", detail: "Verifying free learning resources", icon: MapIcon },
];

export default function HomePage() {
  return <HomeContent />;
}

const LAST_ANALYSIS_KEY = "sgc-last-analysis";

function HomeContent() {
  const { user, authReady, requireAuth, refreshAlerts } = useAuth();
  const router = useRouter();
  // const { user,  refreshAlerts } = useAuth();
  const [view, setView] = useState<AppView>("form");
  const [roles, setRoles] = useState<string[]>(DEFAULT_ROLES);
  const [cities, setCities] = useState<string[]>(DEFAULT_CITIES);
  const [branches, setBranches] = useState<string[]>(DEFAULT_BRANCHES);

  // Student form state (pre-filled with Jaipur CSE demo values)
  const [branch, setBranch] = useState("CSE");
  const [role, setRole] = useState("Web Developer");
  const [city, setCity] = useState("Jaipur");
  const [skills, setSkills] = useState<string[]>(["HTML", "CSS", "JavaScript", "Python"]);

  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [roadmap, setRoadmap] = useState<RoadmapResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [roadmapLoading, setRoadmapLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [error, setError] = useState("");
  const [showTips, setShowTips] = useState(false);
  const [hasUnseenResults, setHasUnseenResults] = useState(false);
  const [sheetsOpen, setSheetsOpen] = useState(false);

  const runAnalysisWithParams = useCallback(
    async (
      params: { role: string; city: string; branch: string; skills: string[] },
      forceRefresh = false
    ) => {
      setError("");
      setShowTips(false);
      if (forceRefresh) {
        setRefreshing(true);
      } else {
        setStepIdx(0);
        setLoading(true);
      }

      try {
        const res = await analyzeStudent({
          role: params.role,
          city: params.city,
          branch: params.branch,
          skills: params.skills,
          force_refresh: forceRefresh,
          user_id: user?.user_id ?? null,
        });
        setAnalysis(res);
        try {
          sessionStorage.setItem(
            LAST_ANALYSIS_KEY,
            JSON.stringify({ analysis: res, role: params.role, city: params.city, branch: params.branch, skills: params.skills })
          );
        } catch {
          // ignore storage errors
        }
        setView("results");
        setHasUnseenResults(false);
        void refreshAlerts({
          role: res.role,
          city: res.city,
          skills: res.student_skills,
          matchScore: res.match_score,
        });

        // Personalized 30-day roadmap requires authentication
        if (user) {
          const topMissing = res.missing_skills.slice(0, 5).map((m) => m.skill);
          setRoadmapLoading(true);
          try {
            const plan = await generateRoadmap({
              role: res.role,
              city: res.city,
              missing_skills: topMissing,
              force_refresh: forceRefresh,
            });
            setRoadmap(plan);
          } catch {
            setRoadmap(null);
          } finally {
            setRoadmapLoading(false);
          }
        } else {
          setRoadmap(null);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not reach the SkillGap backend. Make sure FastAPI is running on port 8000."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [refreshAlerts, user]
  );

  useEffect(() => {
    fetchRolesMeta()
      .then((meta) => {
        if (meta.roles?.length) setRoles(meta.roles);
        if (meta.cities?.length) setCities(meta.cities);
        if (meta.branches?.length) setBranches(meta.branches);
      })
      .catch(() => {
        // Use static presets if backend hasn't started yet
      });

    // Hydrate bookmarkable share link query params if present
    const rafId = requestAnimationFrame(() => {
      try {
        const params = new URLSearchParams(window.location.search);
        const qRole = params.get("role");
        const qCity = params.get("city");
        const qBranch = params.get("branch");
        const qSkills = params.get("skills");
        const qView = params.get("view");
        if (qRole || qCity || qBranch || qSkills) {
          const nextRole = qRole || "Web Developer";
          const nextCity = qCity || "Jaipur";
          const nextBranch = qBranch || "CSE";
          const nextSkills = qSkills
            ? qSkills.split(",").map((s) => s.trim()).filter(Boolean)
            : ["HTML", "CSS", "JavaScript", "Python"];
          setRole(nextRole);
          setCity(nextCity);
          setBranch(nextBranch);
          setSkills(nextSkills);
          if (qView === "results") {
            void runAnalysisWithParams(
              { role: nextRole, city: nextCity, branch: nextBranch, skills: nextSkills },
              false
            );
          }
        }
      } catch {
        // ignore URL parse issues
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [runAnalysisWithParams]);

  useEffect(() => {
    if (!loading) return;
    const id = setInterval(() => {
      setStepIdx((prev) => (prev < LOADING_STEPS.length - 1 ? prev + 1 : prev));
    }, 950);
    return () => clearInterval(id);
  }, [loading]);

  const runAnalysis = async (forceRefresh = false) => {
    await runAnalysisWithParams({ role, city, branch, skills }, forceRefresh);
  };

  const handleGenerateRoadmapOnly = useCallback(async () => {
    if (!analysis) return;
    if (!user) {
      router.push(`/login?next=${encodeURIComponent("/?view=results&unlock=roadmap")}`);
      return;
    }
    setRoadmapLoading(true);
    try {
      const plan = await generateRoadmap({
        role: analysis.role,
        city: analysis.city,
        missing_skills: analysis.missing_skills.slice(0, 5).map((m) => m.skill),
      });
      setRoadmap(plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to build 30-day roadmap.");
    } finally {
      setRoadmapLoading(false);
    }
  }, [analysis, user, router]);

  const handleAdoptComparedRole = async (adoptedRole: string, res: AnalyzeResponse) => {
    setRole(adoptedRole);
    setCity(res.city);
    setAnalysis(res);
    try {
      sessionStorage.setItem(
        LAST_ANALYSIS_KEY,
        JSON.stringify({ analysis: res, role: adoptedRole, city: res.city, branch, skills })
      );
    } catch {
      // ignore
    }
    setView("results");
    setHasUnseenResults(false);
    if (!user) {
      setRoadmap(null);
      return;
    }
    setRoadmapLoading(true);
    try {
      const plan = await generateRoadmap({
        role: res.role,
        city: res.city,
        missing_skills: res.missing_skills.slice(0, 5).map((m) => m.skill),
      });
      setRoadmap(plan);
    } catch {
      setRoadmap(null);
    } finally {
      setRoadmapLoading(false);
    }
  };

  const handleNavigate = (nextView: AppView) => {
    if (nextView === "campus" && !user) {
      router.push(`/login?next=${encodeURIComponent("/?view=campus")}`);
      return;
    }
    if (nextView === "results") setHasUnseenResults(false);
    setView(nextView);
  };

  // Restore saved analysis & honor ?view= / ?unlock=roadmap after login redirect
  useEffect(() => {
    if (typeof window === "undefined") return;
    let restoredAnalysis: AnalyzeResponse | null = null;
    try {
      const raw = sessionStorage.getItem(LAST_ANALYSIS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          analysis?: AnalyzeResponse;
          role?: string;
          city?: string;
          branch?: string;
          skills?: string[];
        };
        if (parsed.analysis) {
          restoredAnalysis = parsed.analysis;
          setAnalysis(parsed.analysis);
        }
        if (parsed.role) setRole(parsed.role);
        if (parsed.city) setCity(parsed.city);
        if (parsed.branch) setBranch(parsed.branch);
        if (Array.isArray(parsed.skills)) setSkills(parsed.skills);
      }
    } catch {
      // ignore
    }

    const params = new URLSearchParams(window.location.search);
    const reqView = params.get("view") as AppView | null;
    const unlock = params.get("unlock");
    if (reqView === "campus") {
      if (authReady && !user) {
        router.replace(`/login?next=${encodeURIComponent("/?view=campus")}`);
        return;
      }
      if (user) setView("campus");
    } else if (reqView === "results" && restoredAnalysis) {
      setView("results");
      if (unlock === "roadmap" && user) {
        setRoadmapLoading(true);
        void generateRoadmap({
          role: restoredAnalysis.role,
          city: restoredAnalysis.city,
          missing_skills: restoredAnalysis.missing_skills.slice(0, 5).map((m) => m.skill),
        })
          .then(setRoadmap)
          .catch(() => setRoadmap(null))
          .finally(() => setRoadmapLoading(false));
      }
    } else if (reqView && ["form", "finder", "internships", "scanner", "compare"].includes(reqView)) {
      setView(reqView);
    }
  }, [authReady, user, router]);

  const progressPct = Math.round(((stepIdx + 1) / LOADING_STEPS.length) * 100);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col">
        <Navbar
          activeView={view}
          onNavigate={handleNavigate}
          hasResults={Boolean(analysis)}
          hasUnseenResults={hasUnseenResults}
          currentRole={analysis?.role || role}
          currentCity={analysis?.city || city}
          currentSkills={analysis?.student_skills || skills}
          matchScore={analysis?.match_score ?? 0}
        />

        <main className="flex-1">
          {error && (
            <div className="mx-auto mt-4 max-w-[1200px] px-4 sm:px-6">
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0, borderColor: ["#f87171", "#ef4444", "#f87171"] }}
                transition={{ duration: 0.45 }}
                role="alert"
                className="rounded-2xl border px-4 py-3 text-sm"
                style={{
                  borderColor: "var(--danger)",
                  background: "rgba(248, 113, 113, 0.12)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowTips((v) => !v)}
                      className="btn-secondary flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium"
                    >
                      <span>Troubleshooting tips</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${showTips ? "rotate-180" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => runAnalysis(false)}
                      className="btn-secondary px-3 py-1.5 text-xs font-semibold"
                    >
                      Retry
                    </button>
                  </div>
                </div>

                <AnimatePresence>
                  {showTips && (
                    <motion.ul
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="mt-3 list-disc space-y-1 overflow-hidden border-t pl-5 pt-2.5 text-xs"
                      style={{ borderColor: "rgba(248, 113, 113, 0.28)", color: "var(--muted)" }}
                    >
                      <li>Ensure the FastAPI backend is running on <code>http://127.0.0.1:8000</code>.</li>
                      <li>For custom roles/cities not in cache, verify <code>SCRAPINGDOG_API_KEY</code> is set in root <code>.env</code>.</li>
                      <li>Try one of the pre-warmed roles (Web Developer, Data Analyst, Software Engineer Intern) in Jaipur for instant cached results.</li>
                    </motion.ul>
                  )}
                </AnimatePresence>
              </motion.div>
            </div>
          )}

          {loading ? (
            <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-12 sm:px-6">
              <div className="gradient-border mx-auto max-w-2xl">
                <div className="glass-card-elevated relative z-10 p-6 sm:p-8">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
                        Live Career Radar Analysis
                      </p>
                      <h2 className="mt-1 text-xl font-bold">
                        {role} · {city}
                      </h2>
                    </div>
                    <span className="tabular-nums text-sm font-bold" style={{ color: "var(--accent)" }}>
                      {progressPct}%
                    </span>
                  </div>

                  <div className="progress-bar mt-4">
                    <div style={{ width: `${progressPct}%` }} />
                  </div>

                  <div className="mt-6 space-y-4">
                    {LOADING_STEPS.map((st, idx) => {
                      const Icon = st.icon;
                      const isDone = idx < stepIdx;
                      const isActive = idx === stepIdx;
                      return (
                        <div key={st.label} className="flex items-start gap-3.5">
                          <div className="flex flex-col items-center">
                            <span
                              className={`flex h-9 w-9 items-center justify-center rounded-full border transition-all ${
                                isActive ? "scale-110 shadow-lg" : ""
                              }`}
                              style={
                                isDone
                                  ? {
                                      background: "rgba(52, 211, 153, 0.16)",
                                      borderColor: "var(--success)",
                                      color: "var(--success)",
                                    }
                                  : isActive
                                    ? {
                                        background: "var(--brand-gradient)",
                                        borderColor: "transparent",
                                        color: "#ffffff",
                                      }
                                    : {
                                        background: "var(--surface)",
                                        borderColor: "var(--border)",
                                        color: "var(--muted)",
                                      }
                              }
                            >
                              {isDone ? (
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <Icon className={`h-4 w-4 ${isActive ? "animate-pulse" : ""}`} aria-hidden="true" />
                              )}
                            </span>
                            {idx < LOADING_STEPS.length - 1 && (
                              <span
                                className="mt-1 h-4 w-0.5 rounded-full"
                                style={{
                                  background: isDone ? "var(--success)" : "var(--border)",
                                }}
                              />
                            )}
                          </div>
                          <div className="pt-1">
                            <p
                              className="text-sm font-semibold"
                              style={{ color: isActive || isDone ? "var(--text)" : "var(--muted)" }}
                            >
                              {st.label}
                            </p>
                            <p className="text-xs" style={{ color: "var(--muted)" }}>
                              {st.detail}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <div className="skeleton-shimmer h-56 lg:col-span-4" />
                <div className="skeleton-shimmer h-56 lg:col-span-8" />
              </div>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              {view === "form" && (
                <motion.div
                  key="form"
                  initial={{ opacity: 0, x: -18, scale: 0.99 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -24, scale: 0.98 }}
                  transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                >
                  <StudentForm
                    roles={roles}
                    cities={cities}
                    branches={branches}
                    branch={branch}
                    role={role}
                    city={city}
                    skills={skills}
                    loading={loading}
                    onChangeBranch={setBranch}
                    onChangeRole={setRole}
                    onChangeCity={setCity}
                    onChangeSkills={setSkills}
                    onSubmit={() => runAnalysis(false)}
                    onOpenCompare={() => setView("compare")}
                    onFindBestRole={() => setView("finder")}
                    onOpenSheets={() =>
                      requireAuth(
                        "Sign in once to connect & auto-sync your StudentForm Google Sheet",
                        () => setSheetsOpen(true),
                        "student"
                      )
                    }
                  />
                </motion.div>
              )}

              {view === "finder" && (
                <motion.div
                  key="finder"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                >
                  <RoleFinderView
                    cities={cities}
                    branch={branch}
                    city={city}
                    skills={skills}
                    onChangeCity={setCity}
                    onChangeSkills={setSkills}
                    onSelectRoleForRoadmap={(chosenRole) => {
                      setRole(chosenRole);
                      void runAnalysisWithParams({ role: chosenRole, city, branch, skills }, false);
                    }}
                  />
                </motion.div>
              )}

              {view === "internships" && (
                <motion.div
                  key="internships"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                >
                  <InternshipHubView
                    cities={cities}
                    branch={branch}
                    city={city}
                    skills={skills}
                    onChangeCity={setCity}
                    onChangeSkills={setSkills}
                    onOpenRoadmapForTrack={(chosenTrack) => {
                      setRole(chosenTrack);
                      void runAnalysisWithParams({ role: chosenTrack, city, branch, skills }, false);
                    }}
                  />
                </motion.div>
              )}

              {view === "scanner" && (
                <motion.div
                  key="scanner"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                >
                  <CareerScannerView
                    role={role}
                    city={city}
                    skills={skills}
                  />
                </motion.div>
              )}

              {view === "results" && analysis && (
                <motion.div
                  key="results"
                  initial={{ opacity: 0, x: 24, scale: 0.99 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 20, scale: 0.98 }}
                  transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                >
                  <ResultsView
                    result={analysis}
                    roadmap={roadmap}
                    roadmapLoading={roadmapLoading}
                    refreshing={refreshing}
                    onGenerateRoadmap={handleGenerateRoadmapOnly}
                    onRefreshLive={() => runAnalysis(true)}
                    onBackToForm={() => setView("form")}
                    onOpenCompare={() => setView("compare")}
                    onOpenSheets={() => setSheetsOpen(true)}
                  />
                </motion.div>
              )}

              {view === "compare" && (
                <motion.div
                  key="compare"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                >
                  <RoleCompareView
                    roles={roles}
                    cities={cities}
                    branch={branch}
                    city={city}
                    skills={skills}
                    onAdoptRole={handleAdoptComparedRole}
                  />
                </motion.div>
              )}

              {view === "campus" && (
                <motion.div
                  key="campus"
                  initial={{ opacity: 0, y: 22 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 14 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                >
                  <PlacementDashboard
                    roles={roles}
                    cities={cities}
                    branches={branches}
                    defaultRole={role}
                    defaultCity={city}
                    onOpenTpoSheets={() => setSheetsOpen(true)}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </main>

        <footer className="no-print mt-8 text-xs" style={{ color: "var(--muted)" }}>
          <div
            aria-hidden="true"
            className="h-px w-full opacity-55"
            style={{ background: "var(--brand-gradient)" }}
          />
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 pb-24 pt-5 sm:px-6 md:pb-8 md:pr-56">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold"
                style={{
                  borderColor: "rgba(34, 211, 238, 0.35)",
                  background: "rgba(34, 211, 238, 0.08)",
                  color: "var(--accent)",
                  boxShadow: "0 0 14px rgba(34, 211, 238, 0.14)",
                }}
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Powered by Scrapingdog
              </span>
              <span>SkillGap Campus · Built for JECRC &amp; Indian Engineering Campuses</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <button
                type="button"
                onClick={() => setView("form")}
                className="cursor-pointer hover:underline"
              >
                Career Radar
              </button>
              <button
                type="button"
                onClick={() => setView("finder")}
                className="cursor-pointer hover:underline"
              >
                Best Role Finder
              </button>
              <button
                type="button"
                onClick={() => setView("internships")}
                className="cursor-pointer hover:underline"
              >
                2nd/3rd Yr Internships
              </button>
              <button
                type="button"
                onClick={() => setView("compare")}
                className="cursor-pointer hover:underline"
              >
                Compare Roles
              </button>
              <button
                type="button"
                onClick={() => handleNavigate("campus")}
                className="cursor-pointer hover:underline"
              >
                Placement Cell
              </button>
            </div>
          </div>
        </footer>

        <AuthModal
          currentRole={role}
          currentCity={city}
          currentBranch={branch}
          currentSkills={skills}
        />
        <ConfirmApplyModal branch={branch} />
        <AutoApplyVaultModal
          currentRole={analysis?.role || role}
          currentCity={analysis?.city || city}
          currentBranch={analysis?.branch || branch}
          currentSkills={analysis?.student_skills || skills}
          onJumpToRoadmap={() => setView(analysis ? "results" : "form")}
        />
        <GoogleSheetsModal
          open={sheetsOpen}
          onClose={() => setSheetsOpen(false)}
          analysis={analysis}
          roadmap={roadmap}
          roleOverride={role}
          cityOverride={city}
          branchOverride={branch}
        />
        <CareerChatbot
          role={analysis?.role || role}
          city={analysis?.city || city}
          branch={analysis?.branch || branch}
          skills={analysis?.student_skills || skills}
          matchScore={analysis?.match_score ?? 0}
          coveredSkills={analysis?.covered_skills || []}
          missingSkills={analysis?.missing_skills.map((m) => m.skill) || []}
        />
      </div>
    </MotionConfig>
  );
}
