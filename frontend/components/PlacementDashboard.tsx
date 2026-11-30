"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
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
  Briefcase,
  Building2,
  CalendarCheck,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  Link2,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Unlink,
  Upload,
  Users,
  X,
} from "lucide-react";
import {
  addTpoStudentsBulk,
  deleteTpoWorkshop,
  fetchCampusReport,
  fetchTpoWorkshops,
  fetchTpoWorkspace,
  scheduleTpoWorkshop,
  seedTpoDemoBatch,
  submitConsentedSurvey,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { downloadCampusTpoCsv } from "@/lib/reportExport";
import { getSuggestedSkillsForRole } from "@/lib/skillCatalog";
import type {
  CampusReportResponse,
  TpoWorkshopItem,
  TpoWorkspaceResponse,
} from "@/lib/types";
import { SkillInputAutocomplete } from "./SkillInputAutocomplete";
import { TiltCard } from "./TiltCard";

interface PlacementDashboardProps {
  roles: string[];
  cities?: string[];
  branches: string[];
  defaultRole: string;
  defaultCity: string;
  onOpenTpoSheets?: () => void;
}

type TpoSubTab = "overview" | "students" | "applications";
type ReadinessFilter = "all" | "ready" | "close" | "needs_training";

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
  cities = ["Jaipur", "Bengaluru", "Delhi NCR", "Pune", "Hyderabad", "Mumbai", "Remote India"],
  branches,
  defaultRole,
  defaultCity,
  onOpenTpoSheets,
}: PlacementDashboardProps) {
  const chartUid = useId().replace(/:/g, "");
  const [branch, setBranch] = useState("ALL");
  const [role, setRole] = useState(defaultRole);
  const [city, setCity] = useState(defaultCity);
  const [includeSample, setIncludeSample] = useState(true);
  const [report, setReport] = useState<CampusReportResponse | null>(null);
  const [tpoWorkspace, setTpoWorkspace] = useState<TpoWorkspaceResponse | null>(null);
  const [studentCampusWorkshops, setStudentCampusWorkshops] = useState<TpoWorkshopItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // TPO Sub-tabs & filters
  const [tpoTab, setTpoTab] = useState<TpoSubTab>("overview");
  const [studentSearch, setStudentSearch] = useState("");
  const [readinessFilter, setReadinessFilter] = useState<ReadinessFilter>("all");
  const [tpoActionBusy, setTpoActionBusy] = useState(false);
  const [tpoFeedback, setTpoFeedback] = useState("");

  // TPO Add Student / Bulk CSV drawer
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [newStuName, setNewStuName] = useState("");
  const [newStuEmail, setNewStuEmail] = useState("");
  const [newStuBranch, setNewStuBranch] = useState(branches[0] || "CSE");
  const [newStuCourse, setNewStuCourse] = useState("B.Tech");
  const [newStuDept, setNewStuDept] = useState("");
  const [newStuBacklogs, setNewStuBacklogs] = useState(0);
  const [newStuRole, setNewStuRole] = useState(defaultRole);
  const [newStuSkills, setNewStuSkills] = useState("HTML, CSS, JavaScript, React");
  const [bulkCsvText, setBulkCsvText] = useState("");

  // Student quick link college code
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinMsg, setJoinMsg] = useState("");

  // Anonymous consented survey state
  const [surveyBranch, setSurveyBranch] = useState(branches[0] || "CSE");
  const [surveyRole, setSurveyRole] = useState(defaultRole);
  const [surveySkills, setSurveySkills] = useState<string[]>(["HTML", "CSS", "JavaScript"]);
  const [surveySkillInput, setSurveySkillInput] = useState("");
  const [consent, setConsent] = useState(false);
  const [surveyBusy, setSurveyBusy] = useState(false);
  const [surveyMsg, setSurveyMsg] = useState("");
  const [surveyErr, setSurveyErr] = useState("");

  const { user, openAuthModal, requireAuth, updateCollegeLink, inviteCollegeCode } = useAuth();
  const isTpo = user?.role === "tpo" && Boolean(user?.college_code);
  const isAffiliatedStudent = user?.role === "student" && Boolean(user?.college_code);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const loadAll = useCallback(() => setReloadTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    const effectiveSample = isTpo ? false : includeSample;

    const run = async () => {
      try {
        const repPromise = fetchCampusReport({
          branch,
          role,
          city,
          include_sample: effectiveSample,
          college_code: isTpo ? user?.college_code : null,
        });

        const wsPromise =
          isTpo && user?.college_code
            ? fetchTpoWorkspace({
                college_code: user.college_code,
                branch,
                role,
                city,
              })
            : Promise.resolve(null);

        const stuWorkshopsPromise =
          isAffiliatedStudent && user?.college_code
            ? fetchTpoWorkshops(user.college_code).catch(() => [])
            : Promise.resolve([]);

        const [repData, wsData, stuWsData] = await Promise.all([
          repPromise,
          wsPromise,
          stuWorkshopsPromise,
        ]);

        if (!cancelled) {
          setReport(repData);
          setTpoWorkspace(wsData);
          setStudentCampusWorkshops(stuWsData);
          setError("");
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load campus report.");
          setLoading(false);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [branch, role, city, includeSample, reloadTick, isTpo, isAffiliatedStudent, user?.college_code]);

  const handleSeedDemoBatch = async () => {
    if (!user?.college_code || tpoActionBusy) return;
    setTpoActionBusy(true);
    setTpoFeedback("");
    try {
      const res = await seedTpoDemoBatch({ college_code: user.college_code, role });
      setTpoFeedback(
        res.inserted > 0
          ? `Added ${res.inserted} demo students + 4 placement applications to ${user.college_code}.`
          : `Demo batch already loaded for ${user.college_code}.`
      );
      loadAll();
    } catch (err) {
      setTpoFeedback(err instanceof Error ? err.message : "Could not load demo cohort.");
    } finally {
      setTpoActionBusy(false);
    }
  };

  const handleAddSingleStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.college_code || !newStuName.trim() || tpoActionBusy) return;
    setTpoActionBusy(true);
    setTpoFeedback("");
    try {
      const skillsArr = newStuSkills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await addTpoStudentsBulk({
        college_code: user.college_code,
        students: [
          {
            name: newStuName.trim(),
            email: newStuEmail.trim(),
            branch: newStuBranch,
            course: newStuCourse.trim() || "B.Tech",
            department: newStuDept.trim(),
            backlogs: Math.max(0, Number(newStuBacklogs) || 0),
            target_role: newStuRole,
            skills: skillsArr,
          },
        ],
      });
      setTpoFeedback(`Added ${res.inserted} student to ${user.college_code} (Placement Cell Sheet auto-updated).`);
      setNewStuName("");
      setNewStuEmail("");
      setNewStuDept("");
      setNewStuBacklogs(0);
      loadAll();
    } catch (err) {
      setTpoFeedback(err instanceof Error ? err.message : "Failed to add student.");
    } finally {
      setTpoActionBusy(false);
    }
  };

  const handleBulkCsvImport = async () => {
    if (!user?.college_code || !bulkCsvText.trim() || tpoActionBusy) return;
    const lines = bulkCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed = lines
      .map((line) => {
        const parts = line.split(",").map((p) => p.trim());
        if (!parts[0] || parts[0].toLowerCase() === "name") return null;
        return {
          name: parts[0],
          email: parts[1] || "",
          branch: parts[2] || "CSE",
          target_role: parts[3] || role,
          skills: (parts[4] || "HTML|CSS|JavaScript")
            .split(/[|;]/)
            .map((s) => s.trim())
            .filter(Boolean),
          course: parts[5] || "B.Tech",
          department: parts[6] || "",
          backlogs: Math.max(0, parseInt(parts[7] || "0", 10) || 0),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (parsed.length === 0) {
      setTpoFeedback("Paste CSV lines formatted as: Name, Email, Branch, Role, Skill1|Skill2, Course, Department, Backlogs");
      return;
    }
    setTpoActionBusy(true);
    try {
      const res = await addTpoStudentsBulk({ college_code: user.college_code, students: parsed });
      setTpoFeedback(`Imported ${res.inserted} affiliated students into ${user.college_code}.`);
      setBulkCsvText("");
      setShowAddStudent(false);
      loadAll();
    } catch (err) {
      setTpoFeedback(err instanceof Error ? err.message : "Bulk import failed.");
    } finally {
      setTpoActionBusy(false);
    }
  };

  const handleScheduleWorkshop = async (w: {
    title: string;
    target_skill: string;
    branch: string;
    suggested_duration: string;
  }) => {
    if (!isTpo || !user?.college_code) {
      openAuthModal("tpo", "Sign in as Placement Officer (TPO) to schedule persistent campus workshops.");
      return;
    }
    setTpoActionBusy(true);
    try {
      await scheduleTpoWorkshop({
        college_code: user.college_code,
        title: w.title,
        target_skill: w.target_skill,
        branch: w.branch,
        duration: w.suggested_duration,
      });
      setTpoFeedback(`Scheduled "${w.title}" — visible to affiliated students.`);
      loadAll();
    } catch (err) {
      setTpoFeedback(err instanceof Error ? err.message : "Could not schedule workshop.");
    } finally {
      setTpoActionBusy(false);
    }
  };

  const handleDeleteWorkshop = async (workshopId: string) => {
    if (!user?.college_code) return;
    setTpoActionBusy(true);
    try {
      await deleteTpoWorkshop(workshopId, user.college_code);
      loadAll();
    } finally {
      setTpoActionBusy(false);
    }
  };

  const handleStudentJoinCollege = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = (joinCodeInput || inviteCollegeCode || "").trim().toUpperCase();
    if (!code) return;
    if (!user) {
      openAuthModal("student", `Sign in to link your profile with campus ${code}`);
      return;
    }
    setJoinBusy(true);
    setJoinMsg("");
    try {
      await updateCollegeLink(code);
      setJoinMsg(`Linked to ${code}! Your TPO can now track your readiness & share workshops.`);
      setJoinCodeInput("");
      loadAll();
    } catch (err) {
      setJoinMsg(err instanceof Error ? err.message : "Could not link college code.");
    } finally {
      setJoinBusy(false);
    }
  };

  const handleStudentUnlink = async () => {
    setJoinBusy(true);
    try {
      await updateCollegeLink(null);
      setJoinMsg("Unlinked from campus. Your profile is now 100% private.");
      loadAll();
    } finally {
      setJoinBusy(false);
    }
  };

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
        city,
        skills: surveySkills,
        consent: true,
        college_code: user?.college_code ?? null,
      });
      setSurveyMsg(`Saved anonymously (${res.student_id}). Profile added to campus insights!`);
      setConsent(false);
      loadAll();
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

  const rankedBranches = useMemo(() => {
    const list = [...(report?.branch_breakdown || [])];
    list.sort((a, b) => b.avg_match_score - a.avg_match_score);
    const rankMap = new Map<string, number>();
    list.forEach((b, i) => rankMap.set(b.branch, i + 1));
    return rankMap;
  }, [report]);

  const scheduledSkillSet = useMemo(() => {
    return new Set((tpoWorkspace?.workshops || []).map((w) => w.target_skill.toLowerCase()));
  }, [tpoWorkspace]);

  const filteredRoster = useMemo(() => {
    const list = tpoWorkspace?.students || [];
    const q = studentSearch.trim().toLowerCase();
    return list.filter((stu) => {
      if (readinessFilter !== "all" && stu.readiness_tier !== readinessFilter) return false;
      if (!q) return true;
      return (
        stu.name.toLowerCase().includes(q) ||
        stu.email.toLowerCase().includes(q) ||
        stu.branch.toLowerCase().includes(q) ||
        stu.target_role.toLowerCase().includes(q) ||
        stu.skills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [tpoWorkspace, studentSearch, readinessFilter]);

  const copyInviteLink = async () => {
    if (!user?.college_code) return;
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/?college=${encodeURIComponent(user.college_code)}`
        : user.college_code;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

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
            {isTpo
              ? `Live TPO cohort readiness, student skill gaps, applications & campus workshops for ${user?.college_code}.`
              : "Explore campus skill readiness, or link your college code / sign in as Placement Officer (TPO)."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Target role for campus report"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="min-h-[40px] rounded-xl border px-3 text-xs sm:text-sm"
            style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
          >
            {roles.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            aria-label="Hiring city benchmark"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="min-h-[40px] rounded-xl border px-3 text-xs sm:text-sm"
            style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
          >
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {!isTpo && (
            <label
              className="no-print flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-medium"
              style={{ borderColor: "var(--border)", background: "var(--surface)" }}
            >
              <input
                type="checkbox"
                checked={includeSample}
                onChange={(e) => setIncludeSample(e.target.checked)}
                className="h-4 w-4 accent-indigo-500"
              />
              <span>Sample data</span>
            </label>
          )}

          {report && (
            <div className="no-print flex flex-wrap items-center gap-2">
              {onOpenTpoSheets && (
                <button
                  type="button"
                  onClick={() =>
                    requireAuth(
                      "Sign in as Placement Officer (TPO) to sync your campus master Google Sheet",
                      onOpenTpoSheets,
                      "tpo"
                    )
                  }
                  className="btn-secondary flex min-h-[40px] items-center gap-1.5 px-3 text-xs font-semibold"
                  style={{ borderColor: "rgba(52, 211, 153, 0.45)", color: "var(--success)" }}
                  title="Sync TPO Master Google Sheet"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>TPO Google Sheet</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => downloadCampusTpoCsv(report)}
                className="btn-secondary flex min-h-[40px] items-center gap-1.5 px-3 text-xs font-semibold"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-secondary flex min-h-[40px] items-center gap-1.5 px-3 text-xs font-semibold"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>PDF</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Role-Aware Access & Privacy Banner */}
      {isTpo ? (
        <div
          className="no-print rounded-2xl border p-4"
          style={{
            background: "rgba(99, 102, 241, 0.1)",
            borderColor: "rgba(99, 102, 241, 0.45)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-indigo-400" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold">
                  TPO Command Center · {tpoWorkspace?.college_name || user?.college_name || user?.college_code}
                </p>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  College Code: <strong>{user?.college_code}</strong> · Isolated strictly to affiliated students &amp; drives (unaffiliated users stay 100% private).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={copyInviteLink}
                className="btn-secondary flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
              >
                {copiedInvite ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copiedInvite ? "Invite Link Copied!" : "Copy Student Invite Link"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTpoTab("students");
                  setShowAddStudent((v) => !v);
                }}
                className="btn-secondary flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                <span>Add / Import Students</span>
              </button>

              <button
                type="button"
                disabled={tpoActionBusy}
                onClick={() => void handleSeedDemoBatch()}
                className="btn-primary flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Load Demo Batch</span>
              </button>
            </div>
          </div>

          {tpoFeedback && (
            <p className="mt-2.5 text-xs font-medium" style={{ color: "var(--success)" }}>
              {tpoFeedback}
            </p>
          )}
        </div>
      ) : isAffiliatedStudent ? (
        <div
          className="no-print space-y-3 rounded-2xl border p-4"
          style={{
            background: "rgba(52, 211, 153, 0.08)",
            borderColor: "rgba(52, 211, 153, 0.35)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <GraduationCap className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold">
                  Linked to Campus Placement Cell: {user?.college_code}
                </p>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  Your profile, match score &amp; drive applications sync with {user?.college_code}. Unlink anytime to return to 100% private mode.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={joinBusy}
              onClick={() => void handleStudentUnlink()}
              className="btn-secondary flex min-h-[34px] items-center gap-1.5 px-3 text-xs font-semibold"
            >
              <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Unlink (Stay Private)</span>
            </button>
          </div>

          {studentCampusWorkshops.length > 0 && (
            <div className="border-t pt-3" style={{ borderColor: "rgba(52, 211, 153, 0.25)" }}>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--success)" }}>
                Upcoming Workshops Scheduled by Your TPO ({studentCampusWorkshops.length})
              </p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {studentCampusWorkshops.map((ws) => (
                  <div
                    key={ws.id}
                    className="rounded-xl border px-3 py-2 text-xs"
                    style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                  >
                    <p className="font-bold">{ws.title}</p>
                    <p className="mt-0.5 text-[11px]" style={{ color: "var(--muted)" }}>
                      {ws.scheduled_date} · {ws.duration} · {ws.venue}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div
          className="no-print flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4"
          style={{ background: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold">
                Normal Students Stay 100% Private · Placement Cell (TPO) Uses College Codes
              </p>
              <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
                Independent learners only keep their private tracker sheet. If your college runs drives here, link your code—or sign in as a TPO to inspect real student readiness.
              </p>
              {joinMsg && (
                <p className="mt-1.5 text-xs font-semibold" style={{ color: "var(--success)" }}>
                  {joinMsg}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleStudentJoinCollege} className="flex items-center gap-1.5">
              <input
                type="text"
                value={joinCodeInput || inviteCollegeCode || ""}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="College code (JECRC-2026)"
                className="min-h-[36px] w-48 rounded-xl border px-2.5 text-xs uppercase sm:w-52"
                style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
              />
              <button
                type="submit"
                disabled={joinBusy}
                className="btn-secondary flex min-h-[36px] items-center gap-1 px-3 text-xs font-semibold"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Join Drive</span>
              </button>
            </form>

            <button
              type="button"
              onClick={() => openAuthModal("tpo", "Access your college's private Placement Cell dashboard & student roster")}
              className="btn-primary flex min-h-[36px] items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Placement Cell (TPO) Sign In</span>
            </button>
          </div>
        </div>
      )}

      {/* TPO Executive KPI Strip + Sub-Tabs (Only when signed in as TPO) */}
      {isTpo && tpoWorkspace && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="glass-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                Affiliated Students
              </p>
              <p className="tabular-nums mt-1 text-2xl font-bold">{tpoWorkspace.total_students}</p>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                {branch === "ALL" ? "Across all branches" : `${branch} branch`}
              </p>
            </div>
            <div className="glass-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--success)" }}>
                Placement Ready (≥70%)
              </p>
              <p className="tabular-nums mt-1 text-2xl font-bold" style={{ color: "var(--success)" }}>
                {tpoWorkspace.ready_count}
              </p>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                Ready for immediate drives
              </p>
            </div>
            <div className="glass-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--warning)" }}>
                Close (45–69%)
              </p>
              <p className="tabular-nums mt-1 text-2xl font-bold" style={{ color: "var(--warning)" }}>
                {tpoWorkspace.close_count}
              </p>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                1–2 skills away
              </p>
            </div>
            <div className="glass-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--danger)" }}>
                Needs Training (&lt;45%)
              </p>
              <p className="tabular-nums mt-1 text-2xl font-bold" style={{ color: "var(--danger)" }}>
                {tpoWorkspace.needs_training_count}
              </p>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                Priority bootcamp group
              </p>
            </div>
            <div className="glass-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
                Logged Applications
              </p>
              <p className="tabular-nums mt-1 text-2xl font-bold" style={{ color: "var(--accent)" }}>
                {tpoWorkspace.applications_count}
              </p>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                Avg cohort match {tpoWorkspace.avg_match_score}%
              </p>
            </div>
          </div>

          {/* TPO Sub-Tabs */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <div
              className="inline-flex rounded-2xl border p-1"
              style={{ background: "var(--surface)", borderColor: "var(--border)" }}
            >
              {(
                [
                  { id: "overview", label: "Overview & Gaps", icon: BookOpen },
                  { id: "students", label: `Student Roster (${tpoWorkspace.total_students})`, icon: Users },
                  { id: "applications", label: `Applications (${tpoWorkspace.applications_count})`, icon: Briefcase },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = tpoTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTpoTab(id)}
                    className="flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition-all"
                    style={
                      active
                        ? { background: "var(--brand-gradient)", color: "#ffffff" }
                        : { color: "var(--muted)" }
                    }
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Branch Filter Tabs */}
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
          <button type="button" onClick={loadAll} className="btn-secondary px-3 py-1.5 text-xs">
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

      {/* Empty State Prompt when Fresh TPO Has 0 Students */}
      {!loading && isTpo && tpoWorkspace && tpoWorkspace.total_students === 0 && tpoTab === "overview" && (
        <div className="glass-card space-y-3 p-6 text-center">
          <Users className="mx-auto h-9 w-9 text-indigo-400" aria-hidden="true" />
          <h3 className="text-lg font-bold">No Affiliated Students in {user?.college_code} Yet</h3>
          <p className="mx-auto max-w-lg text-xs" style={{ color: "var(--muted)" }}>
            Share your Student Invite Link so students link automatically, import your batch CSV, or click &ldquo;Load Demo Batch&rdquo; to preview a realistic 10-student campus cohort right away.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <button
              type="button"
              disabled={tpoActionBusy}
              onClick={() => void handleSeedDemoBatch()}
              className="btn-primary flex min-h-[40px] items-center gap-1.5 px-4 text-xs font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Load 10 Demo Students + Applications</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTpoTab("students");
                setShowAddStudent(true);
              }}
              className="btn-secondary flex min-h-[40px] items-center gap-1.5 px-4 text-xs font-semibold"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add / Import Batch CSV</span>
            </button>
          </div>
        </div>
      )}

      {/* TPO SUB-TAB 2: STUDENT ROSTER */}
      {!loading && isTpo && tpoWorkspace && tpoTab === "students" && (
        <section className="glass-card space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-xl font-bold">Affiliated Student Readiness Roster</h3>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Live match scores evaluated against <strong>{role}</strong> market demand in <strong>{city}</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddStudent((v) => !v)}
              className="btn-primary flex min-h-[38px] items-center gap-1.5 px-3.5 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showAddStudent ? "Hide Import Form" : "Add / Import Students"}</span>
            </button>
          </div>

          {showAddStudent && (
            <div
              className="grid gap-4 rounded-2xl border p-4 md:grid-cols-2"
              style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
            >
              <form onSubmit={handleAddSingleStudent} className="space-y-2.5">
                <p className="text-xs font-bold">Add Single Student</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={newStuName}
                    onChange={(e) => setNewStuName(e.target.value)}
                    placeholder="Full Name *"
                    className="min-h-[36px] rounded-xl border px-3 text-xs"
                    style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                  />
                  <input
                    type="email"
                    value={newStuEmail}
                    onChange={(e) => setNewStuEmail(e.target.value)}
                    placeholder="Email (optional)"
                    className="min-h-[36px] rounded-xl border px-3 text-xs"
                    style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                  />
                  <select
                    value={newStuBranch}
                    onChange={(e) => setNewStuBranch(e.target.value)}
                    className="min-h-[36px] rounded-xl border px-2.5 text-xs"
                    style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                  >
                    {branches.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newStuRole}
                    onChange={(e) => setNewStuRole(e.target.value)}
                    className="min-h-[36px] rounded-xl border px-2.5 text-xs"
                    style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                  >
                    {roles.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Course"
                    value={newStuCourse}
                    onChange={(e) => setNewStuCourse(e.target.value)}
                    className="min-h-[36px] rounded-xl border px-2.5 text-xs"
                    style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                  >
                    {["B.Tech", "M.Tech", "MCA", "BCA", "B.Sc"].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={newStuBacklogs}
                    onChange={(e) => setNewStuBacklogs(Math.max(0, Number(e.target.value) || 0))}
                    placeholder="Backlogs (0)"
                    title="Number of Backlogs"
                    className="min-h-[36px] rounded-xl border px-3 text-xs"
                    style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                  />
                </div>
                <input
                  type="text"
                  value={newStuDept}
                  onChange={(e) => setNewStuDept(e.target.value)}
                  placeholder="Department (optional, auto-inferred from branch)"
                  className="min-h-[36px] w-full rounded-xl border px-3 text-xs"
                  style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                />
                <input
                  type="text"
                  value={newStuSkills}
                  onChange={(e) => setNewStuSkills(e.target.value)}
                  placeholder="Skills comma-separated (HTML, React, SQL)"
                  className="min-h-[36px] w-full rounded-xl border px-3 text-xs"
                  style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                />
                <button type="submit" disabled={tpoActionBusy} className="btn-primary min-h-[36px] px-4 text-xs font-semibold">
                  Add Student
                </button>
              </form>

              <div className="space-y-2.5">
                <p className="text-xs font-bold">Bulk Paste CSV (Name, Email, Branch, Role, Skills, Course, Dept, Backlogs)</p>
                <textarea
                  rows={4}
                  value={bulkCsvText}
                  onChange={(e) => setBulkCsvText(e.target.value)}
                  placeholder={"Riya Sen, riya@college.edu, CSE, Web Developer, HTML|CSS|React|SQL, B.Tech, Computer Science, 0\nArjun Rao, arjun@college.edu, IT, Data Analyst, Python|SQL|Power BI, B.Tech, Information Technology, 1"}
                  className="w-full rounded-xl border p-2.5 font-mono text-[11px]"
                  style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                />
                <button
                  type="button"
                  disabled={tpoActionBusy || !bulkCsvText.trim()}
                  onClick={() => void handleBulkCsvImport()}
                  className="btn-secondary flex min-h-[36px] items-center gap-1.5 px-4 text-xs font-semibold"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Import CSV Batch</span>
                </button>
              </div>
            </div>
          )}

          {/* Filter & Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[240px] flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 opacity-60" aria-hidden="true" />
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search student, email, branch, skill..."
                className="min-h-[38px] w-full rounded-xl border pl-9 pr-3 text-xs"
                style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "ready", label: "Ready ≥70%" },
                  { id: "close", label: "Close 45–69%" },
                  { id: "needs_training", label: "Needs Training <45%" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setReadinessFilter(f.id)}
                  className="cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
                  style={
                    readinessFilter === f.id
                      ? { background: "var(--primary)", borderColor: "var(--primary)", color: "#ffffff" }
                      : { background: "var(--surface)", borderColor: "var(--border)", color: "var(--muted)" }
                  }
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredRoster.length === 0 ? (
            <p className="py-6 text-center text-xs" style={{ color: "var(--muted)" }}>
              No students match the current filters.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b" style={{ borderColor: "var(--border)", color: "var(--muted)" }}>
                    <th className="py-2.5 pr-3">Student</th>
                    <th className="py-2.5 px-3">Course / Dept</th>
                    <th className="py-2.5 px-3">Target Role</th>
                    <th className="py-2.5 px-3">Backlogs</th>
                    <th className="py-2.5 px-3">Match %</th>
                    <th className="py-2.5 px-3">Top Missing Skills</th>
                    <th className="py-2.5 pl-3 text-right">Apps</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRoster.map((stu) => {
                    const tierColor =
                      stu.readiness_tier === "ready"
                        ? "var(--success)"
                        : stu.readiness_tier === "close"
                          ? "var(--warning)"
                          : "var(--danger)";
                    const tierLabel =
                      stu.readiness_tier === "ready"
                        ? "Ready"
                        : stu.readiness_tier === "close"
                          ? "Close"
                          : "Needs Training";
                    return (
                      <tr key={stu.student_id} className="border-b" style={{ borderColor: "var(--border)" }}>
                        <td className="py-2.5 pr-3">
                          <p className="font-bold">{stu.name}</p>
                          {stu.email && (
                            <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                              {stu.email}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-medium">
                            {stu.course || "B.Tech"} · {stu.branch}
                          </p>
                          {stu.department && (
                            <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                              {stu.department}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3">{stu.target_role}</td>
                        <td className="tabular-nums py-2.5 px-3">
                          <span
                            className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold"
                            style={{
                              background: (stu.backlogs ?? 0) === 0 ? "rgba(52, 211, 153, 0.14)" : "rgba(251, 191, 36, 0.16)",
                              color: (stu.backlogs ?? 0) === 0 ? "var(--success)" : "var(--warning)",
                            }}
                          >
                            {stu.backlogs ?? 0}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className="tabular-nums inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                            style={{ background: "var(--elevated)", color: tierColor }}
                          >
                            {stu.match_score}% · {tierLabel}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1">
                            {stu.missing_skills.length > 0 ? (
                              stu.missing_skills.slice(0, 3).map((ms) => (
                                <span
                                  key={ms}
                                  className="rounded-full border px-2 py-0.5 text-[10px]"
                                  style={{ borderColor: "var(--border)", color: "var(--muted)" }}
                                >
                                  {ms}
                                </span>
                              ))
                            ) : (
                              <span style={{ color: "var(--success)" }}>All top skills covered</span>
                            )}
                          </div>
                        </td>
                        <td className="tabular-nums py-2.5 pl-3 text-right font-semibold">
                          {stu.applications_count}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TPO SUB-TAB 3: AFFILIATED APPLICATIONS */}
      {!loading && isTpo && tpoWorkspace && tpoTab === "applications" && (
        <section className="glass-card space-y-4 p-5 sm:p-6">
          <div>
            <h3 className="text-xl font-bold">Affiliated Student Applications</h3>
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              Every confirmed job/internship application submitted by students linked to <strong>{user?.college_code}</strong>.
            </p>
          </div>

          {tpoWorkspace.applications.length === 0 ? (
            <p className="py-6 text-center text-xs" style={{ color: "var(--muted)" }}>
              No confirmed applications logged by {user?.college_code} students yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b" style={{ borderColor: "var(--border)", color: "var(--muted)" }}>
                    <th className="py-2.5 pr-3">Student</th>
                    <th className="py-2.5 px-3">Company &amp; Role</th>
                    <th className="py-2.5 px-3">Pay / Stipend</th>
                    <th className="py-2.5 px-3">Match</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 pl-3 text-right">Link</th>
                  </tr>
                </thead>
                <tbody>
                  {tpoWorkspace.applications.map((app) => (
                    <tr key={app.id} className="border-b" style={{ borderColor: "var(--border)" }}>
                      <td className="py-2.5 pr-3">
                        <p className="font-bold">{app.student_name}</p>
                        <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                          {app.branch}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-semibold">{app.title}</p>
                        <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                          {app.company} {app.location ? `· ${app.location}` : ""}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">{app.salary_text || "—"}</td>
                      <td className="tabular-nums py-2.5 px-3 font-bold" style={{ color: "var(--success)" }}>
                        {app.match_percent}%
                      </td>
                      <td className="tabular-nums py-2.5 px-3" style={{ color: "var(--muted)" }}>
                        {app.created_at.slice(0, 10)}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        {app.apply_link ? (
                          <a
                            href={app.apply_link}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold hover:underline"
                            style={{ color: "var(--accent)" }}
                          >
                            <span>View</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* OVERVIEW & GAPS (Visible for Guests/Students OR TPO Overview tab) */}
      {!loading && report && (!isTpo || tpoTab === "overview") && (
        <>
          {/* Data Provenance Banner */}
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
                <Database className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
              )}
              <span>
                <strong>Cohort Data Source:</strong> {report.data_label}
              </span>
            </div>
            <span className="tabular-nums text-xs" style={{ color: "var(--muted)" }}>
              Real cohort rows: {report.real_count} · Sample rows: {report.sample_count}
            </span>
          </div>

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
                    Avg match · {b.student_count} students ({b.real_count} real)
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
                  No student profiles available for this filter yet.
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
                  const isScheduled = scheduledSkillSet.has(w.target_skill.toLowerCase());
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
                          disabled={tpoActionBusy || isScheduled}
                          onClick={() => void handleScheduleWorkshop(w)}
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
                              <span>Saved &amp; Scheduled</span>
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

              {/* Persisted TPO Workshops Section */}
              {isTpo && (tpoWorkspace?.workshops?.length ?? 0) > 0 && (
                <div className="mt-5 border-t pt-4" style={{ borderColor: "var(--border)" }}>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--success)" }}>
                    Active Scheduled Workshops ({tpoWorkspace?.workshops.length})
                  </p>
                  <div className="space-y-2">
                    {tpoWorkspace?.workshops.map((ws) => (
                      <div
                        key={ws.id}
                        className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                        style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                      >
                        <div>
                          <p className="font-semibold">{ws.title}</p>
                          <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                            {ws.scheduled_date} · {ws.branch} · {ws.venue}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteWorkshop(ws.id)}
                          aria-label={`Delete ${ws.title}`}
                          className="cursor-pointer rounded-lg p-1.5 text-red-400 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {/* Anonymous Consented Student Survey */}
      {!loading && (
        <section className="glass-card p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            <h3 className="text-xl font-bold">Anonymous Student Skill Survey</h3>
          </div>
          <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
            Share your skills anonymously to improve your college&apos;s workshop plan. Zero personal details are collected.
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
      )}
    </div>
  );
}
