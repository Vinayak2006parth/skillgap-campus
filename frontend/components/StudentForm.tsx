"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { ArrowRight, Plus, Sparkles, X } from "lucide-react";

const HeroRadar3D = dynamic(() => import("./HeroRadar3D"), { ssr: false });

const ROLE_SUGGESTIONS: Record<string, string[]> = {
  "Web Developer": ["HTML", "CSS", "JavaScript", "React", "Tailwind CSS", "Node.js", "Git", "SQL", "Python"],
  "Data Analyst": ["Excel", "SQL", "Python", "Power BI", "Pandas", "Tableau", "Statistics"],
  "Software Engineer Intern": ["C++", "Java", "Python", "DSA", "Git", "SQL", "HTML", "CSS", "JavaScript"],
};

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
}: StudentFormProps) {
  const [skillInput, setSkillInput] = useState("");
  const [skillError, setSkillError] = useState("");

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

  const quickChips = ROLE_SUGGESTIONS[role] || ROLE_SUGGESTIONS["Web Developer"];

  const loadDemoPreset = () => {
    onChangeBranch("CSE");
    onChangeRole("Web Developer");
    onChangeCity("Jaipur");
    onChangeSkills(["HTML", "CSS", "JavaScript", "Python"]);
    setSkillError("");
  };

  return (
    <section className="relative overflow-hidden py-10 sm:py-16">
      <HeroRadar3D />

      <div className="relative z-10 mx-auto max-w-[1200px] px-4 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <div
            className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium"
            style={{
              background: "var(--glass-bg)",
              borderColor: "var(--glass-border)",
              color: "var(--accent)",
            }}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Powered by Live Scrapingdog Job & Search Intelligence</span>
          </div>

          <h1 className="mt-5 text-[32px] font-bold leading-[40px] sm:text-[48px] sm:leading-[56px]">
            Colleges teach for the syllabus.{" "}
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: "var(--brand-gradient)" }}
            >
              Employers hire for the market.
            </span>
          </h1>

          <p className="mt-4 text-base sm:text-lg" style={{ color: "var(--muted)" }}>
            Compare your current skills against live employer postings in Jaipur and across India—get
            your match score, missing skills backed by real jobs, and a 30-day roadmap.
          </p>
        </div>

        <form
          onSubmit={handleFormSubmit}
          className="glass-card mx-auto mt-8 max-w-3xl p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold">Student Career Radar</h2>
            <button
              type="button"
              onClick={loadDemoPreset}
              className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs font-medium"
            >
              Load Jaipur CSE Demo Profile
            </button>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="branch-select" className="block text-xs font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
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
              <label htmlFor="role-select" className="block text-xs font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                Target Role
              </label>
              <select
                id="role-select"
                value={role}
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
            </div>

            <div>
              <label htmlFor="city-select" className="block text-xs font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                Target City
              </label>
              <select
                id="city-select"
                value={city}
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
            </div>
          </div>

          <div className="mt-5">
            <label htmlFor="skill-input" className="block text-xs font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
              Your Current Skills
            </label>
            <div className="mt-1.5 flex gap-2">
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

            {/* Selected Skill Chips */}
            <div className="mt-3 flex flex-wrap gap-2" aria-label="Selected skills">
              {skills.length === 0 ? (
                <span className="text-xs" style={{ color: "var(--muted)" }}>
                  No skills added yet—click suggestions below or type your own.
                </span>
              ) : (
                skills.map((skill) => (
                  <span
                    key={skill}
                    className="group inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-white transition-transform hover:scale-105"
                    style={{ background: "var(--primary)" }}
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => removeSkill(skill)}
                      aria-label={`Remove ${skill}`}
                      className="cursor-pointer rounded-full p-0.5 opacity-80 hover:bg-white/20 hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))
              )}
            </div>

            {/* Quick-add role skill suggestions */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs" style={{ color: "var(--muted)" }}>
                Quick add:
              </span>
              {quickChips
                .filter((chip) => !skills.some((s) => s.toLowerCase() === chip.toLowerCase()))
                .map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => addSkill(chip)}
                    className="cursor-pointer rounded-full border px-3 py-1 text-xs transition-transform hover:scale-105"
                    style={{
                      borderColor: "var(--border)",
                      background: "var(--elevated)",
                      color: "var(--text)",
                    }}
                  >
                    + {chip}
                  </button>
                ))}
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
              <span>{loading ? "Analyzing Market..." : "Analyze Skill Gap"}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
