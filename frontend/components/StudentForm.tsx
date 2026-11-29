"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BarChart2,
  Briefcase,
  Calendar,
  Columns2,
  FileText,
  Plus,
  Sparkles,
  Wand2,
  X,
  Zap,
} from "lucide-react";

const HeroRadar3D = dynamic(() => import("./HeroRadar3D"), { ssr: false });

const ROLE_SUGGESTIONS: Record<string, string[]> = {
  "Web Developer": ["HTML", "CSS", "JavaScript", "React", "Tailwind CSS", "Node.js", "Git", "SQL", "Python"],
  "Data Analyst": ["Excel", "SQL", "Python", "Power BI", "Pandas", "Tableau", "Statistics"],
  "Software Engineer Intern": ["C++", "Java", "Python", "DSA", "Git", "SQL", "HTML", "CSS", "JavaScript"],
};

const KNOWN_RESUME_SKILLS: { pattern: RegExp; label: string }[] = [
  { pattern: /\bhtml5?\b/i, label: "HTML" },
  { pattern: /\bcss3?\b/i, label: "CSS" },
  { pattern: /\bjavascript\b|\bjs\b/i, label: "JavaScript" },
  { pattern: /\btypescript\b|\bts\b/i, label: "TypeScript" },
  { pattern: /\breact(\.js)?\b/i, label: "React" },
  { pattern: /\bnext(\.js)?\b/i, label: "Next.js" },
  { pattern: /\btailwind(\s*css)?\b/i, label: "Tailwind CSS" },
  { pattern: /\bnode(\.js)?\b/i, label: "Node.js" },
  { pattern: /\bexpress(\.js)?\b/i, label: "Express" },
  { pattern: /\bpython\b/i, label: "Python" },
  { pattern: /\bjava\b/i, label: "Java" },
  { pattern: /\bc\+\+\b|\bcpp\b/i, label: "C++" },
  { pattern: /\bsql\b|\bmysql\b|\bpostgres(ql)?\b/i, label: "SQL" },
  { pattern: /\bmongodb\b/i, label: "MongoDB" },
  { pattern: /\bgit\b|\bgithub\b/i, label: "Git" },
  { pattern: /\bdocker\b/i, label: "Docker" },
  { pattern: /\baws\b|\bamazon web services\b/i, label: "AWS" },
  { pattern: /\brest\s*apis?\b|\bapis?\b/i, label: "REST APIs" },
  { pattern: /\bexcel\b/i, label: "Excel" },
  { pattern: /\bpower\s*bi\b/i, label: "Power BI" },
  { pattern: /\btableau\b/i, label: "Tableau" },
  { pattern: /\bpandas\b/i, label: "Pandas" },
  { pattern: /\bnumpy\b/i, label: "NumPy" },
  { pattern: /\bmachine learning\b|\bml\b/i, label: "Machine Learning" },
  { pattern: /\bdsa\b|\bdata structures\b/i, label: "DSA" },
  { pattern: /\bfastapi\b/i, label: "FastAPI" },
  { pattern: /\bdjango\b/i, label: "Django" },
  { pattern: /\bfigma\b/i, label: "Figma" },
];

const HERO_LINE_1 = ["Colleges", "teach", "for", "the", "syllabus."];
const HERO_LINE_2 = ["Employers", "hire", "for", "the", "market."];

const HERO_STATS = [
  { label: "50+ Live Postings", sub: "LinkedIn & Google Jobs", icon: Briefcase },
  { label: "15 Top Skills", sub: "Weighted Market Demand", icon: BarChart2 },
  { label: "4-Week Roadmap", sub: "Verified Free Links", icon: Calendar },
];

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
}: StudentFormProps) {
  const [skillInput, setSkillInput] = useState("");
  const [skillError, setSkillError] = useState("");
  const [customRoleMode, setCustomRoleMode] = useState(false);
  const [customCityMode, setCustomCityMode] = useState(false);
  const [showResumeBox, setShowResumeBox] = useState(false);
  const [resumeText, setResumeText] = useState("");
  const [resumeImportedCount, setResumeImportedCount] = useState<number | null>(null);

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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addSkill(skillInput.replace(/,$/, ""));
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (skills.length === 0 && skillInput.trim()) {
      addSkill(skillInput);
    }
    onSubmit();
  };

  const extractFromResumeText = () => {
    const detected = KNOWN_RESUME_SKILLS.filter((item) => item.pattern.test(resumeText)).map(
      (item) => item.label
    );
    const existing = new Set(skills.map((s) => s.toLowerCase()));
    const fresh = detected.filter((d) => !existing.has(d.toLowerCase()));
    if (fresh.length > 0) {
      onChangeSkills([...skills, ...fresh]);
    }
    setResumeImportedCount(fresh.length);
  };

  const quickChips = ROLE_SUGGESTIONS[role] || ROLE_SUGGESTIONS["Web Developer"];

  const loadDemoPreset = () => {
    setCustomRoleMode(false);
    setCustomCityMode(false);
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
            className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium"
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
                  Select presets or type any custom role &amp; city in India.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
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
                  <span>Load Jaipur CSE Demo</span>
                </button>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div>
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

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="role-select"
                    className="block text-xs font-medium uppercase tracking-wider"
                    style={{ color: "var(--muted)" }}
                  >
                    Target Role
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomRoleMode((v) => !v)}
                    className="cursor-pointer text-[11px] font-medium hover:underline"
                    style={{ color: "var(--accent)" }}
                  >
                    {customRoleMode ? "Use preset" : "Custom role"}
                  </button>
                </div>
                {customRoleMode ? (
                  <input
                    id="role-select"
                    type="text"
                    value={role}
                    onChange={(e) => onChangeRole(e.target.value)}
                    placeholder="e.g. Backend Developer"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border px-3 text-sm"
                    style={{
                      background: "var(--surface)",
                      borderColor: "var(--primary)",
                      color: "var(--text)",
                    }}
                  />
                ) : (
                  <select
                    id="role-select"
                    value={roles.includes(role) ? role : roles[0]}
                    onChange={(e) => onChangeRole(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border px-3 text-sm"
                    style={{
                      background: "var(--surface)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  >
                    {roles.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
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
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium hover:underline"
                  style={{ color: "var(--accent)" }}
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{showResumeBox ? "Hide resume paste" : "Paste resume / bio to auto-detect"}</span>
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
                      className="rounded-xl border p-3"
                      style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                    >
                      <textarea
                        rows={3}
                        value={resumeText}
                        onChange={(e) => setResumeText(e.target.value)}
                        placeholder="Paste your resume summary, project bullet points, or LinkedIn skills here..."
                        className="w-full rounded-lg border px-3 py-2 text-xs"
                        style={{
                          background: "var(--elevated)",
                          borderColor: "var(--border)",
                          color: "var(--text)",
                        }}
                      />
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                          {resumeImportedCount === null
                            ? "Runs locally in your browser — zero personal data sent."
                            : resumeImportedCount > 0
                              ? `Added ${resumeImportedCount} newly detected skill(s)!`
                              : "No new skills detected beyond your current list."}
                        </span>
                        <button
                          type="button"
                          onClick={extractFromResumeText}
                          className="btn-secondary px-3 py-1 text-xs font-semibold"
                        >
                          Detect Skills
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="mt-2 flex gap-2">
                <input
                  id="skill-input"
                  type="text"
                  value={skillInput}
                  onChange={(e) => {
                    setSkillInput(e.target.value);
                    if (skillError) setSkillError("");
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a skill (e.g. React, SQL, Python) and press Enter"
                  className="min-h-[44px] flex-1 rounded-xl border px-3.5 text-sm"
                  style={{
                    background: "var(--surface)",
                    borderColor: skillError ? "var(--danger)" : "var(--border)",
                    color: "var(--text)",
                  }}
                />
                <button
                  type="button"
                  onClick={() => addSkill(skillInput)}
                  className="btn-secondary flex min-h-[44px] items-center gap-1.5 px-4 text-sm font-medium"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add</span>
                </button>
              </div>

              {skillError && (
                <p className="mt-1.5 text-xs" style={{ color: "var(--danger)" }}>
                  {skillError}
                </p>
              )}

              {/* Animated Skill Chips */}
              <div className="mt-3 flex min-h-[34px] flex-wrap gap-2" aria-label="Selected skills">
                {skills.length === 0 ? (
                  <span className="text-xs" style={{ color: "var(--muted)" }}>
                    No skills added yet—click suggestions below or type your own.
                  </span>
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

              {/* Quick-add role skill suggestions */}
              <div className="mt-4 border-t pt-3.5" style={{ borderColor: "var(--border)" }}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium" style={{ color: "var(--muted)" }}>
                    Suggested for {role || "target role"}:
                  </span>
                  {quickChips
                    .filter((chip) => !skills.some((s) => s.toLowerCase() === chip.toLowerCase()))
                    .map((chip) => (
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
                    ))}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Privacy-safe: only your skill list is analyzed; no names or contact details are collected.
              </p>
              <button
                type="submit"
                disabled={loading}
                className="btn-primary flex min-h-[46px] items-center gap-2 px-6 py-2.5 text-sm font-semibold"
              >
                <Zap className="h-4 w-4 text-cyan-200" aria-hidden="true" />
                <span>{loading ? "Analyzing Market..." : "Analyze Skill Gap"}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
