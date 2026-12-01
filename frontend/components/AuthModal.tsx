"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  User,
  X,
} from "lucide-react";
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
    supabaseConfigured,
    authModalOpen,
    authModalTab,
    authReason,
    inviteCollegeCode,
    closeAuthModal,
    setAuthModalTab,
    signInWithSupabase,
    signUpWithSupabase,
    signInWithGoogleSupabase,
  } = useAuth();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [linkCollege, setLinkCollege] = useState(false);
  const [collegeCode, setCollegeCode] = useState("");
  const [collegeName, setCollegeName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  if (!authModalOpen) return null;

  const effectiveCollegeCode = (collegeCode || inviteCollegeCode || "").trim().toUpperCase();
  const effectiveLinkCollege = linkCollege || Boolean(inviteCollegeCode);

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErr("");
    setSuccessMsg("");

    if (!email.trim() || !email.includes("@")) {
      setErr("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setErr("Please enter your password.");
      return;
    }
    if (mode === "signup") {
      if (fullName.trim().length < 2) {
        setErr("Please enter your full name (at least 2 characters).");
        return;
      }
      if (password.length < 6) {
        setErr("Password must be at least 6 characters long.");
        return;
      }
      if (password !== confirmPassword) {
        setErr("Passwords do not match.");
        return;
      }
    }
    if (authModalTab === "tpo" && !effectiveCollegeCode) {
      setErr("Enter a College Code (e.g. JECRC-2026) for Placement Cell access.");
      return;
    }

    setBusy(true);
    try {
      const resolvedCode =
        authModalTab === "tpo"
          ? effectiveCollegeCode
          : effectiveLinkCollege && effectiveCollegeCode
            ? effectiveCollegeCode
            : null;

      if (mode === "signup") {
        const res = await signUpWithSupabase({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          role: authModalTab,
          collegeCode: resolvedCode,
          collegeName: authModalTab === "tpo" ? collegeName.trim() : null,
          targetRole: currentRole,
          city: currentCity,
          branch: currentBranch,
          skills: currentSkills,
        });
        if (res.needsEmailConfirmation) {
          setSuccessMsg(
            `Account created for ${res.email}! Check your inbox to verify your email before signing in.`
          );
          setPassword("");
          setConfirmPassword("");
        }
      } else {
        await signInWithSupabase({
          email: email.trim(),
          password,
          role: authModalTab,
          collegeCode: resolvedCode,
          collegeName: authModalTab === "tpo" ? collegeName.trim() : null,
          targetRole: currentRole,
          city: currentCity,
          branch: currentBranch,
          skills: currentSkills,
        });
      }
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not complete authentication.");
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
              Supabase Auth
            </span>
            <h2 id="auth-modal-title" className="mt-2 text-xl font-bold">
              {authModalTab === "tpo"
                ? "Placement Cell (TPO) Portal"
                : mode === "signup"
                  ? "Create SkillGap Account"
                  : "Sign in to SkillGap Campus"}
            </h2>
            {authReason ? (
              <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--accent)" }}>
                {authReason}
              </p>
            ) : (
              <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                {authModalTab === "tpo"
                  ? "Separate institutional workspace for college TPOs."
                  : "Authenticate with your Supabase account to continue."}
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

        {supabaseConfigured && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void signInWithGoogleSupabase(authModalTab, collegeCode)}
            className="btn-secondary mt-4 flex min-h-[42px] w-full items-center justify-center gap-2 text-xs font-semibold"
          >
            <Sparkles className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <span>Continue with Google (Supabase)</span>
          </button>
        )}

        <form onSubmit={submitForm} className="mt-4 space-y-3" noValidate>
          {mode === "signup" && (
            <div>
              <label
                htmlFor="auth-name"
                className="block text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--muted)" }}
              >
                {authModalTab === "tpo" ? "College / University Name" : "Full Name"}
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
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--muted)" }}
            >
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
            <label
              htmlFor="auth-password"
              className="block text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--muted)" }}
            >
              Password
            </label>
            <div className="relative mt-1">
              <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 opacity-60" aria-hidden="true" />
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "At least 6 characters" : "Enter your password"}
                className="min-h-[40px] w-full rounded-xl border pl-9 pr-10 text-sm"
                style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-2.5 cursor-pointer rounded-lg p-1 opacity-70 hover:opacity-100"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {mode === "signup" && (
            <div>
              <label
                htmlFor="auth-confirm-password"
                className="block text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--muted)" }}
              >
                Confirm Password
              </label>
              <div className="relative mt-1">
                <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 opacity-60" aria-hidden="true" />
                <input
                  id="auth-confirm-password"
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="min-h-[40px] w-full rounded-xl border pl-9 pr-3 text-sm"
                  style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
                />
              </div>
            </div>
          )}

          {authModalTab === "tpo" ? (
            <div>
              <label
                htmlFor="tpo-code"
                className="block text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--muted)" }}
              >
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
          {successMsg && (
            <p className="text-xs font-medium" style={{ color: "#34d399" }}>
              {successMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn-primary flex min-h-[42px] w-full items-center justify-center gap-2 text-sm font-semibold disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
            <span>
              {busy
                ? mode === "signup"
                  ? "Creating account..."
                  : "Signing in..."
                : mode === "signup"
                  ? "Create Account"
                  : authModalTab === "tpo"
                    ? "Enter Placement Cell Portal"
                    : "Sign In"}
            </span>
          </button>
        </form>

        <div className="mt-3 flex items-center justify-between border-t pt-3 text-xs" style={{ borderColor: "var(--border)" }}>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setMode((prev) => (prev === "signin" ? "signup" : "signin"));
              setErr("");
              setSuccessMsg("");
            }}
            className="cursor-pointer font-semibold hover:underline"
            style={{ color: "var(--accent)" }}
          >
            {mode === "signin" ? "Need an account? Sign Up" : "Already have an account? Sign In"}
          </button>
          <Link
            href={mode === "signin" ? "/login" : "/signup"}
            onClick={closeAuthModal}
            className="hover:underline"
            style={{ color: "var(--muted)" }}
          >
            Open full page →
          </Link>
        </div>
      </div>
    </div>
  );
}
