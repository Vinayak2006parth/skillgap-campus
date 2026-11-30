"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  HelpCircle,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import type { LinkedInVerifyResponse, VerificationStatus } from "@/lib/types";

interface LinkedInVerificationPanelProps {
  linkedinUrl: string;
  linkedinUrlError: string;
  onChangeLinkedinUrl: (url: string) => void;
  linkedinPdfName: string;
  onSelectLinkedinPdf: (file: File | null) => void;
  linkedinFallbackText: string;
  onChangeLinkedinFallbackText: (text: string) => void;
  verifying: boolean;
  verifyError: string;
  result: LinkedInVerifyResponse | null;
  awaitingReview: boolean;
  onVerifyOnly: (forceRefresh?: boolean) => void;
  onProceedToAnalysis: () => void;
}

const STATUS_STYLE: Record<
  VerificationStatus,
  { bg: string; border: string; text: string }
> = {
  "Verified Match": {
    bg: "rgba(16, 185, 129, 0.12)",
    border: "rgba(16, 185, 129, 0.4)",
    text: "#34d399",
  },
  "Partial Match": {
    bg: "rgba(245, 158, 11, 0.12)",
    border: "rgba(245, 158, 11, 0.4)",
    text: "#fbbf24",
  },
  Mismatch: {
    bg: "rgba(239, 68, 68, 0.12)",
    border: "rgba(239, 68, 68, 0.4)",
    text: "#f87171",
  },
  "Not Found": {
    bg: "rgba(148, 163, 184, 0.14)",
    border: "rgba(148, 163, 184, 0.35)",
    text: "#cbd5e1",
  },
  "Unable to Verify": {
    bg: "rgba(249, 115, 22, 0.12)",
    border: "rgba(249, 115, 22, 0.4)",
    text: "#fb923c",
  },
};

function StatusIcon({ status }: { status: VerificationStatus }) {
  if (status === "Verified Match") return <CheckCircle2 className="h-4 w-4" aria-hidden="true" />;
  if (status === "Partial Match") return <AlertTriangle className="h-4 w-4" aria-hidden="true" />;
  if (status === "Mismatch") return <XCircle className="h-4 w-4" aria-hidden="true" />;
  if (status === "Unable to Verify") return <AlertCircle className="h-4 w-4" aria-hidden="true" />;
  return <HelpCircle className="h-4 w-4" aria-hidden="true" />;
}

export function LinkedInVerificationPanel({
  linkedinUrl,
  linkedinUrlError,
  onChangeLinkedinUrl,
  linkedinPdfName,
  onSelectLinkedinPdf,
  linkedinFallbackText,
  onChangeLinkedinFallbackText,
  verifying,
  verifyError,
  result,
  awaitingReview,
  onVerifyOnly,
  onProceedToAnalysis,
}: LinkedInVerificationPanelProps) {
  const [showFallback, setShowFallback] = useState(false);
  const pdfRef = useRef<HTMLInputElement>(null);

  const fallbackVisible =
    showFallback || result?.overall_status === "Unable to Verify" || Boolean(linkedinPdfName);

  return (
    <div
      className="mt-5 rounded-2xl border p-4"
      style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor="linkedin-url"
          className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider"
          style={{ color: "var(--muted)" }}
        >
          <Link2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
          <span>LinkedIn Profile URL</span>
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFallback((v) => !v)}
            className="cursor-pointer text-xs font-medium hover:underline"
            style={{ color: "var(--muted)" }}
          >
            {fallbackVisible ? "Hide PDF / text fallback" : "Use LinkedIn PDF fallback"}
          </button>
          {linkedinUrl.trim() && (
            <button
              type="button"
              disabled={verifying}
              onClick={() => onVerifyOnly(false)}
              className="btn-secondary flex min-h-[30px] items-center gap-1.5 px-2.5 py-1 text-xs font-semibold"
            >
              {verifying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              )}
              <span>{verifying ? "Verifying..." : "Verify Profile"}</span>
            </button>
          )}
        </div>
      </div>

      <div className="relative mt-2">
        <Link2
          className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-sky-400 opacity-80"
          aria-hidden="true"
        />
        <input
          id="linkedin-url"
          type="url"
          value={linkedinUrl}
          onChange={(e) => onChangeLinkedinUrl(e.target.value)}
          placeholder="https://www.linkedin.com/in/your-username"
          className="min-h-[42px] w-full rounded-xl border pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-sky-500/40"
          style={{
            background: "var(--surface)",
            borderColor: linkedinUrlError ? "var(--danger)" : "var(--border)",
            color: "var(--text)",
          }}
        />
      </div>

      <p className="mt-1.5 text-[11px]" style={{ color: "var(--muted)" }}>
        When provided, your resume is cross-checked against retrieved LinkedIn profile details before analysis.
      </p>

      {linkedinUrlError && (
        <p className="mt-1.5 text-xs font-medium" style={{ color: "var(--danger)" }}>
          {linkedinUrlError}
        </p>
      )}

      {verifyError && (
        <p className="mt-2 text-xs font-medium" style={{ color: "var(--danger)" }}>
          {verifyError}
        </p>
      )}

      {fallbackVisible && (
        <div
          className="mt-3 space-y-2.5 rounded-xl border p-3"
          style={{ background: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold">
              LinkedIn Profile PDF or Text Fallback
            </span>
            <div className="flex items-center gap-2">
              <input
                ref={pdfRef}
                type="file"
                accept=".pdf,.txt"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  onSelectLinkedinPdf(file);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => pdfRef.current?.click()}
                className="btn-secondary flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium"
              >
                <Upload className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                <span>{linkedinPdfName ? `PDF: ${linkedinPdfName}` : "Upload LinkedIn PDF"}</span>
              </button>
              {linkedinPdfName && (
                <button
                  type="button"
                  onClick={() => onSelectLinkedinPdf(null)}
                  className="text-xs hover:underline"
                  style={{ color: "var(--muted)" }}
                >
                  Clear
                </button>
              )}
            </div>
          </div>
          <textarea
            rows={3}
            value={linkedinFallbackText}
            onChange={(e) => onChangeLinkedinFallbackText(e.target.value)}
            placeholder="Or paste your LinkedIn profile summary, experience, education, skills, and certifications here if direct access is restricted..."
            className="w-full rounded-lg border p-2.5 text-xs outline-none"
            style={{
              background: "var(--elevated)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          />
        </div>
      )}

      {result && (
        <div
          className="mt-3 space-y-3 rounded-xl border p-3.5"
          style={{ background: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold"
                style={{
                  background: STATUS_STYLE[result.overall_status].bg,
                  borderColor: STATUS_STYLE[result.overall_status].border,
                  color: STATUS_STYLE[result.overall_status].text,
                }}
              >
                <StatusIcon status={result.overall_status} />
                <span>{result.overall_status}</span>
              </span>
              <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                Source:{" "}
                {result.source === "scrapingdog_live"
                  ? "Live LinkedIn Data"
                  : result.source === "scrapingdog_cached"
                    ? "Cached LinkedIn Data"
                    : result.source === "linkedin_pdf_fallback"
                      ? "LinkedIn PDF Export"
                      : result.source === "linkedin_text_fallback"
                        ? "Fallback Profile Input"
                        : "Unavailable"}
              </span>
            </div>
            {result.profile?.profile_url && (
              <a
                href={result.profile.profile_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium hover:underline"
                style={{ color: "var(--accent)" }}
              >
                <span>Open Profile</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>

          <p className="text-xs leading-relaxed" style={{ color: "var(--text)" }}>
            {result.summary_message}
          </p>

          {result.profile && (
            <div
              className="rounded-lg border px-3 py-2 text-xs"
              style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
            >
              <div className="font-semibold">
                {result.profile.name || "LinkedIn Profile"}
                {result.profile.headline ? ` — ${result.profile.headline}` : ""}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px]" style={{ color: "var(--muted)" }}>
                <span>Skills: {result.profile.skills.length}</span>
                <span>Experience: {result.profile.experience.length}</span>
                <span>Education: {result.profile.education.length}</span>
                <span>Certifications: {result.profile.certifications.length}</span>
                <span>Projects: {result.profile.projects.length}</span>
              </div>
            </div>
          )}

          {result.checks.length > 0 && (
            <div className="space-y-2">
              {result.checks.map((item) => (
                <div
                  key={item.category}
                  className="rounded-lg border p-2.5 text-xs"
                  style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{item.category}</span>
                    <span
                      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        background: STATUS_STYLE[item.status].bg,
                        borderColor: STATUS_STYLE[item.status].border,
                        color: STATUS_STYLE[item.status].text,
                      }}
                    >
                      <StatusIcon status={item.status} />
                      <span>{item.status}</span>
                    </span>
                  </div>
                  <p className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>
                    {item.evidence}
                  </p>
                  {item.matched_items.length > 0 && (
                    <p className="mt-1 text-[11px]" style={{ color: "#34d399" }}>
                      Matched: {item.matched_items.join(", ")}
                    </p>
                  )}
                  {item.review_items.length > 0 && (
                    <p className="mt-1 text-[11px]" style={{ color: "#fbbf24" }}>
                      Requires review: {item.review_items.join(", ")}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <p className="flex items-start gap-1.5 text-[11px]" style={{ color: "var(--muted)" }}>
            <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{result.disclaimer}</span>
          </p>

          {awaitingReview && (
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={verifying}
                onClick={() => onVerifyOnly(true)}
                className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry Verification</span>
              </button>
              <button
                type="button"
                onClick={onProceedToAnalysis}
                className="btn-primary px-4 py-1.5 text-xs font-semibold"
              >
                {result.overall_status === "Unable to Verify"
                  ? "Continue Without LinkedIn Verification"
                  : "Review Complete — Proceed to Analysis"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
