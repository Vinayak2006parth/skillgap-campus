"use client";

import { useState } from "react";
import { Building2, CheckCircle2, GraduationCap, Lock, Mail, Sparkles, User, X } from "lucide-react";
import { useAuth } from "@/lib/auth";

interface AuthModalProps {
  currentRole: string;
  currentCity: string;
  currentBranch: string;
  currentSkills: string[];
}

export function AuthModal({
  currentRole,
  currentCity,
  currentBranch,
  currentSkills,
}: AuthModalProps) {
  const {
    authConfig,
    authModalOpen,
    authModalTab,
    authReason,
    inviteCollegeCode,
    closeAuthModal,
    setAuthModalTab,
    signIn,
    signInWithGoogleSupabase,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [linkCollege, setLinkCollege] = useState(false);
  const [collegeCode, setCollegeCode] = useState("");
  const [collegeName, setCollegeName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  if (!authModalOpen) return null;

  const effectiveCollegeCode = (collegeCode || inviteCollegeCode || "").trim().toUpperCase();
  const effectiveLinkCollege = linkCollege || Boolean(inviteCollegeCode);

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!email.trim() || !email.includes("@")) {
      setErr("Please enter a valid email address.");
      return;
    }
    if (authModalTab === "tpo" && !effectiveCollegeCode) {
      setErr("Enter a College Code (e.g. JECRC-2026) for Placement Cell access.");
      return;
    }
    setBusy(true);
    try {
      await signIn({
        email: email.trim(),
        fullName: fullName.trim(),
        role: authModalTab,
        collegeCode:
          authModalTab === "tpo"
            ? effectiveCollegeCode
            : effectiveLinkCollege && effectiveCollegeCode
              ? effectiveCollegeCode
              : null,
        collegeName: authModalTab === "tpo" ? collegeName.trim() : null,
        targetRole: currentRole,
        city: currentCity,
        branch: currentBranch,
        skills: currentSkills,
      });
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not complete sign in.");
    } finally {
      setBusy(false);
    }
  };

  const quickDemo = async (tab: "student" | "tpo") => {
    setErr("");
    setBusy(true);
    try {
      if (tab === "tpo") {
        await signIn({
          email: "tpo@jecrc.ac.in",
          fullName: "JECRC Placement Cell",
          role: "tpo",
          collegeCode: "JECRC-2026",
          collegeName: "JECRC University Jaipur",
          targetRole: currentRole,
          city: currentCity,
          branch: currentBranch,
          skills: currentSkills,
        });
      } else {
        await signIn({
          email: "student@skillgap.campus",
          fullName: "Demo Student",
          role: "student",
          collegeCode: linkCollege && collegeCode.trim() ? collegeCode.trim().toUpperCase() : null,
          targetRole: currentRole,
          city: currentCity,
          branch: currentBranch,
          skills: currentSkills,
        });
      }
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Sign in failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      style={{ background: "rgba(6, 9, 18, 0.72)", backdropFilter: "blur(6px)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl border p-6 shadow-2xl"
        style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{ background: "rgba(99, 102, 241, 0.16)", color: "var(--accent)" }}
            >
              <Lock className="h-3 w-3" aria-hidden="true" />
              {authConfig.supabase_configured ? "Supabase Auth" : "Quick Sign In"}
            </span>
            <h2 id="auth-modal-title" className="mt-2 text-xl font-bold">
              {authModalTab === "tpo" ? "Placement Cell (TPO) Portal" : "Sign in to SkillGap Campus"}
            </h2>
            {authReason ? (
              <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--accent)" }}>
                {authReason}
              </p>
            ) : (
              <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                {authModalTab === "tpo"
                  ? "Separate institutional workspace for college TPOs."
                  : "Keep your profile private, or link your college code if enrolled in a campus drive."}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close sign in dialog"
            className="btn-secondary p-1.5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* 2-Tab Role Switcher: Student vs Placement Cell TPO */}
        <div
          className="mt-4 grid grid-cols-2 gap-1 rounded-xl border p-1"
          style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
        >
          <button
            type="button"
            onClick={() => {
              setAuthModalTab("student");
              setErr("");
            }}
            className="flex min-h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all"
            style={
              authModalTab === "student"
                ? { background: "var(--brand-gradient)", color: "#ffffff" }
                : { color: "var(--muted)" }
            }
          >
            <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Student</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthModalTab("tpo");
              setErr("");
            }}
            className="flex min-h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all"
            style={
              authModalTab === "tpo"
                ? { background: "var(--brand-gradient)", color: "#ffffff" }
                : { color: "var(--muted)" }
            }
          >
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Placement Cell (TPO)</span>
          </button>
        </div>

        {authConfig.supabase_configured && (
          <button
            type="button"
            onClick={() => signInWithGoogleSupabase(authModalTab, collegeCode)}
            className="btn-secondary mt-4 flex min-h-[42px] w-full items-center justify-center gap-2 text-xs font-semibold"
          >
            <Sparkles className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <span>Continue with Google (Supabase)</span>
          </button>
        )}

        <form onSubmit={submitForm} className="mt-4 space-y-3">
          <div>
            <label htmlFor="auth-email" className="block text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
              {authModalTab === "tpo" ? "Official TPO Email" : "Email Address"}
            </label>
            <div className="relative mt-1">
              <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 opacity-60" aria-hidden="true" />
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={authModalTab === "tpo" ? "tpo@jecrc.ac.in" : "you@example.com"}
                className="min-h-[40px] w-full rounded-xl border pl-9 pr-3 text-sm"
                style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-name" className="block text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
              {authModalTab === "tpo" ? "College / University Name" : "Your Name (Optional)"}
            </label>
            <div className="relative mt-1">
              <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 opacity-60" aria-hidden="true" />
              <input
                id="auth-name"
                type="text"
                value={authModalTab === "tpo" ? collegeName : fullName}
                onChange={(e) =>
                  authModalTab === "tpo" ? setCollegeName(e.target.value) : setFullName(e.target.value)
                }
                placeholder={authModalTab === "tpo" ? "JECRC University Jaipur" : "e.g. Aarav Sharma"}
                className="min-h-[40px] w-full rounded-xl border pl-9 pr-3 text-sm"
                style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
              />
            </div>
          </div>

          {authModalTab === "tpo" ? (
            <div>
              <label htmlFor="tpo-code" className="block text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                Campus TPO Code
              </label>
              <input
                id="tpo-code"
                type="text"
                value={collegeCode || inviteCollegeCode || ""}
                onChange={(e) => setCollegeCode(e.target.value.toUpperCase())}
                placeholder="e.g. JECRC-2026"
                className="mt-1 min-h-[40px] w-full rounded-xl border px-3 text-sm uppercase"
                style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
              />
            </div>
          ) : (
            <div className="rounded-xl border px-3 py-2" style={{ borderColor: "var(--border)", background: "var(--elevated)" }}>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={effectiveLinkCollege}
                  onChange={(e) => setLinkCollege(e.target.checked)}
                  className="h-3.5 w-3.5 accent-indigo-500"
                />
                <span>Affiliated with a college Placement Cell? (Optional)</span>
              </label>
              {effectiveLinkCollege && (
                <input
                  type="text"
                  value={collegeCode || inviteCollegeCode || ""}
                  onChange={(e) => setCollegeCode(e.target.value.toUpperCase())}
                  placeholder="Enter College Code (e.g. JECRC-2026)"
                  className="mt-2 min-h-[36px] w-full rounded-lg border px-2.5 text-xs uppercase"
                  style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                />
              )}
            </div>
          )}

          {err && (
            <p className="text-xs font-medium" style={{ color: "var(--danger)" }}>
              {err}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn-primary flex min-h-[42px] w-full items-center justify-center gap-2 text-sm font-semibold"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>
              {busy
                ? "Signing in..."
                : authModalTab === "tpo"
                  ? "Enter Placement Cell Portal"
                  : "Continue"}
            </span>
          </button>
        </form>

        <div className="mt-3 flex items-center justify-between border-t pt-3 text-xs" style={{ borderColor: "var(--border)" }}>
          <button
            type="button"
            disabled={busy}
            onClick={() => void quickDemo(authModalTab)}
            className="cursor-pointer font-semibold hover:underline"
            style={{ color: "var(--accent)" }}
          >
            {authModalTab === "tpo" ? "1-Click Demo TPO (JECRC-2026)" : "1-Click Demo Student"}
          </button>
          <button
            type="button"
            onClick={closeAuthModal}
            className="cursor-pointer hover:underline"
            style={{ color: "var(--muted)" }}
          >
            Continue as Guest
          </button>
        </div>
      </div>
    </div>
  );
}
