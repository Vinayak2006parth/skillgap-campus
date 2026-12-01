"use client";

import dynamic from "next/dynamic";
import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BarChart2,
  Briefcase,
  Calendar, 
  ChevronDown,
  Columns2,
  FileSpreadsheet,
  FileText,
  Layers,
  Loader2,
  Sparkles,
  Upload,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { extractResumeSkillsFromFile, verifyLinkedInProfile } from "@/lib/api";
import type { LinkedInVerifyResponse } from "@/lib/types";
import { LinkedInVerificationPanel } from "./LinkedInVerificationPanel";


// import { extractResumeSkillsFromFile } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  getSuggestedSkillsForRole,
  searchRoles,
  SKILL_CATALOG,
  SKILL_CATEGORIES,
  type SkillCategory,
} from "@/lib/skillCatalog";
import { SkillInputAutocomplete } from "./SkillInputAutocomplete";

const HeroRadar3D = dynamic(() => import("./HeroRadar3D"), { ssr: false });

const KNOWN_RESUME_SKILLS: { pattern: RegExp; label: string }[] = [
  { pattern: /\bhtml5?\b/i, label: "HTML" },
  { pattern: /\bcss3?\b/i, label: "CSS" },
  { pattern: /\bjavascript\b|\bjs\b/i, label: "JavaScript" },
  { pattern: /\btypescript\b|\bts\b/i, label: "TypeScript" },
  { pattern: /\breact\s*native\b/i, label: "React Native" },
  { pattern: /\breact(\.js)?\b/i, label: "React" },
  { pattern: /\bnext(\.js)?\b/i, label: "Next.js" },
  { pattern: /\btailwind(\s*css)?\b/i, label: "Tailwind CSS" },
  { pattern: /\bnode(\.js)?\b/i, label: "Node.js" },
  { pattern: /\bexpress(\.js)?\b/i, label: "Express.js" },
  { pattern: /\bpython\b/i, label: "Python" },
  { pattern: /\bjava\b/i, label: "Java" },
  { pattern: /\bkotlin\b/i, label: "Kotlin" },
  { pattern: /\bflutter\b/i, label: "Flutter" },
  { pattern: /\bc\+\+\b|\bcpp\b/i, label: "C++" },
  { pattern: /\bsql\b|\bmysql\b|\bpostgres(ql)?\b/i, label: "SQL" },
  { pattern: /\bmongodb\b/i, label: "MongoDB" },
  { pattern: /\bgit\b|\bgithub\b/i, label: "Git" },
  { pattern: /\bdocker\b/i, label: "Docker" },
  { pattern: /\bkubernetes\b|\bk8s\b/i, label: "Kubernetes" },
  { pattern: /\bterraform\b/i, label: "Terraform" },
  { pattern: /\baws\b|\bamazon web services\b/i, label: "AWS" },
  { pattern: /\brest\s*apis?\b|\bapis?\b/i, label: "REST APIs" },
  { pattern: /\bexcel\b/i, label: "Excel" },
  { pattern: /\bpower\s*bi\b/i, label: "Power BI" },
  { pattern: /\btableau\b/i, label: "Tableau" },
  { pattern: /\bpandas\b/i, label: "Pandas" },
  { pattern: /\bnumpy\b/i, label: "NumPy" },
  { pattern: /\bmachine learning\b|\bml\b/i, label: "Machine Learning" },
  { pattern: /\bdeep learning\b/i, label: "Deep Learning" },
  { pattern: /\bpytorch\b/i, label: "PyTorch" },
  { pattern: /\btensorflow\b/i, label: "TensorFlow" },
  { pattern: /\blangchain\b/i, label: "LangChain" },
  { pattern: /\bselenium\b/i, label: "Selenium" },
  { pattern: /\bplaywright\b/i, label: "Playwright" },
  { pattern: /\bdsa\b|\bdata structures\b/i, label: "DSA" },
  { pattern: /\bfastapi\b/i, label: "FastAPI" },
  { pattern: /\bdjango\b/i, label: "Django" },
  { pattern: /\bfigma\b/i, label: "Figma" },
];

const HERO_LINE_1 = ["Colleges", "teach", "for", "the", "syllabus."];
const HERO_LINE_2 = ["Employers", "hire", "for", "the", "market."];

const HERO_STATS = [
  { label: "50+ Live Postings", sub: "LinkedIn & Google Jobs", icon: Briefcase },
  { label: "15+ Career Roles", sub: "SWE, Data, Cloud, AI & QA", icon: BarChart2 },
  { label: "4-Week Roadmap", sub: "Verified Free Links", icon: Calendar },
];

type SuggestionTab = "Role Fit" | SkillCategory;

interface StudentFormProps {
  roles: string[];
  cities: string[];
  branches: string[];
  branch: string;
  role: string;
  city: string;
  skills: string[];
  loading: boolean;
  onChangeBranch: (v: string) => void;
  onChangeRole: (v: string) => void;
  onChangeCity: (v: string) => void;
  onChangeSkills: (skills: string[]) => void;
  onSubmit: () => void;
  onOpenCompare?: () => void;
  onFindBestRole?: () => void;
  onOpenSheets?: () => void;
}

export function StudentForm({
  roles,
  cities,
  branches,
  branch,
  role,
  city,
  skills,
  loading,
  onChangeBranch,
  onChangeRole,
  onChangeCity,
  onChangeSkills,
  onSubmit,
  onOpenCompare,
  onFindBestRole,
  onOpenSheets,
}: StudentFormProps) {
  const { setResumeExcerpt } = useAuth();
  const [skillInput, setSkillInput] = useState("");
  const [skillError, setSkillError] = useState("");
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [roleFilterActive, setRoleFilterActive] = useState(false);
  const [roleActiveIdx, setRoleActiveIdx] = useState(0);
  const roleBlurRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roleInputRef = useRef<HTMLInputElement>(null);
  const [customCityMode, setCustomCityMode] = useState(false);
  const [showResumeBox, setShowResumeBox] = useState(false);
  const [resumeText, setResumeText] = useState("");
  const [resumeImportedCount, setResumeImportedCount] = useState<number | null>(null);
  const [resumeFileName, setResumeFileName] = useState("");
  const [resumeFileBase64, setResumeFileBase64] = useState<string | null>(null);
  const [resumeParsing, setResumeParsing] = useState(false);
  const [resumeParseErr, setResumeParseErr] = useState("");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [linkedinUrlError, setLinkedinUrlError] = useState("");
  const [linkedinPdfName, setLinkedinPdfName] = useState("");
  const [linkedinPdfBase64, setLinkedinPdfBase64] = useState<string | null>(null);
  const [linkedinFallbackText, setLinkedinFallbackText] = useState("");
  const [verifyingLinkedin, setVerifyingLinkedin] = useState(false);
  const [verifyError, setVerifyError] = useState("");
  const [linkedinResult, setLinkedinResult] = useState<LinkedInVerifyResponse | null>(null);
  const [awaitingReview, setAwaitingReview] = useState(false);
  const [suggestionTab, setSuggestionTab] = useState<SuggestionTab>("Role Fit");
  const [showAllSkillCategories, setShowAllSkillCategories] = useState(false);

  const addSkill = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSkillError(`"${clean}" is already in your skill list.`);
      return;
    }
    setSkillError("");
    onChangeSkills([...skills, clean]);
    setSkillInput("");
  };

  const removeSkill = (target: string) => {
    onChangeSkills(skills.filter((s) => s.toLowerCase() !== target.toLowerCase()));
  };

  const isValidLinkedInUrl = (raw: string): boolean => {
    const trimmed = raw.trim();
    if (!trimmed) return false;
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return /^https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[A-Za-z0-9\-_%]+(?:[/?#].*)?$/i.test(
      withProto
    );
  };

  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const idx = result.indexOf(",");
        resolve(idx >= 0 ? result.slice(idx + 1) : result);
      };
      reader.onerror = () => reject(new Error("Could not read file."));
      reader.readAsDataURL(file);
    });

  const handleSelectLinkedinPdf = async (file: File | null) => {
    if (!file) {
      setLinkedinPdfName("");
      setLinkedinPdfBase64(null);
      return;
    }
    try {
      const b64 = await fileToBase64(file);
      setLinkedinPdfName(file.name);
      setLinkedinPdfBase64(b64);
      setVerifyError("");
    } catch {
      setVerifyError("Could not read the uploaded LinkedIn PDF file.");
    }
  };

  const runLinkedInVerification = async (
    forceRefresh = false,
    proceedIfVerified = false
  ): Promise<void> => {
    setLinkedinUrlError("");
    setVerifyError("");

    if (!isValidLinkedInUrl(linkedinUrl)) {
      setLinkedinUrlError(
        "Please enter a valid LinkedIn profile URL (e.g. https://www.linkedin.com/in/your-username)."
      );
      return;
    }

    setVerifyingLinkedin(true);
    try {
      const res = await verifyLinkedInProfile({
        linkedin_url: linkedinUrl.trim(),
        resume_skills: skills,
        resume_text: resumeText,
        resume_filename: resumeFileName || null,
        resume_file_base64: resumeFileBase64,
        linkedin_pdf_filename: linkedinPdfName || null,
        linkedin_pdf_base64: linkedinPdfBase64,
        linkedin_fallback_text: linkedinFallbackText,
        force_refresh: forceRefresh,
      });
      setLinkedinResult(res);
      if (proceedIfVerified && res.overall_status === "Verified Match") {
        setAwaitingReview(false);
        onSubmit();
      } else {
        setAwaitingReview(true);
      }
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : "Could not verify LinkedIn profile."
      );
      setAwaitingReview(true);
    } finally {
      setVerifyingLinkedin(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (skills.length === 0 && skillInput.trim()) {
      addSkill(skillInput);
    }

    if (linkedinUrl.trim()) {
      await runLinkedInVerification(false, true);
      return;
    }

    onSubmit();
  };

  const mergeDetectedSkills = (detected: string[]) => {
    const existing = new Set(skills.map((s) => s.toLowerCase()));
    const fresh = detected.filter((d) => !existing.has(d.toLowerCase()));
    if (fresh.length > 0) {
      onChangeSkills([...skills, ...fresh]);
    }
    setResumeImportedCount(fresh.length);
  };

  const extractFromResumeText = (sourceText = resumeText) => {
    const detected = KNOWN_RESUME_SKILLS.filter((item) => item.pattern.test(sourceText)).map(
      (item) => item.label
    );
    if (sourceText.trim()) {
      setResumeExcerpt(sourceText.trim().slice(0, 900));
    }
    mergeDetectedSkills(detected);
  };

  const handleResumeFile = async (file: File) => {
    setResumeParseErr("");
    setResumeImportedCount(null);
    setResumeFileName(file.name);

    if (file.size > 5 * 1024 * 1024) {
      setResumeParseErr("File is larger than 5 MB. Please upload a smaller resume.");
      return;
    }

    const lowerName = file.name.toLowerCase();
    const isPlainText =
      lowerName.endsWith(".txt") ||
      lowerName.endsWith(".md") ||
      lowerName.endsWith(".csv") ||
      lowerName.endsWith(".rtf");

    setResumeParsing(true);
    try {
      const base64 = await fileToBase64(file);
      setResumeFileBase64(base64);

      const parsed = await extractResumeSkillsFromFile({
        filename: file.name,
        content_base64: base64,
      });
      if (parsed.extracted_chars === 0) {
        setResumeParseErr("No selectable text found in this file (scanned image PDFs are not supported).");
        return;
      }
      if (parsed.resume_summary) {
        setResumeExcerpt(parsed.resume_summary);
      }
      mergeDetectedSkills(parsed.detected_skills);
    } catch (err) {
      if (isPlainText) {
        try {
          const txt = await file.text();
          setResumeText(txt);
          extractFromResumeText(txt);
          return;
        } catch {
          // fall through to error message
        }
      }
      setResumeParseErr(
        err instanceof Error ? err.message : "Could not parse skills from this file."
      );
    } finally {
      setResumeParsing(false);
    }
  };

  const rolePreferredSkills = useMemo(() => getSuggestedSkillsForRole(role), [role]);

  const roleTypeaheadList = useMemo(
    () => searchRoles(roleFilterActive ? role : "", roles, 30),
    [roleFilterActive, role, roles]
  );

  const visibleQuickChips = useMemo(() => {
    const existingSet = new Set(skills.map((s) => s.toLowerCase()));
    if (suggestionTab === "Role Fit") {
      return rolePreferredSkills.filter((c) => !existingSet.has(c.toLowerCase()));
    }
    return SKILL_CATALOG.filter(
      (entry) => entry.category === suggestionTab && !existingSet.has(entry.name.toLowerCase())
    ).map((entry) => entry.name);
  }, [suggestionTab, rolePreferredSkills, skills]);

  const loadDemoPreset = () => {
    setRoleMenuOpen(false);
    setRoleFilterActive(false);
    setCustomCityMode(false);
    setSuggestionTab("Role Fit");
    onChangeBranch("CSE");
    onChangeRole("Web Developer");
    onChangeCity("Jaipur");
    onChangeSkills(["HTML", "CSS", "JavaScript", "Python"]);
    setSkillError("");
  };

  return (
    <section className="relative overflow-hidden py-10 sm:py-14">
      <HeroRadar3D />

      <div className="relative z-10 mx-auto max-w-[1200px] px-4 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full border px-3.5 py-1.5 text-center text-xs font-medium"
            style={{
              background: "var(--glass-bg)",
              borderColor: "var(--glass-border)",
              color: "var(--accent)",
            }}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Powered by Live Scrapingdog Job &amp; Search Intelligence</span>
          </motion.div>

          {/* Word-staggered animated hero headline */}
          <h1 className="mt-5 text-[32px] font-bold leading-[40px] sm:text-[48px] sm:leading-[56px]">
            {HERO_LINE_1.map((word, i) => (
              <motion.span
                key={`h1-${word}-${i}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 * i, duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="mr-[0.26em] inline-block"
              >
                {word}
              </motion.span>
            ))}{" "}
            <span className="inline-block">
              {HERO_LINE_2.map((word, i) => (
                <motion.span
                  key={`h2-${word}-${i}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: 0.05 * (HERO_LINE_1.length + i),
                    duration: 0.32,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="gradient-text mr-[0.26em] inline-block last:mr-0"
                >
                  {word}
                </motion.span>
              ))}
            </span>
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45, duration: 0.35 }}
            className="mt-4 text-base sm:text-lg"
            style={{ color: "var(--muted)" }}
          >
            Compare your current skills against live employer postings in Jaipur and across India—get
            your match score, missing skills backed by real jobs, and a 30-day roadmap.
          </motion.p>

          {/* Floating Hero Stats Row */}
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {HERO_STATS.map((stat, idx) => {
              const Icon = stat.icon;
              return (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: [0, -3, 0] }}
                  transition={{
                    opacity: { delay: 0.5 + idx * 0.08, duration: 0.35 },
                    y: {
                      delay: 0.8 + idx * 0.3,
                      duration: 3.6,
                      repeat: Infinity,
                      ease: "easeInOut",
                    },
                  }}
                  className="glass-card flex items-center gap-3 px-4 py-3 text-left"
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={{ background: "rgba(99, 102, 241, 0.16)", color: "var(--accent)" }}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold leading-tight">{stat.label}</p>
                    <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                      {stat.sub}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Form Card with animated gradient border */}
        <div className="gradient-border mx-auto mt-8 max-w-3xl">
          <form
            onSubmit={handleFormSubmit}
            className="glass-card-elevated relative z-10 p-6 sm:p-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold">Student Career Radar</h2>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  1. Pick Branch &amp; City → 2. Add Skills or Resume → 3. Get Match &amp; 30-Day Plan
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onOpenSheets && (
                  <button
                    type="button"
                    onClick={onOpenSheets}
                    className="btn-secondary flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
                    style={{ borderColor: "rgba(52, 211, 153, 0.45)", color: "var(--success)" }}
                    title="Connect & view your autonomous Student Google Sheet (Post Date, Approval, Company, Location, App ID, Job Type)"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Auto Google Sheet</span>
                  </button>
                )}
                {onOpenCompare && (
                  <button
                    type="button"
                    onClick={onOpenCompare}
                    className="btn-secondary flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
                  >
                    <Columns2 className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                    <span>Compare 2 Roles</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={loadDemoPreset}
                  className="btn-secondary flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
                  style={{ borderColor: "rgba(139, 92, 246, 0.45)" }}
                >
                  <Wand2 className="h-3.5 w-3.5 text-violet-400" aria-hidden="true" />
                  <span>Try Sample Profile</span>
                </button>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div className="min-w-0">
                <label
                  htmlFor="branch-select"
                  className="block text-xs font-medium uppercase tracking-wider"
                  style={{ color: "var(--muted)" }}
                >
                  Branch
                </label>
                <select
                  id="branch-select"
                  value={branch}
                  onChange={(e) => onChangeBranch(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border px-3 text-sm"
                  style={{
                    background: "var(--surface)",
                    borderColor: "var(--border)",
                    color: "var(--text)",
                  }}
                >
                  {branches.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative min-w-0">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="role-select"
                    className="block text-xs font-medium uppercase tracking-wider"
                    style={{ color: "var(--muted)" }}
                  >
                    Target Role
                  </label>
                  <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                    Type or pick
                  </span>
                </div>
                <div className="relative mt-1.5">
                  <input
                    ref={roleInputRef}
                    id="role-select"
                    type="text"
                    role="combobox"
                    aria-expanded={roleMenuOpen && roleTypeaheadList.length > 0}
                    aria-autocomplete="list"
                    aria-controls="role-suggestions-list"
                    value={role}
                    onFocus={() => {
                      if (roleBlurRef.current) clearTimeout(roleBlurRef.current);
                      setRoleFilterActive(false);
                      setRoleActiveIdx(0);
                      setRoleMenuOpen(true);
                    }}
                    onClick={() => {
                      if (roleBlurRef.current) clearTimeout(roleBlurRef.current);
                      setRoleMenuOpen(true);
                    }}
                    onBlur={() => {
                      roleBlurRef.current = setTimeout(() => {
                        setRoleMenuOpen(false);
                        setRoleFilterActive(false);
                      }, 150);
                    }}
                    onChange={(e) => {
                      onChangeRole(e.target.value);
                      setRoleFilterActive(true);
                      setRoleActiveIdx(0);
                      setRoleMenuOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown") {
                        if (roleTypeaheadList.length > 0) {
                          e.preventDefault();
                          setRoleMenuOpen(true);
                          setRoleActiveIdx((p) => (p + 1) % roleTypeaheadList.length);
                        }
                      } else if (e.key === "ArrowUp") {
                        if (roleTypeaheadList.length > 0) {
                          e.preventDefault();
                          setRoleMenuOpen(true);
                          setRoleActiveIdx(
                            (p) => (p - 1 + roleTypeaheadList.length) % roleTypeaheadList.length
                          );
                        }
                      } else if (e.key === "Escape") {
                        setRoleMenuOpen(false);
                      } else if (e.key === "Enter" && roleMenuOpen && roleTypeaheadList.length > 0 && roleFilterActive) {
                        e.preventDefault();
                        const chosen = roleTypeaheadList[Math.min(roleActiveIdx, roleTypeaheadList.length - 1)];
                        onChangeRole(chosen);
                        setRoleMenuOpen(false);
                        setRoleFilterActive(false);
                      }
                    }}
                    placeholder="Type or select role (e.g. DevOps, MERN)..."
                    className="min-h-[44px] w-full rounded-xl border py-2 pl-3 pr-14 text-sm"
                    style={{
                      background: "var(--surface)",
                      borderColor: roleMenuOpen ? "var(--primary)" : "var(--border)",
                      color: "var(--text)",
                    }}
                  />
                  <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
                    {role && (
                      <button
                        type="button"
                        aria-label="Clear target role"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          onChangeRole("");
                          setRoleFilterActive(false);
                          setRoleMenuOpen(true);
                          roleInputRef.current?.focus();
                        }}
                        className="cursor-pointer rounded-md p-1 opacity-70 hover:bg-white/10 hover:opacity-100"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Toggle role options"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setRoleFilterActive(false);
                        setRoleMenuOpen((prev) => !prev);
                        roleInputRef.current?.focus();
                      }}
                      className="cursor-pointer rounded-md p-1 opacity-80 hover:bg-white/10 hover:opacity-100"
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${roleMenuOpen ? "rotate-180" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <AnimatePresence>
                    {roleMenuOpen && roleTypeaheadList.length > 0 && (
                      <motion.ul
                        id="role-suggestions-list"
                        role="listbox"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.14 }}
                        className="themed-scrollbar absolute left-0 right-0 z-50 mt-1.5 max-h-60 overflow-y-auto rounded-xl border p-1 shadow-2xl"
                        style={{
                          background: "var(--surface)",
                          borderColor: "var(--border)",
                          boxShadow: "0 16px 40px rgba(0, 0, 0, 0.45)",
                        }}
                      >
                        {roleTypeaheadList.map((r, idx) => {
                          const isSelected = r.toLowerCase() === role.trim().toLowerCase();
                          const isHighlighted = idx === roleActiveIdx;
                          return (
                            <li
                              key={r}
                              role="option"
                              aria-selected={isSelected}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                onChangeRole(r);
                                setRoleMenuOpen(false);
                                setRoleFilterActive(false);
                              }}
                              onMouseEnter={() => setRoleActiveIdx(idx)}
                              className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors"
                              style={{
                                background: isHighlighted
                                  ? "rgba(99, 102, 241, 0.2)"
                                  : isSelected
                                    ? "rgba(34, 211, 238, 0.1)"
                                    : "transparent",
                                color: isSelected ? "var(--accent)" : "var(--text)",
                              }}
                            >
                              <span>{r}</span>
                              {isSelected && <span className="text-[10px]">Selected</span>}
                            </li>
                          );
                        })}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="city-select"
                    className="block text-xs font-medium uppercase tracking-wider"
                    style={{ color: "var(--muted)" }}
                  >
                    Target City
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomCityMode((v) => !v)}
                    className="cursor-pointer text-[11px] font-medium hover:underline"
                    style={{ color: "var(--accent)" }}
                  >
                    {customCityMode ? "Use preset" : "Custom city"}
                  </button>
                </div>
                {customCityMode ? (
                  <input
                    id="city-select"
                    type="text"
                    value={city}
                    onChange={(e) => onChangeCity(e.target.value)}
                    placeholder="e.g. Noida, Gurugram"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border px-3 text-sm"
                    style={{
                      background: "var(--surface)",
                      borderColor: "var(--primary)",
                      color: "var(--text)",
                    }}
                  />
                ) : (
                  <select
                    id="city-select"
                    value={cities.includes(city) ? city : cities[0]}
                    onChange={(e) => onChangeCity(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border px-3 text-sm"
                    style={{
                      background: "var(--surface)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  >
                    {cities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="mt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="skill-input"
                  className="block text-xs font-medium uppercase tracking-wider"
                  style={{ color: "var(--muted)" }}
                >
                  Your Current Skills ({skills.length})
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setShowResumeBox((v) => !v);
                    setResumeImportedCount(null);
                    setResumeParseErr("");
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium hover:underline"
                  style={{ color: "var(--accent)" }}
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{showResumeBox ? "Hide resume import" : "Upload or paste resume"}</span>
                </button>
              </div>

              <AnimatePresence>
                {showResumeBox && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mt-2 overflow-hidden"
                  >
                    <div
                      className="space-y-3 rounded-xl border p-3.5"
                      style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                    >
                      {/* File Explorer Upload / Drag & Drop Zone */}
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingFile(true);
                        }}
                        onDragLeave={() => setIsDraggingFile(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDraggingFile(false);
                          const dropped = e.dataTransfer.files?.[0];
                          if (dropped) void handleResumeFile(dropped);
                        }}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-3.5 py-3 transition-colors"
                        style={{
                          background: isDraggingFile ? "rgba(99, 102, 241, 0.14)" : "var(--elevated)",
                          borderColor: isDraggingFile ? "var(--accent)" : "var(--border)",
                        }}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                            style={{ background: "rgba(99, 102, 241, 0.16)", color: "var(--accent)" }}
                          >
                            {resumeParsing ? (
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <Upload className="h-4 w-4" aria-hidden="true" />
                            )}
                          </span>
                          <div>
                            <p className="text-xs font-semibold">
                              {resumeParsing
                                ? `Reading ${resumeFileName}...`
                                : resumeFileName
                                  ? `Loaded: ${resumeFileName}`
                                  : "Upload resume from your computer"}
                            </p>
                            <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                              Supports .pdf, .docx, .txt, .md (parsed in memory, never stored)
                            </p>
                          </div>
                        </div>

                        <div>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept=".pdf,.docx,.txt,.md,.rtf,.csv"
                            className="sr-only"
                            onChange={(e) => {
                              const picked = e.target.files?.[0];
                              if (picked) void handleResumeFile(picked);
                              e.target.value = "";
                            }}
                          />
                          <button
                            type="button"
                            disabled={resumeParsing}
                            onClick={() => fileInputRef.current?.click()}
                            className="btn-secondary flex min-h-[36px] items-center gap-1.5 px-3 py-1 text-xs font-semibold"
                          >
                            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Browse File</span>
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={3}
                        value={resumeText}
                        onChange={(e) => setResumeText(e.target.value)}
                        placeholder="Or paste your resume summary, project bullet points, or LinkedIn skills here..."
                        className="w-full rounded-lg border px-3 py-2 text-xs"
                        style={{
                          background: "var(--elevated)",
                          borderColor: "var(--border)",
                          color: "var(--text)",
                        }}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className="text-[11px]"
                          style={{ color: resumeParseErr ? "var(--danger)" : "var(--muted)" }}
                        >
                          {resumeParseErr
                            ? resumeParseErr
                            : resumeImportedCount === null
                              ? "Only matching technical skills are extracted — zero PII saved."
                              : resumeImportedCount > 0
                                ? `Added ${resumeImportedCount} newly detected skill(s)!`
                                : "No new skills detected beyond your current list."}
                        </span>
                        <button
                          type="button"
                          disabled={!resumeText.trim() || resumeParsing}
                          onClick={() => extractFromResumeText()}
                          className="btn-secondary px-3 py-1 text-xs font-semibold disabled:opacity-50"
                        >
                          Detect from Text
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="mt-2">
                <SkillInputAutocomplete
                  inputId="skill-input"
                  value={skillInput}
                  onChangeValue={(v) => {
                    setSkillInput(v);
                    if (skillError) setSkillError("");
                  }}
                  existingSkills={skills}
                  rolePreferredSkills={rolePreferredSkills}
                  onAddSkill={addSkill}
                  hasError={Boolean(skillError)}
                />
              </div>

              {skillError && (
                <p className="mt-1.5 text-xs" style={{ color: "var(--danger)" }}>
                  {skillError}
                </p>
              )}

              {/* Animated Skill Chips */}
              <div className="mt-3 flex min-h-[34px] flex-wrap items-center gap-2" aria-label="Selected skills">
                {skills.length === 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs" style={{ color: "var(--muted)" }}>
                      No skills added yet—type above, upload your resume, or
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeSkills(rolePreferredSkills.slice(0, 4))}
                      className="btn-secondary px-2.5 py-1 text-xs font-semibold"
                    >
                      + Add 4 Starter Skills
                    </button>
                  </div>
                ) : (
                  <AnimatePresence mode="popLayout">
                    {skills.map((skill) => (
                      <motion.span
                        key={skill}
                        layout
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.75 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="group inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-white shadow-sm"
                        style={{ background: "var(--primary)" }}
                      >
                        <span>{skill}</span>
                        <button
                          type="button"
                          onClick={() => removeSkill(skill)}
                          aria-label={`Remove ${skill}`}
                          className="cursor-pointer rounded-full p-0.5 opacity-80 transition-opacity hover:bg-white/20 hover:opacity-100"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </motion.span>
                    ))}
                  </AnimatePresence>
                )}
              </div>

              {/* Clean Suggested Skills Area (expandable categories) */}
              <div
                className="mt-4 rounded-xl border p-3.5"
                style={{ background: "var(--surface)", borderColor: "var(--border)" }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 text-xs font-semibold"
                    style={{ color: "var(--muted)" }}
                  >
                    <Layers className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                    Quick Add for {suggestionTab === "Role Fit" ? role || "Target Role" : suggestionTab}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllSkillCategories((v) => !v)}
                    className="cursor-pointer text-[11px] font-medium hover:underline"
                    style={{ color: "var(--accent)" }}
                  >
                    {showAllSkillCategories ? "Hide categories" : "More skill categories"}
                  </button>
                </div>

                {showAllSkillCategories && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {(["Role Fit", ...SKILL_CATEGORIES] as SuggestionTab[]).map((tab) => {
                      const active = suggestionTab === tab;
                      return (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setSuggestionTab(tab)}
                          className="cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors"
                          style={
                            active
                              ? { background: "var(--brand-gradient)", color: "#ffffff" }
                              : {
                                  background: "var(--elevated)",
                                  color: "var(--muted)",
                                  border: "1px solid var(--border)",
                                }
                          }
                        >
                          {tab === "Role Fit" ? `★ ${role || "Role"} Fit` : tab}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {visibleQuickChips.length === 0 ? (
                    <span className="text-xs" style={{ color: "var(--success)" }}>
                      All suggested skills in this track are already added!
                    </span>
                  ) : (
                    visibleQuickChips.map((chip) => (
                      <motion.button
                        key={chip}
                        type="button"
                        whileHover={{ y: -2, scale: 1.04 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => addSkill(chip)}
                        className="cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors hover:border-indigo-400"
                        style={{
                          borderColor: "var(--border)",
                          background: "var(--elevated)",
                          color: "var(--text)",
                        }}
                      >
                        + {chip}
                      </motion.button>
                    ))
                  )}
                </div>
              </div>
            </div>

        
            {/* <LinkedInVerificationPanel
              linkedinUrl={linkedinUrl}
              linkedinUrlError={linkedinUrlError}
              onChangeLinkedinUrl={(val) => {
                setLinkedinUrl(val);
                setLinkedinUrlError("");
                setLinkedinResult(null);
                setAwaitingReview(false);
              }}
              linkedinPdfName={linkedinPdfName}
              onSelectLinkedinPdf={(file) => void handleSelectLinkedinPdf(file)}
              linkedinFallbackText={linkedinFallbackText}
              onChangeLinkedinFallbackText={setLinkedinFallbackText}
              verifying={verifyingLinkedin}
              verifyError={verifyError}
              result={linkedinResult}
              awaitingReview={awaitingReview}
              onVerifyOnly={(force) => void runLinkedInVerification(Boolean(force), false)}
              onProceedToAnalysis={() => {
                setAwaitingReview(false);
                onSubmit();
              }}
            /> */}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Privacy-safe: only your skill list is analyzed; no names or contact details are collected.
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                {onFindBestRole && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={onFindBestRole}
                    className="btn-secondary flex min-h-[46px] items-center gap-2 px-4 py-2.5 text-sm font-semibold"
                    style={{ borderColor: "rgba(34, 211, 238, 0.5)", color: "var(--accent)" }}
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Not sure? Find Best Role</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={loading || verifyingLinkedin}
                  className="btn-primary flex min-h-[46px] items-center gap-2 px-6 py-2.5 text-sm font-semibold"
                >
                  <Zap className="h-4 w-4 text-cyan-200" aria-hidden="true" />
                  <span>
                    {verifyingLinkedin
                      ? "Verifying LinkedIn..."
                      : loading
                        ? "Checking Market..."
                        : "Check My Skill Gap"}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
