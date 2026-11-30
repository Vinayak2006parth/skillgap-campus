"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Download, ExternalLink, FileSpreadsheet, Link2, RefreshCw, ShieldCheck, Sparkles, X } from "lucide-react";
import { previewGoogleSheets, syncGoogleSheets, type SheetSyncPayload } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { AnalyzeResponse, RoadmapResponse, SheetPreviewResponse, SheetSyncResponse } from "@/lib/types";

interface GoogleSheetsModalProps {
  open: boolean;
  onClose: () => void;
  analysis?: AnalyzeResponse | null;
  roadmap?: RoadmapResponse | null;
  roleOverride?: string;
  cityOverride?: string;
  branchOverride?: string;
}

const APPS_SCRIPT_SNIPPET = `function doPost(e) {
  var body = JSON.parse(e.postData.contents);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  (body.tabs || []).forEach(function(tab) {
    var headers = tab.headers || [];
    if (headers.length === 0) return;
    var sh = ss.getSheetByName(tab.tab_name) || ss.insertSheet(tab.tab_name);
    sh.clearContents();
    var width = headers.length;
    var rawRows = [headers].concat(tab.rows || []);
    var rows = rawRows.map(function(r) {
      var out = [];
      for (var i = 0; i < width; i++) {
        out.push(r && r[i] !== undefined && r[i] !== null ? String(r[i]) : "");
      }
      return out;
    });
    sh.getRange(1, 1, rows.length, width).setValues(rows);
  });
  return ContentService.createTextOutput(
    JSON.stringify({ ok: true, spreadsheetUrl: ss.getUrl() })
  ).setMimeType(ContentService.MimeType.JSON);
}`;

export function GoogleSheetsModal({
  open,
  onClose,
  analysis,
  roadmap,
  roleOverride,
  cityOverride,
  branchOverride,
}: GoogleSheetsModalProps) {
  const { user } = useAuth();
  const [preview, setPreview] = useState<SheetPreviewResponse | null>(null);
  const [activeTabIdx, setActiveTabIdx] = useState(0);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [googleToken, setGoogleToken] = useState("");
  const [syncResult, setSyncResult] = useState<SheetSyncResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedTsv, setCopiedTsv] = useState(false);
  const [showSetup, setShowSetup] = useState(false);

  const buildPayload = (): SheetSyncPayload | null => {
    if (!user) return null;
    const comp = analysis?.compensation;
    const medianPay = comp?.annual_median_lpa
      ? `Median ₹${comp.annual_median_lpa}L/yr`
      : comp?.monthly_median_inr
        ? `Median ₹${Math.round(comp.monthly_median_inr / 1000)}K/mo`
        : undefined;

    return {
      user_id: user.user_id,
      user_role: user.role,
      college_code: user.college_code ?? null,
      role: analysis?.role || roleOverride || user.target_role || "Web Developer",
      city: analysis?.city || cityOverride || user.city || "Jaipur",
      branch: analysis?.branch || branchOverride || user.branch || "CSE",
      skills: analysis?.student_skills || user.skills || [],
      match_score: analysis?.match_score ?? 0,
      post_skill_match_score: analysis?.post_skill_match_score ?? null,
      covered_skills: analysis?.covered_skills || [],
      missing_skills: analysis?.missing_skills.map((m) => m.skill) || [],
      median_pay: medianPay ?? null,
      unlock_opportunities: analysis?.unlock_opportunities || [],
      roadmap_weeks: roadmap?.weeks || [],
      webhook_url: webhookUrl.trim() || null,
      google_access_token: googleToken.trim() || null,
    };
  };

  useEffect(() => {
    if (!open || !user) return;
    let cancelled = false;
    const rafId = requestAnimationFrame(() => {
      setLoading(true);
      setSyncResult(null);
      const payload = buildPayload();
      if (!payload) {
        setLoading(false);
        return;
      }
      previewGoogleSheets(payload)
        .then((res) => {
          if (!cancelled) {
            setPreview(res);
            if (res.sheet_webhook_url) setWebhookUrl(res.sheet_webhook_url);
            setActiveTabIdx(0);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user?.user_id, user?.role, user?.college_code]);

  if (!open || !user) return null;

  const activeTab = preview?.tabs?.[activeTabIdx] || null;

  const handleSync = async () => {
    const payload = buildPayload();
    if (!payload) return;
    setSyncing(true);
    try {
      const res = await syncGoogleSheets(payload);
      setSyncResult(res);
      if (res.status === "needs_connection") {
        setShowSetup(true);
      }
      if (res.spreadsheet_url && preview) {
        setPreview({ ...preview, spreadsheet_url: res.spreadsheet_url, spreadsheet_id: res.spreadsheet_id });
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleCopyTabTsv = async () => {
    if (!activeTab) return;
    const tsv = [activeTab.headers, ...activeTab.rows]
      .map((row) => row.map((c) => String(c ?? "").replace(/\t|\r?\n/g, " ")).join("\t"))
      .join("\n");
    try {
      await navigator.clipboard.writeText(tsv);
      setCopiedTsv(true);
      setTimeout(() => setCopiedTsv(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadCsv = () => {
    if (!activeTab) return;
    const escapeCsv = (val: string) => {
      const s = String(val ?? "").replace(/"/g, '""');
      return `"${s}"`;
    };
    const csv = [activeTab.headers, ...activeTab.rows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeTab.tab_name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      style={{ background: "rgba(6, 9, 18, 0.72)", backdropFilter: "blur(6px)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheets-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
      >
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b px-6 py-4" style={{ borderColor: "var(--border)" }}>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              <h2 id="sheets-modal-title" className="text-lg font-bold">
                Google Sheets Live Tracker &amp; Auto-Sync
              </h2>
              {preview && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{ background: "rgba(52, 211, 153, 0.14)", color: "var(--success)" }}
                >
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  {preview.scope_label}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
              {user.role === "tpo"
                ? "Autonomously maintains Placement Cell roster (Skills, Department, Course, No. of Backlogs, Readiness Match % & Approvals)."
                : "Autonomously maintains StudentForm tracker (App ID, Overall Post Date, Approval Status, Company, Location & Job Type) on every scan or approval."}
            </p>
            {preview?.last_sheet_sync && (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>Auto-Sync Enabled · Last synced {preview.last_sheet_sync.slice(0, 16).replace("T", " ")} UTC</span>
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Close Google Sheets dialog" className="btn-secondary p-1.5">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="themed-scrollbar flex-1 space-y-4 overflow-y-auto p-6">
          {/* Connection & Sync Bar */}
          <div className="rounded-xl border p-4" style={{ background: "var(--elevated)", borderColor: "var(--border)" }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={syncing || loading}
                  onClick={() => void handleSync()}
                  className="btn-primary flex min-h-[38px] items-center gap-1.5 px-4 py-1.5 text-xs font-semibold"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} aria-hidden="true" />
                  <span>{syncing ? "Updating Columns..." : "Create & Sync Google Sheet"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  disabled={!activeTab}
                  className="btn-secondary flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                >
                  <Download className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  <span>Download CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyTabTsv()}
                  className="btn-secondary flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                >
                  {copiedTsv ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                  <span>{copiedTsv ? "Copied! Paste in sheets.new" : "Copy Table for sheets.new"}</span>
                </button>

                {preview?.spreadsheet_url ? (
                  <a
                    href={preview.spreadsheet_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                  >
                    <span>Open Connected Sheet</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      await handleCopyTabTsv();
                      window.open("https://sheets.new", "_blank", "noopener,noreferrer");
                    }}
                    className="btn-secondary flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                    title="Copies this table and opens a blank Google Sheet — just press Ctrl+V!"
                  >
                    <span>Copy &amp; Open sheets.new (Ctrl+V)</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowSetup((v) => !v)}
                className="cursor-pointer text-xs font-semibold hover:underline"
                style={{ color: "var(--accent)" }}
              >
                {showSetup ? "Hide Sheet Webhook Setup" : "Connect Live Auto-Update URL"}
              </button>
            </div>

            {showSetup && (
              <div className="mt-3 space-y-3 border-t pt-3 text-xs" style={{ borderColor: "var(--border)" }}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase" style={{ color: "var(--muted)" }}>
                      Google Apps Script Web App URL (Zero OAuth)
                    </label>
                    <div className="relative mt-1">
                      <Link2 className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                      <input
                        type="url"
                        value={webhookUrl}
                        onChange={(e) => setWebhookUrl(e.target.value)}
                        placeholder="https://script.google.com/macros/s/.../exec"
                        className="min-h-[36px] w-full rounded-lg border pl-8 pr-2.5 text-xs"
                        style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase" style={{ color: "var(--muted)" }}>
                      Or Google OAuth Access Token (drive.file scope)
                    </label>
                    <input
                      type="password"
                      value={googleToken}
                      onChange={(e) => setGoogleToken(e.target.value)}
                      placeholder="ya29.... (optional)"
                      className="mt-1 min-h-[36px] w-full rounded-lg border px-2.5 text-xs"
                      style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
                    />
                  </div>
                </div>

                <div className="rounded-lg border p-2.5" style={{ background: "var(--surface)", borderColor: "var(--border)" }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      1-Minute Setup: Google Sheet → Extensions → Apps Script → Paste → Deploy Web App (Execute as: Me, Who has access: Anyone)
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(APPS_SCRIPT_SNIPPET);
                          setCopiedScript(true);
                          setTimeout(() => setCopiedScript(false), 2000);
                        } catch {
                          // ignore
                        }
                      }}
                      className="btn-secondary flex items-center gap-1 px-2 py-1 text-[11px]"
                    >
                      {copiedScript ? <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                      <span>{copiedScript ? "Copied Script" : "Copy Apps Script"}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {syncResult && (
              <div
                className="mt-3 rounded-lg border px-3 py-2 text-xs"
                style={{
                  borderColor: syncResult.status === "synced" ? "var(--success)" : "var(--warning)",
                  background: syncResult.status === "synced" ? "rgba(52, 211, 153, 0.1)" : "rgba(251, 191, 36, 0.1)",
                }}
              >
                {syncResult.message}
              </div>
            )}
          </div>

          {/* Tabbed Live Spreadsheet Preview */}
          {loading ? (
            <div className="skeleton-shimmer h-56" />
          ) : preview ? (
            <div>
              <div className="flex flex-wrap gap-1.5">
                {preview.tabs.map((tab, i) => (
                  <button
                    key={tab.tab_name}
                    type="button"
                    onClick={() => setActiveTabIdx(i)}
                    className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all"
                    style={
                      activeTabIdx === i
                        ? { background: "var(--brand-gradient)", borderColor: "transparent", color: "#ffffff" }
                        : { background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }
                    }
                  >
                    {tab.tab_name} ({tab.rows.length})
                  </button>
                ))}
              </div>

              {activeTab && (
                <div
                  className="mt-3 overflow-x-auto rounded-xl border"
                  style={{ borderColor: "var(--border)", background: "var(--elevated)" }}
                >
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
                        {activeTab.headers.map((h) => (
                          <th key={h} className="whitespace-nowrap px-3 py-2 font-semibold" style={{ color: "var(--muted)" }}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {activeTab.rows.length === 0 ? (
                        <tr>
                          <td colSpan={activeTab.headers.length} className="px-3 py-4 text-center" style={{ color: "var(--muted)" }}>
                            No rows in this tab yet — run an analysis or apply to a job to populate automatically.
                          </td>
                        </tr>
                      ) : (
                        activeTab.rows.map((row, ri) => (
                          <tr key={ri} className="border-b last:border-b-0" style={{ borderColor: "var(--border)" }}>
                            {row.map((cell, ci) => (
                              <td key={ci} className="max-w-[220px] truncate px-3 py-2" title={cell}>
                                {cell || "—"}
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
