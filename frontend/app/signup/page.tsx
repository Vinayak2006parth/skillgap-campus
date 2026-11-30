"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  Radar,
  User,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

export default function SignUpPage() {
  const router = useRouter();
  const { user, authReady, supabaseConfigured, signUpWithSupabase } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<"student" | "tpo">("student");
  const [collegeCode, setCollegeCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [nextPath, setNextPath] = useState("/");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const rawNext = params.get("next") || "/";
      if (rawNext.startsWith("/") && !rawNext.startsWith("//")) {
        setNextPath(rawNext);
      }
    }
  }, []);

  useEffect(() => {
    if (authReady && user) {
      router.replace(nextPath);
    }
  }, [authReady, user, router, nextPath]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    setSuccessMsg("");

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match. Please re-enter them.");
      return;
    }
    if (role === "tpo" && !collegeCode.trim()) {
      setError("Please enter your College Code (e.g. JECRC-2026) for TPO registration.");
      return;
    }

    setBusy(true);
    try {
      const res = await signUpWithSupabase({
        fullName: trimmedName,
        email: trimmedEmail,
        password,
        role,
        collegeCode: collegeCode.trim() ? collegeCode.trim().toUpperCase() : null,
      });

      if (res.needsEmailConfirmation) {
        setSuccessMsg(
          `Account created for ${res.email}! Please check your inbox and verify your email address before signing in.`
        );
        setPassword("");
        setConfirmPassword("");
      } else {
        setSuccessMsg("Account created successfully! Redirecting...");
        router.replace(nextPath);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!authReady || user) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-sm" style={{ color: "var(--muted)" }}>
          <Loader2 className="h-4 w-4 animate-spin text-indigo-400" aria-hidden="true" />
          <span>Checking authentication session...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <div
            className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-lg"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Radar className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            SkillGap <span className="gradient-text">Campus</span>
          </h1>
          <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
            Create your account to track live skill gaps &amp; career readiness
          </p>
        </div>

        <div
          className="rounded-2xl border p-6 shadow-2xl sm:p-7"
          style={{ background: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="mb-5">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{ background: "rgba(99, 102, 241, 0.16)", color: "var(--accent)" }}
            >
              <Lock className="h-3 w-3" aria-hidden="true" />
              Supabase Registration
            </span>
            <h2 className="mt-2.5 text-xl font-bold">Create your account</h2>
            <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
              Sign up as a student or placement cell officer.
            </p>
          </div>

          {!supabaseConfigured && (
            <div
              className="mb-4 flex items-start gap-2 rounded-xl border p-3 text-xs"
              style={{
                borderColor: "rgba(245, 158, 11, 0.35)",
                background: "rgba(245, 158, 11, 0.08)",
                color: "#fbbf24",
              }}
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Supabase keys are not configured yet. Add{" "}
                <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to <code>frontend/.env</code>.
              </span>
            </div>
          )}

          {/* Role Toggle */}
          <div
            className="mb-4 grid grid-cols-2 gap-1 rounded-xl border p-1"
            style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
          >
            <button
              type="button"
              onClick={() => {
                setRole("student");
                setError("");
              }}
              className="flex min-h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all"
              style={
                role === "student"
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
                setRole("tpo");
                setError("");
              }}
              className="flex min-h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all"
              style={
                role === "tpo"
                  ? { background: "var(--brand-gradient)", color: "#ffffff" }
                  : { color: "var(--muted)" }
              }
            >
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Placement Cell (TPO)</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            <div>
              <label
                htmlFor="signup-name"
                className="block text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--muted)" }}
              >
                Full Name
              </label>
              <div className="relative mt-1.5">
                <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 opacity-60" aria-hidden="true" />
                <input
                  id="signup-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Aarav Sharma"
                  className="min-h-[42px] w-full rounded-xl border pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500/50"
                  style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="signup-email"
                className="block text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--muted)" }}
              >
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 opacity-60" aria-hidden="true" />
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={role === "tpo" ? "tpo@college.ac.in" : "you@example.com"}
                  className="min-h-[42px] w-full rounded-xl border pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500/50"
                  style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
                />
              </div>
            </div>

            {role === "tpo" && (
              <div>
                <label
                  htmlFor="signup-college-code"
                  className="block text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--muted)" }}
                >
                  College Code
                </label>
                <input
                  id="signup-college-code"
                  type="text"
                  value={collegeCode}
                  onChange={(e) => setCollegeCode(e.target.value.toUpperCase())}
                  placeholder="e.g. JECRC-2026"
                  className="mt-1.5 min-h-[42px] w-full rounded-xl border px-3 text-sm uppercase outline-none focus:ring-2 focus:ring-indigo-500/50"
                  style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
                />
              </div>
            )}

            <div>
              <label
                htmlFor="signup-password"
                className="block text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--muted)" }}
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 opacity-60" aria-hidden="true" />
                <input
                  id="signup-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="min-h-[42px] w-full rounded-xl border pl-9 pr-10 text-sm outline-none focus:ring-2 focus:ring-indigo-500/50"
                  style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-2.5 cursor-pointer rounded-lg p-1 opacity-70 hover:opacity-100"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="signup-confirm-password"
                className="block text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--muted)" }}
              >
                Confirm Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 opacity-60" aria-hidden="true" />
                <input
                  id="signup-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="min-h-[42px] w-full rounded-xl border pl-9 pr-10 text-sm outline-none focus:ring-2 focus:ring-indigo-500/50"
                  style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                  className="absolute right-2.5 top-2.5 cursor-pointer rounded-lg p-1 opacity-70 hover:opacity-100"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border p-3 text-xs font-medium"
                style={{
                  borderColor: "rgba(239, 68, 68, 0.35)",
                  background: "rgba(239, 68, 68, 0.08)",
                  color: "var(--danger)",
                }}
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border p-3 text-xs font-medium"
                style={{
                  borderColor: "rgba(16, 185, 129, 0.35)",
                  background: "rgba(16, 185, 129, 0.1)",
                  color: "#34d399",
                }}
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="btn-primary flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-semibold disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Creating account...</span>
                </>
              ) : (
                <>
                  <span>Create Account</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          <div
            className="mt-5 border-t pt-4 text-center text-xs"
            style={{ borderColor: "var(--border)", color: "var(--muted)" }}
          >
            Already have an account?{" "}
            <Link
              href={nextPath !== "/" ? `/login?next=${encodeURIComponent(nextPath)}` : "/login"}
              className="font-semibold hover:underline"
              style={{ color: "var(--accent)" }}
            >
              Sign In
            </Link>
            <div className="mt-2">
              <Link href="/" className="hover:underline" style={{ color: "var(--muted)" }}>
                ← Back to Homepage
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
