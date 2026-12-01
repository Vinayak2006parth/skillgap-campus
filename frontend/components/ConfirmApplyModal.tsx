"use client";

import { useState } from "react";
import { Building, Check, CheckCircle2, Copy, ExternalLink, IndianRupee, MapPin, Send, X } from "lucide-react";
import { applyToJob } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { ApplicationRecord } from "@/lib/types";

export function ConfirmApplyModal({ branch }: { branch: string }) {
  const { user, applyTarget, closeGuidedApply, addLoggedApplication, sendDesktopAlert } = useAuth();
  const [busy, setBusy] = useState(false);
  const [record, setRecord] = useState<ApplicationRecord | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState("");

  if (!applyTarget || !user) return null;

  const handleConfirmApply = async () => {
    setBusy(true);
    setErr("");
    try {
      const res = await applyToJob({
        user_id: user.user_id,
        student_name: user.full_name || user.email.split("@")[0],
        branch,
        college_code: user.college_code,
        job_id: applyTarget.job_id,
        title: applyTarget.title,
        company: applyTarget.company,
        location: applyTarget.location,
        apply_link: applyTarget.apply_link,
        salary_text: applyTarget.salary_text,
        match_percent: applyTarget.match_percent,
        matched_skills: applyTarget.matched_skills || [],
        missing_skills: applyTarget.missing_skills || [],
      });
      setRecord(res);
      addLoggedApplication(res);
      sendDesktopAlert(
        `Applied: ${applyTarget.title}`,
        `Saved pitch & logged application at ${applyTarget.company}.`
      );
      if (applyTarget.apply_link) {
        window.open(applyTarget.apply_link, "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not record application.");
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPitch = async () => {
    if (!record) return;
    try {
      await navigator.clipboard.writeText(record.pitch_text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleClose = () => {
    setRecord(null);
    setErr("");
    closeGuidedApply();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      style={{ background: "rgba(6, 9, 18, 0.72)", backdropFilter: "blur(6px)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-apply-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border p-6 shadow-2xl"
        style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{ background: "rgba(52, 211, 153, 0.16)", color: "var(--success)" }}
            >
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Guided Confirm &amp; Apply
            </span>
            <h2 id="confirm-apply-title" className="mt-2 text-lg font-bold">
              {applyTarget.title}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" style={{ color: "var(--muted)" }}>
              <span className="inline-flex items-center gap-1">
                <Building className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
                {applyTarget.company}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {applyTarget.location || "India"}
              </span>
              {applyTarget.salary_text && (
                <span className="tabular-nums inline-flex items-center gap-0.5 font-semibold" style={{ color: "var(--success)" }}>
                  <IndianRupee className="h-3 w-3" aria-hidden="true" />
                  {applyTarget.salary_text}
                </span>
              )}
            </div>
          </div>
          <button type="button" onClick={handleClose} aria-label="Close apply popup" className="btn-secondary p-1.5">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {!record ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border p-3.5 text-xs" style={{ background: "var(--elevated)", borderColor: "var(--border)" }}>
              <p className="font-semibold">
                Skill Match: <span className="tabular-nums" style={{ color: "var(--accent)" }}>{applyTarget.match_percent}%</span>
              </p>
              <p className="mt-1" style={{ color: "var(--muted)" }}>
                Clicking <strong>OK, Confirm &amp; Apply</strong> prepares your tailored recruiter intro pitch, logs this job in your personal tracker
                {user.college_code ? ` (and syncs status with ${user.college_code})` : ""}, and opens the application portal.
              </p>
            </div>

            {err && (
              <p className="text-xs font-medium" style={{ color: "var(--danger)" }}>
                {err}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={handleClose} className="btn-secondary px-4 py-2 text-xs font-semibold">
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmApply}
                className="btn-primary flex min-h-[40px] items-center gap-1.5 px-4 py-2 text-xs font-semibold"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{busy ? "Preparing..." : "OK, Confirm & Apply"}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="rounded-xl border p-3.5" style={{ background: "var(--elevated)", borderColor: "rgba(52, 211, 153, 0.35)" }}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold" style={{ color: "var(--success)" }}>
                  Application Logged &amp; Tailored Pitch Ready
                </p>
                <button
                  type="button"
                  onClick={handleCopyPitch}
                  className="btn-secondary flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                  <span>{copied ? "Copied" : "Copy Pitch"}</span>
                </button>
              </div>
              <pre
                className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed"
                style={{ color: "var(--text)" }}
              >
                {record.pitch_text}
              </pre>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {applyTarget.apply_link && (
                <a
                  href={applyTarget.apply_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary flex min-h-[38px] items-center gap-1.5 px-4 py-1.5 text-xs font-semibold"
                >
                  <span>Open Application Portal</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
              <button type="button" onClick={handleClose} className="btn-secondary px-4 py-2 text-xs font-semibold">
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
