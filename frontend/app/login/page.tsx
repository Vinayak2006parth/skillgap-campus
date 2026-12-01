"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Radar,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const { user, authReady, supabaseConfigured, signInWithSupabase, signInWithGoogleSupabase } =
    useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }

    setBusy(true);
    try {
      await signInWithSupabase({
        email: trimmedEmail,
        password,
      });
      router.replace(nextPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in. Please try again.");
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
            Live Job Market Radar for Students &amp; Placement Cells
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
              Supabase Authentication
            </span>
            <h2 className="mt-2.5 text-xl font-bold">Welcome back</h2>
            <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
              Sign in with your email and password to access your career radar &amp; dashboard.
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

          {supabaseConfigured && (
            <>
              {/* <button
                type="button"
                disabled={busy}
                onClick={() => void signInWithGoogleSupabase("student")}
                className="btn-secondary flex min-h-[42px] w-full items-center justify-center gap-2 text-xs font-semibold"
              >
                <Sparkles className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                <span>Continue with Google</span>
              </button> */}
              {/* <div className="my-4 flex items-center gap-3">
                <div className="h-px flex-1" style={{ background: "var(--border)" }} />
                <span className="text-[11px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                  or email
                </span>
                <div className="h-px flex-1" style={{ background: "var(--border)" }} />
              </div> */}
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-email"
                className="block text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--muted)" }}
              >
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 opacity-60" aria-hidden="true" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="min-h-[42px] w-full rounded-xl border pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500/50"
                  style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--muted)" }}
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 opacity-60" aria-hidden="true" />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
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

            <button
              type="submit"
              disabled={busy}
              className="btn-primary flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-semibold disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          <div
            className="mt-5 border-t pt-4 text-center text-xs"
            style={{ borderColor: "var(--border)", color: "var(--muted)" }}
          >
            Don&apos;t have an account?{" "}
            <Link
              href={nextPath !== "/" ? `/signup?next=${encodeURIComponent(nextPath)}` : "/signup"}
              className="font-semibold hover:underline"
              style={{ color: "var(--accent)" }}
            >
              Create an account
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
