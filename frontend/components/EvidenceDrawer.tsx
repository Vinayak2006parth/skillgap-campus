"use client";

import { useEffect, useRef } from "react";
import { Briefcase, Clock, ExternalLink, Globe, IndianRupee, MapPin, ShieldAlert, Sparkles, X } from "lucide-react";
import type { SkillDemandItem } from "@/lib/types";

interface EvidenceDrawerProps {
  skillItem: SkillDemandItem | null;
  skillRank?: number | null;
  onClose: () => void;
}

function getSeverityMeta(demandShare: number) {
  const pct = demandShare * 100;
  if (pct >= 35) {
    return {
      label: "Critical Demand",
      color: "var(--danger)",
      bg: "rgba(248, 113, 113, 0.16)",
    };
  }
  if (pct >= 20) {
    return {
      label: "High Demand",
      color: "var(--warning)",
      bg: "rgba(251, 191, 36, 0.16)",
    };
  }
  return {
    label: "Moderate Demand",
    color: "var(--accent)",
    bg: "rgba(34, 211, 238, 0.14)",
  };
}

function getSourceStyle(source: string) {
  const s = source.toLowerCase();
  if (s.includes("linkedin")) {
    return {
      label: "LinkedIn Jobs",
      bg: "rgba(10, 102, 194, 0.18)",
      color: "#60A5FA",
      border: "rgba(10, 102, 194, 0.35)",
    };
  }
  return {
    label: "Google Jobs",
    bg: "rgba(52, 211, 153, 0.15)",
    color: "#34D399",
    border: "rgba(52, 211, 153, 0.32)",
  };
}

export function EvidenceDrawer({ skillItem, skillRank, onClose }: EvidenceDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (skillItem) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [skillItem]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onClose]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const rect = dialog.getBoundingClientRect();
    const outside =
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom;
    if (outside) {
      dialog.close();
    }
  };

  const demandPct = skillItem ? Math.min(100, Number((skillItem.demand_share * 100).toFixed(1))) : 0;
  const severity = skillItem ? getSeverityMeta(skillItem.demand_share) : null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="evidence-drawer-title"
      onClick={handleBackdropClick}
      className="evidence-drawer m-0 ml-auto mt-auto h-[82vh] w-full max-w-full rounded-t-2xl border p-0 text-inherit shadow-2xl sm:mt-0 sm:h-full sm:max-h-none sm:w-[480px] sm:rounded-none sm:rounded-l-2xl"
      style={{
        background: "var(--surface)",
        borderColor: "var(--border)",
        color: "var(--text)",
      }}
    >
      {skillItem && severity && (
        <div className="flex h-full flex-col">
          {/* Mobile bottom-sheet drag handle */}
          <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
            <span className="h-1 w-10 rounded-full opacity-40" style={{ background: "var(--muted)" }} />
          </div>

          {/* Skill Context Header */}
          <div
            className="border-b px-5 py-4"
            style={{ borderColor: "var(--border)" }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {typeof skillRank === "number" && (
                    <span
                      className="tabular-nums inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold text-white"
                      style={{ background: "var(--brand-gradient)" }}
                    >
                      Rank #{skillRank}
                    </span>
                  )}
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    style={{ background: severity.bg, color: severity.color }}
                  >
                    <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                    {severity.label}
                  </span>
                </div>

                <h2 id="evidence-drawer-title" className="mt-2 text-2xl font-bold">
                  {skillItem.skill}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                aria-label="Close evidence drawer"
                className="btn-secondary flex min-h-[42px] min-w-[42px] items-center justify-center"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3">
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: "var(--muted)" }}>
                  Mentioned in{" "}
                  <strong className="tabular-nums" style={{ color: "var(--text)" }}>
                    {skillItem.mention_count} of {skillItem.total_postings}
                  </strong>{" "}
                  jobs
                </span>
                <span className="tabular-nums font-bold" style={{ color: severity.color }}>
                  {demandPct}% job demand
                </span>
              </div>
              <div className="progress-bar mt-1.5">
                <div style={{ width: `${Math.max(4, demandPct)}%` }} />
              </div>
            </div>
          </div>

          {/* Scrollable Evidence Cards */}
          <div className="themed-scrollbar flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {skillItem.evidence.map((post) => {
              const sourceMeta = getSourceStyle(post.source);
              const isRequired = post.weight >= 1;
              return (
                <article
                  key={post.job_id}
                  className="rounded-xl border border-l-4 p-4 transition-transform duration-200 hover:-translate-y-0.5"
                  style={{
                    background: "var(--elevated)",
                    borderColor: "var(--border)",
                    borderLeftColor: isRequired ? "var(--danger)" : "var(--warning)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold leading-snug">{post.title}</h3>
                    <span
                      className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium"
                      style={
                        isRequired
                          ? { background: "rgba(248, 113, 113, 0.16)", color: "var(--danger)" }
                          : { background: "rgba(251, 191, 36, 0.16)", color: "var(--warning)" }
                      }
                    >
                      {isRequired ? "Must-Have" : "Bonus Skill"}
                    </span>
                  </div>

                  <div
                    className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs"
                    style={{ color: "var(--muted)" }}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                      {post.company}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {post.location || "India"}
                    </span>
                    <span
                      className="rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                      style={{
                        background: sourceMeta.bg,
                        color: sourceMeta.color,
                        borderColor: sourceMeta.border,
                      }}
                    >
                      {sourceMeta.label}
                    </span>
                    {post.salary_text && (
                      <span
                        className="tabular-nums inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          background: "rgba(52, 211, 153, 0.14)",
                          color: "var(--success)",
                          borderColor: "rgba(52, 211, 153, 0.3)",
                        }}
                      >
                        <IndianRupee className="h-2.5 w-2.5" aria-hidden="true" />
                        {post.salary_text}
                      </span>
                    )}
                    {post.is_remote && (
                      <span
                        className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          background: "rgba(34, 211, 238, 0.14)",
                          color: "var(--accent)",
                          borderColor: "rgba(34, 211, 238, 0.3)",
                        }}
                      >
                        <Globe className="h-2.5 w-2.5" aria-hidden="true" />
                        Work from home
                      </span>
                    )}
                    {post.employment_type && (
                      <span
                        className="rounded-md border px-1.5 py-0.5 text-[10px] font-medium"
                        style={{ borderColor: "var(--border)", color: "var(--muted)" }}
                      >
                        {post.employment_type}
                      </span>
                    )}
                    {post.is_new_job ? (
                      <span
                        className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold"
                        style={{
                          background: "rgba(34, 211, 238, 0.16)",
                          color: "var(--accent)",
                          borderColor: "rgba(34, 211, 238, 0.35)",
                        }}
                      >
                        <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                        New{post.posted_date ? ` · ${post.posted_date}` : ""}
                      </span>
                    ) : post.posted_date ? (
                      <span
                        className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px]"
                        style={{ borderColor: "var(--border)", color: "var(--muted)" }}
                      >
                        <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                        {post.posted_date}
                      </span>
                    ) : null}
                    {post.deadline_text && (
                      <span
                        className="tabular-nums inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          background: post.is_closing_soon ? "rgba(248, 113, 113, 0.16)" : "rgba(251, 191, 36, 0.16)",
                          color: post.is_closing_soon ? "var(--danger)" : "var(--warning)",
                          borderColor: post.is_closing_soon ? "rgba(248, 113, 113, 0.35)" : "rgba(251, 191, 36, 0.35)",
                        }}
                      >
                        <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                        {post.deadline_text}
                      </span>
                    )}
                  </div>

                  {post.apply_options && post.apply_options.length > 0 ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {post.apply_options.slice(0, 3).map((opt, i) => (
                        <a
                          key={`${post.job_id}-opt-${i}`}
                          href={opt.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors hover:border-cyan-400"
                          style={{
                            borderColor: i === 0 ? "var(--accent)" : "var(--border)",
                            color: i === 0 ? "var(--accent)" : "var(--text)",
                            background: "var(--surface)",
                          }}
                        >
                          <span>{i === 0 ? `Apply · ${opt.platform}` : opt.platform}</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ))}
                    </div>
                  ) : (
                    post.apply_link && (
                      <a
                        href={post.apply_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium hover:underline"
                        style={{ color: "var(--accent)" }}
                      >
                        <span>View Live Posting</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )
                  )}
                </article>
              );
            })}
          </div>

          {/* Sticky Bottom Action Bar */}
          <div
            className="flex items-center justify-between gap-3 border-t px-5 py-3"
            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
          >
            <span className="tabular-nums text-xs" style={{ color: "var(--muted)" }}>
              Showing {skillItem.evidence.length} of {skillItem.mention_count} matched postings
            </span>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="btn-secondary px-4 py-1.5 text-xs font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
