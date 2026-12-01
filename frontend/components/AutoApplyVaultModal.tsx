"use client";

import { useRef, useState } from "react";
import {
  BellRing,
  Bot,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  IndianRupee,
  Loader2,
  MapPin,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Upload,
  X,
  Zap,
} from "lucide-react";
import {
  approveAutoApply,
  extractResumeSkillsFromFile,
  saveAutomationVault,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getJobSourceStyle } from "@/lib/sourceBadge";
import type { ApproveAutoApplyResponse, AutoApplyQueueItem, UserProfileResponse } from "@/lib/types";

interface AutoApplyVaultModalProps {
  currentRole: string;
  currentCity: string;
  currentBranch: string;
  currentSkills: string[];
  onJumpToRoadmap: () => void;
}

export function AutoApplyVaultModal(props: AutoApplyVaultModalProps) {
  const { user, automationModalOpen, automationTab, resumeExcerpt } = useAuth();

  if (!automationModalOpen || !user) return null;

  return (
    <AutoApplyVaultInner
      key={`${user.user_id}-${automationTab}`}
      user={user}
      initialTab={automationTab}
      initialResumeExcerpt={resumeExcerpt}
      {...props}
    />
  );
}

interface InnerProps extends AutoApplyVaultModalProps {
  user: UserProfileResponse;
  initialTab: "queue" | "vault";
  initialResumeExcerpt: string;
}

function AutoApplyVaultInner({
  user,
  initialTab,
  initialResumeExcerpt,
  currentRole,
  currentCity,
  currentBranch,
  currentSkills,
  onJumpToRoadmap,
}: InnerProps) {
  const {
    automationStatus,
    desktopAlertsEnabled,
    closeAutomationModal,
    refreshAutomation,
    updateUserProfile,
    addLoggedApplication,
    sendDesktopAlert,
    enableDesktopAlerts,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<"queue" | "vault">(
    initialTab === "vault" || (!automationStatus?.vault_ready && !(automationStatus?.queued_jobs?.length))
      ? "vault"
      : "queue"
  );
  const [scanning, setScanning] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [pitchEdits, setPitchEdits] = useState<Record<string, string>>({});
  const [dispatchReceipt, setDispatchReceipt] = useState<Record<string, ApproveAutoApplyResponse>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [statusNotice, setStatusNotice] = useState("");

  // Vault form state
  const [fullName, setFullName] = useState(user.full_name || "");
  const [email, setEmail] = useState(user.email || "");
  const [phone, setPhone] = useState(user.phone || "");
  const [targetRole, setTargetRole] = useState(user.target_role || currentRole || "Web Developer");
  const [city, setCity] = useState(user.city || currentCity || "Jaipur");
  const [branch, setBranch] = useState(user.branch || currentBranch || "CSE");
  const [linkedinUrl, setLinkedinUrl] = useState(user.linkedin_url || "");
  const [githubUrl, setGithubUrl] = useState(user.github_url || "");
  const [portfolioUrl, setPortfolioUrl] = useState(user.portfolio_url || "");
  const [cgpa, setCgpa] = useState(user.cgpa || "");
  const [gradYear, setGradYear] = useState(user.grad_year || "");
  const [resumeSummary, setResumeSummary] = useState(user.resume_summary || initialResumeExcerpt || "");
  const [vaultSkillsText, setVaultSkillsText] = useState(
    (user.skills?.length ? user.skills : currentSkills).join(", ")
  );
  const [autoWatchEnabled, setAutoWatchEnabled] = useState(
    user.auto_watch_enabled !== undefined ? Boolean(user.auto_watch_enabled) : true
  );
  const [wantDesktopAlerts, setWantDesktopAlerts] = useState(
    desktopAlertsEnabled || Boolean(user.desktop_alerts)
  );
  const [savingVault, setSavingVault] = useState(false);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [resumeFileLabel, setResumeFileLabel] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const queuedJobs = automationStatus?.queued_jobs || [];
  const pendingJobs = queuedJobs.filter((j) => j.status === "pending_approval");
  const submittedJobs = queuedJobs.filter((j) => j.status === "submitted");
  const upskillJobs = automationStatus?.upskill_recommendations || [];
  const upskillSkills = automationStatus?.upskill_skills_to_learn || [];
  const inactivityMsg = automationStatus?.inactivity_message;

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleScanNow = async () => {
    setScanning(true);
    setErr("");
    setStatusNotice("");
    try {
      const res = await refreshAutomation({
        role: targetRole || currentRole,
        city: city || currentCity,
        forceScan: true,
      });
      if (res) {
        setStatusNotice(res.scan_note || `Scanned live feeds. ${res.pending_count} ready for OK / Allow.`);
      }
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not scan right now.");
    } finally {
      setScanning(false);
    }
  };

  const handleApproveOrSkip = async (item: AutoApplyQueueItem, action: "approve" | "dismiss") => {
    setBusyId(item.id);
    setErr("");
    try {
      const customPitch = pitchEdits[item.id] ?? item.prefilled_form.why_fit_answer;
      const res = await approveAutoApply({
        user_id: user.user_id,
        queue_id: item.id,
        action,
        edited_pitch: action === "approve" ? customPitch : undefined,
      });
      if (action === "approve") {
        setDispatchReceipt((prev) => ({ ...prev, [item.id]: res }));
        if (res.application) {
          addLoggedApplication(res.application);
        }
        if (res.clipboard_packet_text && typeof navigator !== "undefined" && navigator.clipboard) {
          try {
            await navigator.clipboard.writeText(res.clipboard_packet_text);
            setCopiedId(item.id);
            setTimeout(() => setCopiedId((cur) => (cur === item.id ? null : cur)), 2500);
          } catch {
            // clipboard restricted
          }
        }
        sendDesktopAlert(
          `Approved & Tracked: ${item.title}`,
          res.dispatch_note || `Auto-apply packet processed for ${item.company}.`
        );
        if (res.apply_link) {
          window.open(res.apply_link, "_blank", "noopener,noreferrer");
        }
      }
      await refreshAutomation({ role: targetRole || currentRole, city: city || currentCity, forceScan: false });
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not process approval.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyPacket = async (item: AutoApplyQueueItem) => {
    const packetText =
      dispatchReceipt[item.id]?.clipboard_packet_text ||
      [
        `Name: ${item.prefilled_form.candidate_name}`,
        `Email: ${item.prefilled_form.email}`,
        item.prefilled_form.phone ? `Phone: ${item.prefilled_form.phone}` : "",
        `College/Branch: ${item.prefilled_form.college_and_branch}`,
        item.prefilled_form.linkedin_url ? `LinkedIn: ${item.prefilled_form.linkedin_url}` : "",
        item.prefilled_form.github_url ? `GitHub: ${item.prefilled_form.github_url}` : "",
        `Skills: ${item.prefilled_form.skills_summary}`,
        "",
        `Why Fit:\n${pitchEdits[item.id] ?? item.prefilled_form.why_fit_answer}`,
        "",
        `Project Highlight:\n${item.prefilled_form.project_highlight_answer}`,
        "",
        `Cover Letter:\n${item.prefilled_form.cover_letter}`,
      ]
        .filter(Boolean)
        .join("\n");
    try {
      await navigator.clipboard.writeText(packetText);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((cur) => (cur === item.id ? null : cur)), 2000);
    } catch {
      // ignore
    }
  };

  const handleVaultResumeUpload = async (file: File) => {
    setErr("");
    if (file.size > 5 * 1024 * 1024) {
      setErr("Resume file exceeds 5 MB limit.");
      return;
    }
    setUploadingResume(true);
    setResumeFileLabel(file.name);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const raw = String(reader.result || "");
          const idx = raw.indexOf(",");
          resolve(idx >= 0 ? raw.slice(idx + 1) : raw);
        };
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
      });
      const parsed = await extractResumeSkillsFromFile({
        filename: file.name,
        content_base64: base64,
      });
      if (parsed.resume_summary) {
        setResumeSummary(parsed.resume_summary);
      }
      if (parsed.detected_skills.length > 0) {
        const existing = vaultSkillsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const merged = Array.from(new Set([...existing, ...parsed.detected_skills]));
        setVaultSkillsText(merged.join(", "));
      }
      setStatusNotice(`Parsed ${parsed.detected_skills.length} skills & resume summary from ${file.name}.`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not parse resume.");
    } finally {
      setUploadingResume(false);
    }
  };

  const handleSaveVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVault(true);
    setErr("");
    setStatusNotice("");
    try {
      const parsedSkills = vaultSkillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      let alertsGranted = desktopAlertsEnabled;
      if (wantDesktopAlerts && !desktopAlertsEnabled) {
        alertsGranted = await enableDesktopAlerts();
      }

      const savedProfile = await saveAutomationVault({
        user_id: user.user_id,
        full_name: fullName.trim() || user.full_name,
        email: email.trim() || user.email,
        phone: phone.trim(),
        linkedin_url: linkedinUrl.trim(),
        github_url: githubUrl.trim(),
        portfolio_url: portfolioUrl.trim(),
        cgpa: cgpa.trim(),
        grad_year: gradYear.trim(),
        resume_summary: resumeSummary.trim(),
        target_role: targetRole.trim() || "Web Developer",
        city: city.trim() || "Jaipur",
        branch: branch.trim() || "CSE",
        skills: parsedSkills,
        auto_watch_enabled: autoWatchEnabled,
        desktop_alerts: Boolean(wantDesktopAlerts && alertsGranted),
      });

      updateUserProfile(savedProfile);
      setScanning(true);
      const res = await refreshAutomation({
        role: savedProfile.target_role,
        city: savedProfile.city,
        forceScan: true,
      });
      setStatusNotice(
        res?.scan_note || "Resume Vault saved! Pre-filled job applications are ready for your OK / Allow."
      );
      setActiveTab("queue");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not save Resume Vault.");
    } finally {
      setSavingVault(false);
      setScanning(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="AI Auto-Apply Vault & Watcher"
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
      >
        {/* Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-md"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Bot className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold sm:text-lg">AI Auto-Apply Watcher &amp; Resume Vault</h2>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Save your profile &amp; resume once. AI watches new jobs &amp; pre-fills forms — just click{" "}
                <strong style={{ color: "var(--success)" }}>OK / Allow</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeAutomationModal}
            aria-label="Close Auto-Apply Modal"
            className="cursor-pointer rounded-lg p-1.5 opacity-70 hover:opacity-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sub-nav Tabs & Live Watcher Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5"
          style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("queue")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors"
              style={
                activeTab === "queue"
                  ? { background: "var(--brand-gradient)", color: "#fff" }
                  : { background: "var(--surface)", color: "var(--muted)", border: "1px solid var(--border)" }
              }
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ready to Approve</span>
              {pendingJobs.length > 0 && (
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-bold">
                  {pendingJobs.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("vault")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors"
              style={
                activeTab === "vault"
                  ? { background: "var(--brand-gradient)", color: "#fff" }
                  : { background: "var(--surface)", color: "var(--muted)", border: "1px solid var(--border)" }
              }
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Resume &amp; Form Vault</span>
              {automationStatus?.vault_ready && (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium"
              style={{
                borderColor: automationStatus?.auto_watch_enabled ? "var(--success)" : "var(--border)",
                color: automationStatus?.auto_watch_enabled ? "var(--success)" : "var(--muted)",
              }}
            >
              <Clock className="h-3 w-3" aria-hidden="true" />
              {automationStatus?.auto_watch_enabled ? "Auto-Watch Active" : "Auto-Watch Off"}
            </span>

            <button
              type="button"
              onClick={() => void handleScanNow()}
              disabled={scanning}
              className="btn-secondary inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 px-3 py-1 text-xs font-semibold"
            >
              {scanning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{scanning ? "Scanning..." : "Scan & Pre-Fill Now"}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {err && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {err}
            </div>
          )}

          {statusNotice && (
            <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-200">
              {statusNotice}
            </div>
          )}

          {activeTab === "queue" ? (
            <>
              {inactivityMsg && (
                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5"
                  style={{
                    borderColor: "rgba(251, 191, 36, 0.4)",
                    background: "rgba(251, 191, 36, 0.08)",
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-amber-300">Welcome Back Reminder</p>
                    <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                      {inactivityMsg}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      closeAutomationModal();
                      onJumpToRoadmap();
                    }}
                    className="btn-secondary cursor-pointer px-3 py-1.5 text-xs font-semibold text-amber-300"
                  >
                    Open Learning Plan
                  </button>
                </div>
              )}

              {!automationStatus?.vault_ready && (
                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
                  style={{ borderColor: "var(--border)", background: "var(--elevated)" }}
                >
                  <div>
                    <p className="text-sm font-bold">Complete Your One-Time Resume &amp; Form Vault</p>
                    <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                      Add your phone, GitHub/LinkedIn, CGPA &amp; upload your resume once so AI can accurately pre-fill
                      every job form for you.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("vault")}
                    className="btn-primary cursor-pointer px-4 py-2 text-xs font-semibold"
                  >
                    Fill Resume Vault Once
                  </button>
                </div>
              )}

              {/* Pending Approval Jobs */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold">
                    Pre-Filled Applications Waiting for Your OK ({pendingJobs.length})
                  </h3>
                  {submittedJobs.length > 0 && (
                    <span className="text-xs font-medium text-emerald-400">
                      {submittedJobs.length} approved &amp; submitted
                    </span>
                  )}
                </div>

                {pendingJobs.length === 0 ? (
                  <div
                    className="rounded-xl border p-6 text-center"
                    style={{ borderColor: "var(--border)", background: "var(--elevated)" }}
                  >
                    <Briefcase className="mx-auto h-7 w-7 opacity-60" style={{ color: "var(--accent)" }} />
                    <p className="mt-2 text-sm font-semibold">No pending approvals right now</p>
                    <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                      Click <strong>Scan &amp; Pre-Fill Now</strong> above to check live Google Jobs, LinkedIn, Naukri
                      &amp; Internshala feeds and prepare AI form packets for top matches.
                    </p>
                  </div>
                ) : (
                  pendingJobs.map((item) => {
                    const srcStyle = getJobSourceStyle(item.source);
                    const isExpanded = Boolean(expandedIds[item.id]);
                    const isBusy = busyId === item.id;
                    const pitchVal = pitchEdits[item.id] ?? item.prefilled_form.why_fit_answer;

                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border p-4 transition-all"
                        style={{ borderColor: "var(--border)", background: "var(--elevated)" }}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="rounded-full border px-2 py-0.5 text-[10px] font-bold"
                                style={{
                                  background: srcStyle.bg,
                                  color: srcStyle.color,
                                  borderColor: srcStyle.border,
                                }}
                              >
                                {srcStyle.label}
                              </span>
                              <span
                                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                                style={{ background: "rgba(52, 211, 153, 0.16)", color: "var(--success)" }}
                              >
                                {Math.round(item.match_percent)}% Match
                              </span>
                              <span
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                style={{ background: "rgba(34, 211, 238, 0.14)", color: "var(--accent)" }}
                              >
                                <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                                Form Pre-Filled ({item.llm_mode === "smart_template" ? "Smart Engine" : item.llm_mode.toUpperCase()})
                              </span>
                            </div>

                            <h4 className="mt-2 text-base font-bold leading-snug">{item.title}</h4>
                            <div
                              className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                              style={{ color: "var(--muted)" }}
                            >
                              <span className="font-medium text-white/90">{item.company}</span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3" aria-hidden="true" />
                                {item.location}
                              </span>
                              {item.salary_text && (
                                <span className="inline-flex items-center gap-1 text-emerald-300">
                                  <IndianRupee className="h-3 w-3" aria-hidden="true" />
                                  {item.salary_text}
                                </span>
                              )}
                            </div>

                            {item.matched_skills.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {item.matched_skills.slice(0, 6).map((sk) => (
                                  <span
                                    key={sk}
                                    className="rounded-md border px-2 py-0.5 text-[10px] font-medium"
                                    style={{
                                      borderColor: "rgba(52, 211, 153, 0.35)",
                                      background: "rgba(52, 211, 153, 0.1)",
                                      color: "var(--success)",
                                    }}
                                  >
                                    {sk}
                                  </span>
                                ))}
                                {item.missing_skills.slice(0, 3).map((sk) => (
                                  <span
                                    key={sk}
                                    className="rounded-md border px-2 py-0.5 text-[10px] font-medium"
                                    style={{
                                      borderColor: "rgba(251, 191, 36, 0.35)",
                                      background: "rgba(251, 191, 36, 0.08)",
                                      color: "var(--warning)",
                                    }}
                                  >
                                    Learn: {sk}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleApproveOrSkip(item, "approve")}
                              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-md transition-transform hover:scale-[1.02] disabled:opacity-60"
                              style={{
                                background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
                              }}
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              )}
                              <span>{isBusy ? "Submitting..." : "OK, Allow & Auto-Apply"}</span>
                            </button>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => toggleExpand(item.id)}
                                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold hover:underline"
                                style={{ color: "var(--accent)" }}
                              >
                                {isExpanded ? (
                                  <>
                                    <span>Hide Form</span>
                                    <ChevronUp className="h-3.5 w-3.5" />
                                  </>
                                ) : (
                                  <>
                                    <span>Inspect Pre-Filled Form</span>
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleApproveOrSkip(item, "dismiss")}
                                className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium opacity-70 hover:opacity-100"
                                style={{ color: "var(--muted)" }}
                              >
                                Skip
                              </button>
                            </div>
                          </div>
                        </div>

                        {isExpanded && (
                          <div
                            className="mt-3 space-y-3 rounded-xl border p-3.5 text-xs"
                            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                          >
                            <div className="grid gap-2 sm:grid-cols-2">
                              <div>
                                <span style={{ color: "var(--muted)" }}>Candidate:</span>{" "}
                                <strong>{item.prefilled_form.candidate_name}</strong>
                              </div>
                              <div>
                                <span style={{ color: "var(--muted)" }}>Email:</span>{" "}
                                <strong>{item.prefilled_form.email}</strong>
                              </div>
                              <div>
                                <span style={{ color: "var(--muted)" }}>Branch / Edu:</span>{" "}
                                <strong>{item.prefilled_form.college_and_branch}</strong>
                              </div>
                              <div>
                                <span style={{ color: "var(--muted)" }}>Phone / CGPA:</span>{" "}
                                <strong>
                                  {item.prefilled_form.phone || "Not set"} · CGPA {item.prefilled_form.cgpa || "N/A"}
                                </strong>
                              </div>
                            </div>

                            <div>
                              <label className="mb-1 block font-semibold" style={{ color: "var(--accent)" }}>
                                Pre-Filled &ldquo;Why should we hire you?&rdquo; (Editable before OK):
                              </label>
                              <textarea
                                rows={3}
                                value={pitchVal}
                                onChange={(e) =>
                                  setPitchEdits((prev) => ({ ...prev, [item.id]: e.target.value }))
                                }
                                className="input-base w-full text-xs leading-relaxed"
                              />
                            </div>

                            <div>
                              <p className="font-semibold" style={{ color: "var(--muted)" }}>
                                Project Highlight Answer:
                              </p>
                              <p className="mt-1 leading-relaxed">{item.prefilled_form.project_highlight_answer}</p>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => void handleCopyPacket(item)}
                                className="btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold"
                              >
                                {copiedId === item.id ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                                    <span>Copied Full Form Packet</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>Copy All Pre-Filled Answers</span>
                                  </>
                                )}
                              </button>
                              {item.apply_link && (
                                <a
                                  href={item.apply_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold hover:underline"
                                  style={{ color: "var(--accent)" }}
                                >
                                  <span>Preview Job Portal</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Submitted Receipts */}
              {submittedJobs.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--success)" }}>
                    Recently Approved &amp; Dispatched ({submittedJobs.length})
                  </h3>
                  {submittedJobs.slice(0, 4).map((item) => {
                    const receipt = dispatchReceipt[item.id];
                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
                        style={{
                          borderColor: "rgba(52, 211, 153, 0.35)",
                          background: "rgba(52, 211, 153, 0.08)",
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-bold">
                            {item.title} · {item.company}
                          </p>
                          <p className="mt-0.5 text-[11px]" style={{ color: "var(--muted)" }}>
                            {receipt?.dispatch_note || item.dispatch_note || "Submitted & logged."}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCopyPacket(item)}
                            className="btn-secondary cursor-pointer px-2.5 py-1 text-[11px] font-semibold"
                          >
                            {copiedId === item.id ? "Copied!" : "Copy Form Packet"}
                          </button>
                          {item.apply_link && (
                            <a
                              href={item.apply_link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold"
                            >
                              <span>Portal</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Near-Match Upskill Unlock Suggestions */}
              {upskillJobs.length > 0 && (
                <div
                  className="space-y-2.5 rounded-2xl border p-4"
                  style={{ borderColor: "rgba(34, 211, 238, 0.3)", background: "rgba(34, 211, 238, 0.06)" }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                      <h3 className="text-sm font-bold">Almost Eligible — Learn 1–2 Skills to Unlock More Jobs</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        closeAutomationModal();
                        onJumpToRoadmap();
                      }}
                      className="btn-secondary inline-flex cursor-pointer items-center gap-1 px-3 py-1 text-[11px] font-semibold text-cyan-300"
                    >
                      <Rocket className="h-3 w-3" />
                      <span>Go to 30-Day Roadmap</span>
                    </button>
                  </div>

                  {upskillSkills.length > 0 && (
                    <p className="text-xs" style={{ color: "var(--muted)" }}>
                      Priority skills to learn next:{" "}
                      <strong className="text-cyan-300">{upskillSkills.join(", ")}</strong>
                    </p>
                  )}

                  <div className="grid gap-2 sm:grid-cols-2">
                    {upskillJobs.slice(0, 4).map((uj) => (
                      <div
                        key={uj.job_id}
                        className="rounded-xl border p-3 text-xs"
                        style={{ borderColor: "var(--border)", background: "var(--surface)" }}
                      >
                        <p className="font-bold">{uj.title}</p>
                        <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                          {uj.company} · {Math.round(uj.current_match_percent)}% →{" "}
                          <strong className="text-emerald-400">
                            {Math.round(uj.after_learning_match_percent)}%
                          </strong>
                        </p>
                        <p className="mt-1 text-[11px] text-amber-300">
                          Learn: {uj.skills_needed_to_unlock.join(", ")}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Tab 2: One-Time Resume & Form Vault */
            <form onSubmit={handleSaveVault} className="space-y-4">
              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed p-3.5"
                style={{ borderColor: "rgba(34, 211, 238, 0.45)", background: "rgba(34, 211, 238, 0.06)" }}
              >
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                    <FileText className="h-4 w-4" aria-hidden="true" />
                    <span>Upload Resume Once (PDF / DOCX / TXT)</span>
                  </p>
                  <p className="mt-0.5 text-[11px]" style={{ color: "var(--muted)" }}>
                    {resumeFileLabel
                      ? `Loaded: ${resumeFileLabel}`
                      : "We auto-extract your skills & summary so LLM answers mention your real projects."}
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleVaultResumeUpload(file);
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingResume}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3 py-2 text-xs font-semibold"
                >
                  {uploadingResume ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  <span>{uploadingResume ? "Extracting..." : "Upload Resume"}</span>
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: "var(--muted)" }}>
                    Full Name
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Vinay Sharma"
                    className="input-base w-full text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: "var(--muted)" }}>
                    Email for Applications
                  </label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@college.edu"
                    className="input-base w-full text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: "var(--muted)" }}>
                    Phone / WhatsApp Number
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="input-base w-full text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: "var(--muted)" }}>
                    Target Role
                  </label>
                  <input
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="Web Developer"
                    className="input-base w-full text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: "var(--muted)" }}>
                    Preferred City
                  </label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Jaipur"
                    className="input-base w-full text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: "var(--muted)" }}>
                    Branch / Degree
                  </label>
                  <input
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="CSE"
                    className="input-base w-full text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: "var(--muted)" }}>
                    LinkedIn Profile URL
                  </label>
                  <input
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    placeholder="https://linkedin.com/in/..."
                    className="input-base w-full text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: "var(--muted)" }}>
                    GitHub URL
                  </label>
                  <input
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    placeholder="https://github.com/..."
                    className="input-base w-full text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: "var(--muted)" }}>
                    Portfolio / Live Demo Link
                  </label>
                  <input
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    placeholder="https://yourportfolio.dev"
                    className="input-base w-full text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium" style={{ color: "var(--muted)" }}>
                      CGPA / %
                    </label>
                    <input
                      value={cgpa}
                      onChange={(e) => setCgpa(e.target.value)}
                      placeholder="8.4"
                      className="input-base w-full text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium" style={{ color: "var(--muted)" }}>
                      Grad Year
                    </label>
                    <input
                      value={gradYear}
                      onChange={(e) => setGradYear(e.target.value)}
                      placeholder="2026"
                      className="input-base w-full text-sm"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" style={{ color: "var(--muted)" }}>
                  Verified Skills (comma separated)
                </label>
                <input
                  value={vaultSkillsText}
                  onChange={(e) => setVaultSkillsText(e.target.value)}
                  placeholder="React, Next.js, TypeScript, Node.js, Tailwind CSS"
                  className="input-base w-full text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" style={{ color: "var(--muted)" }}>
                  Resume Summary / Key Projects (Used by LLM to pre-fill custom answers)
                </label>
                <textarea
                  rows={3}
                  value={resumeSummary}
                  onChange={(e) => setResumeSummary(e.target.value)}
                  placeholder="Built full-stack SaaS & Next.js apps with REST APIs, hackathon finalist, strong in DSA & TypeScript..."
                  className="input-base w-full text-xs leading-relaxed"
                />
              </div>

              <div
                className="space-y-2 rounded-xl border p-3.5"
                style={{ borderColor: "var(--border)", background: "var(--elevated)" }}
              >
                <label className="flex cursor-pointer items-center gap-2.5 text-xs">
                  <input
                    type="checkbox"
                    checked={autoWatchEnabled}
                    onChange={(e) => setAutoWatchEnabled(e.target.checked)}
                    className="h-4 w-4 accent-cyan-400"
                  />
                  <span>
                    <strong>Enable Auto-Watch Background Monitor</strong> — Automatically scan new jobs every 15 mins
                    and pre-fill application forms for your 1-click OK / Allow.
                  </span>
                </label>

                <label className="flex cursor-pointer items-center gap-2.5 text-xs">
                  <input
                    type="checkbox"
                    checked={wantDesktopAlerts}
                    onChange={(e) => setWantDesktopAlerts(e.target.checked)}
                    className="h-4 w-4 accent-cyan-400"
                  />
                  <span className="inline-flex items-center gap-1.5">
                    <BellRing className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                    <span>
                      <strong>Enable Browser Desktop Notifications</strong> — Alert me immediately when a high-match job
                      form is ready.
                    </span>
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={savingVault}
                className="btn-primary flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 px-4 text-sm font-bold disabled:opacity-60"
              >
                {savingVault ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Zap className="h-4 w-4" />
                )}
                <span>{savingVault ? "Saving Vault & Pre-Filling Jobs..." : "Save Vault & Auto-Scan Jobs Now"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
