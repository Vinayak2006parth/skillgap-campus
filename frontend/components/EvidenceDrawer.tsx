"use client";

import { useEffect, useRef } from "react";
import { Briefcase, ExternalLink, MapPin, X } from "lucide-react";
import type { SkillDemandItem } from "@/lib/types";

interface EvidenceDrawerProps {
  skillItem: SkillDemandItem | null;
  onClose: () => void;
}

export function EvidenceDrawer({ skillItem, onClose }: EvidenceDrawerProps) {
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

  // Light-dismiss click on backdrop for browsers supporting or not supporting closedby="any"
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

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="evidence-drawer-title"
      onClick={handleBackdropClick}
      className="m-0 ml-auto mt-auto h-[82vh] w-full max-w-full rounded-t-2xl border p-0 text-inherit shadow-2xl sm:mt-0 sm:h-full sm:max-h-none sm:w-[460px] sm:rounded-none sm:rounded-l-2xl"
      style={{
        background: "var(--surface)",
        borderColor: "var(--border)",
        color: "var(--text)",
      }}
    >
      {skillItem && (
        <div className="flex h-full flex-col">
          <div
            className="flex items-start justify-between gap-3 border-b px-5 py-4"
            style={{ borderColor: "var(--border)" }}
          >
            <div>
              <span
                className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
                style={{
                  background: "rgba(99, 102, 241, 0.16)",
                  color: "var(--primary-hover)",
                }}
              >
                Evidence Drawer
              </span>
              <h2 id="evidence-drawer-title" className="mt-1.5 text-xl font-bold">
                {skillItem.skill}
              </h2>
              <p className="mt-0.5 text-sm" style={{ color: "var(--muted)" }}>
                Appears in{" "}
                <span className="tabular-nums font-semibold" style={{ color: "var(--text)" }}>
                  {skillItem.mention_count} of {skillItem.total_postings}
                </span>{" "}
                postings ({(skillItem.demand_share * 100).toFixed(1)}% weighted demand)
              </p>
            </div>

            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close evidence drawer"
              className="btn-secondary flex min-h-[44px] min-w-[44px] items-center justify-center"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {skillItem.evidence.map((post) => (
              <article
                key={post.job_id}
                className="rounded-xl border p-4 transition-colors"
                style={{
                  background: "var(--elevated)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold leading-snug">{post.title}</h3>
                  <span
                    className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium"
                    style={
                      post.weight >= 1
                        ? { background: "rgba(248, 113, 113, 0.16)", color: "var(--danger)" }
                        : { background: "rgba(251, 191, 36, 0.16)", color: "var(--warning)" }
                    }
                  >
                    {post.weight >= 1 ? "Required (1.0)" : "Nice-to-have (0.5)"}
                  </span>
                </div>

                <div
                  className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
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
                  <span className="uppercase tracking-wider">{post.source.replace("_", " ")}</span>
                </div>

                {post.apply_link && (
                  <a
                    href={post.apply_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium"
                    style={{ color: "var(--accent)" }}
                  >
                    <span>View Live Posting</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </article>
            ))}
          </div>
        </div>
      )}
    </dialog>
  );
}
