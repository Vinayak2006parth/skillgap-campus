"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { AlertCircle } from "lucide-react";
import { Navbar, type AppView } from "@/components/Navbar";
import { PlacementDashboard } from "@/components/PlacementDashboard";
import { ResultsView } from "@/components/ResultsView";
import { StudentForm } from "@/components/StudentForm";
import { analyzeStudent, fetchRolesMeta, generateRoadmap } from "@/lib/api";
import type { AnalyzeResponse, RoadmapResponse } from "@/lib/types";

const DEFAULT_ROLES = ["Web Developer", "Data Analyst", "Software Engineer Intern"];
const DEFAULT_CITIES = ["Jaipur", "Bengaluru", "Delhi", "Pune", "Hyderabad", "India"];
const DEFAULT_BRANCHES = ["CSE", "IT", "AI & DS", "ECE", "MCA"];
const LOADING_STEPS = [
  "Fetching live postings...",
  "Reading skills...",
  "Building roadmap...",
];

export default function HomePage() {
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
  }, []);

  useEffect(() => {
    if (!loading) return;
    const id = setInterval(() => {
      setStepIdx((prev) => (prev + 1) % LOADING_STEPS.length);
    }, 1100);
    return () => clearInterval(id);
  }, [loading]);

  const runAnalysis = async (forceRefresh = false) => {
    setError("");
    if (forceRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const res = await analyzeStudent({
        role,
        city,
        branch,
        skills,
        force_refresh: forceRefresh,
      });
      setAnalysis(res);
      setView("results");

      // Automatically build the 30-day roadmap from top missing skills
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
  };

  const handleGenerateRoadmapOnly = async () => {
    if (!analysis) return;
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
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col">
        <Navbar
          activeView={view}
          onNavigate={setView}
          hasResults={Boolean(analysis)}
        />

        <main className="flex-1">
          {error && (
            <div className="mx-auto mt-4 max-w-[1200px] px-4 sm:px-6">
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm"
                style={{
                  borderColor: "var(--danger)",
                  background: "rgba(248, 113, 113, 0.12)",
                }}
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => runAnalysis(false)}
                  className="btn-secondary px-3 py-1.5 text-xs font-semibold"
                >
                  Retry
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="mx-auto max-w-[1200px] space-y-5 px-4 py-12 sm:px-6">
              <div className="glass-card p-6 text-center">
                <p className="text-base font-semibold" style={{ color: "var(--accent)" }}>
                  {LOADING_STEPS[stepIdx]}
                </p>
                <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                  Analyzing live postings for {role} in {city}
                </p>
              </div>
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="skeleton-shimmer h-80 lg:col-span-4" />
                <div className="skeleton-shimmer h-80 lg:col-span-8" />
              </div>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              {view === "form" && (
                <motion.div
                  key="form"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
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
                  />
                </motion.div>
              )}

              {view === "results" && analysis && (
                <motion.div
                  key="results"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                >
                  <ResultsView
                    result={analysis}
                    roadmap={roadmap}
                    roadmapLoading={roadmapLoading}
                    refreshing={refreshing}
                    onGenerateRoadmap={handleGenerateRoadmapOnly}
                    onRefreshLive={() => runAnalysis(true)}
                    onBackToForm={() => setView("form")}
                  />
                </motion.div>
              )}

              {view === "campus" && (
                <motion.div
                  key="campus"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                >
                  <PlacementDashboard
                    roles={roles}
                    branches={branches}
                    defaultRole={role}
                    defaultCity={city}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </main>

        <footer
          className="border-t py-5 text-center text-xs"
          style={{ borderColor: "var(--border)", color: "var(--muted)" }}
        >
          SkillGap Campus · Live Job Market Intelligence via Scrapingdog &amp; Gemini Flash ·
          Built for JECRC &amp; Indian Engineering Campuses
        </footer>
      </div>
    </MotionConfig>
  );
}
