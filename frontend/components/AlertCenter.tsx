"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, BellRing, Bot, CheckCircle2, Rocket, Sparkles, TrendingUp, Zap } from "lucide-react";
import { useAuth } from "@/lib/auth";

interface AlertCenterProps {
  role: string;
  city: string;
  skills: string[];
  matchScore: number;
  onJumpToRoadmap: () => void;
  onJumpToForm: () => void;
}

export function AlertCenter({
  role,
  city,
  skills,
  matchScore,
  onJumpToRoadmap,
  onJumpToForm,
}: AlertCenterProps) {
  const {
    alerts,
    applications,
    automationStatus,
    desktopPerm,
    desktopAlertsEnabled,
    enableDesktopAlerts,
    openAutomationModal,
    openGuidedApply,
    refreshAlerts,
    refreshAutomation,
  } = useAuth();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const alertList = alerts?.alerts || [];
  const pendingAutoJobs = (automationStatus?.queued_jobs || []).filter(
    (j) => j.status === "pending_approval"
  );
  const count = alertList.length + pendingAutoJobs.length;

  return (
    <div ref={panelRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) {
            void refreshAlerts({ role, city, skills, matchScore });
            void refreshAutomation({ role, city });
          }
        }}
        aria-label="Job & skill notifications"
        title="Smart Alerts & Desktop Notifications"
        className="btn-secondary relative flex min-h-[40px] min-w-[40px] items-center justify-center p-2"
      >
        {desktopAlertsEnabled ? (
          <BellRing className="h-4 w-4 text-cyan-400" aria-hidden="true" />
        ) : (
          <Bell className="h-4 w-4" aria-hidden="true" />
        )}
        {count > 0 && (
          <span
            className="tabular-nums absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
            style={{ background: "var(--primary)" }}
          >
            {count}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 z-50 mt-2 w-[330px] max-w-[90vw] rounded-2xl border p-4 shadow-2xl"
          style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
        >
          <div className="flex items-center justify-between gap-2 border-b pb-3" style={{ borderColor: "var(--border)" }}>
            <div>
              <p className="text-sm font-bold">Smart Alerts</p>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                {applications.length} logged application(s)
              </p>
            </div>

            {desktopPerm !== "unsupported" && (
              <button
                type="button"
                onClick={() => void enableDesktopAlerts()}
                className="inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
                style={
                  desktopAlertsEnabled
                    ? { background: "rgba(52, 211, 153, 0.16)", borderColor: "var(--success)", color: "var(--success)" }
                    : { background: "var(--elevated)", borderColor: "var(--border)", color: "var(--accent)" }
                }
              >
                <BellRing className="h-3 w-3" aria-hidden="true" />
                <span>
                  {desktopAlertsEnabled
                    ? "Desktop Alerts On"
                    : desktopPerm === "denied"
                      ? "Blocked in Browser"
                      : "Turn on Desktop Alerts"}
                </span>
              </button>
            )}
          </div>

          <div className="mt-3 max-h-[340px] space-y-2.5 overflow-y-auto">
            {pendingAutoJobs.length > 0 && (
              <div
                className="rounded-xl border p-3"
                style={{
                  background: "rgba(16, 185, 129, 0.08)",
                  borderColor: "rgba(16, 185, 129, 0.35)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                    <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{pendingAutoJobs.length} AI Pre-Filled Form(s) Ready</span>
                  </p>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed" style={{ color: "var(--muted)" }}>
                  Top match: <strong className="text-white">{pendingAutoJobs[0].title}</strong> at{" "}
                  {pendingAutoJobs[0].company} ({Math.round(pendingAutoJobs[0].match_percent)}%). Review &amp; click
                  OK / Allow.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    openAutomationModal("queue");
                  }}
                  className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold text-white"
                  style={{ background: "linear-gradient(135deg, #10b981 0%, #059669 100%)" }}
                >
                  <Zap className="h-3 w-3" aria-hidden="true" />
                  <span>Review &amp; Click OK / Allow</span>
                </button>
              </div>
            )}

            {alertList.length === 0 && pendingAutoJobs.length === 0 ? (
              <p className="py-3 text-center text-xs" style={{ color: "var(--muted)" }}>
                Run a quick Skill Gap Check to see eligible job alerts &amp; trending skill reminders.
              </p>
            ) : (
              alertList.map((al) => {
                const isEligible = al.branch === "eligible";
                const isSkill = al.branch === "skill_reminder";
                const accentColor = isEligible
                  ? "var(--success)"
                  : isSkill
                    ? "var(--warning)"
                    : "var(--accent)";
                return (
                  <div
                    key={al.id}
                    className="rounded-xl border p-3"
                    style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
                  >
                    <div className="flex items-start gap-2">
                      {isEligible ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accentColor }} aria-hidden="true" />
                      ) : isSkill ? (
                        <TrendingUp className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accentColor }} aria-hidden="true" />
                      ) : (
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accentColor }} aria-hidden="true" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold">{al.title}</p>
                        <p className="mt-1 text-[11px] leading-relaxed" style={{ color: "var(--muted)" }}>
                          {al.message}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            if (isEligible && al.job_id && al.job_title && al.company) {
                              openGuidedApply({
                                job_id: al.job_id,
                                title: al.job_title,
                                company: al.company,
                                location: al.location || city,
                                apply_link: al.apply_link,
                                salary_text: al.salary_text,
                                match_percent: al.match_percent ?? 75,
                                matched_skills: al.matched_skills,
                                missing_skills: al.missing_skills,
                              });
                            } else if (isSkill) {
                              onJumpToRoadmap();
                            } else {
                              onJumpToForm();
                            }
                          }}
                          className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                          style={{
                            background: isEligible
                              ? "rgba(52, 211, 153, 0.18)"
                              : isSkill
                                ? "rgba(251, 191, 36, 0.18)"
                                : "rgba(34, 211, 238, 0.16)",
                            color: accentColor,
                          }}
                        >
                          {isEligible ? <Zap className="h-3 w-3" aria-hidden="true" /> : <Rocket className="h-3 w-3" aria-hidden="true" />}
                          <span>{al.cta_label}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="mt-3 border-t pt-2.5" style={{ borderColor: "var(--border)" }}>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openAutomationModal(pendingAutoJobs.length > 0 ? "queue" : "vault");
              }}
              className="btn-secondary flex w-full cursor-pointer items-center justify-center gap-1.5 py-1.5 text-xs font-semibold"
            >
              <Bot className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>Open Resume Vault &amp; Auto-Watcher</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
