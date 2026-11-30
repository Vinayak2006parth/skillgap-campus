"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ProfessionalReport } from "@/components/ProfessionalReport";
import { loadReportPayload } from "@/lib/reportStore";
import type { ReportPayload } from "@/lib/reportStore";

export default function ReportPage() {
  const [payload, setPayload] = useState<ReportPayload | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const loadTimer = setTimeout(() => {
      const data = loadReportPayload();
      setPayload(data);
      setLoaded(true);
    }, 0);

    return () => clearTimeout(loadTimer);
  }, []);

  if (!loaded) {
    return (
      <div className="report-loading">
        <div className="report-loading-spinner" />
        <p>Preparing report…</p>
      </div>
    );
  }

  if (!payload) {
    return (
      <div className="report-no-data">
        <h1>No report data found</h1>
        <p>
          Please go back to the main page, run an analysis, and click <strong>Export PDF</strong>.
        </p>
        <Link href="/" className="report-back-btn">← Back to SkillGap Campus</Link>
      </div>
    );
  }

  return (
    <>
      {/* Screen-only controls bar (hidden during print) */}
      <div className="report-controls no-print">
        <div className="report-controls-left">
          <Link href="/" className="report-back-btn">← Back to Dashboard</Link>
        </div>
        <div className="report-controls-center">
          <span className="report-controls-title">
            📄 {payload.analysis.role} · {payload.analysis.city} — Professional Report
          </span>
        </div>
        <div className="report-controls-right">
          <button
            className="report-print-btn"
            onClick={() => window.print()}
          >
            🖨️ Save as PDF / Print
          </button>
        </div>
      </div>

      <ProfessionalReport
        analysis={payload.analysis}
        roadmap={payload.roadmap}
        evidence={payload.evidence}
        candidateName={payload.candidateName}
        generatedAt={payload.generatedAt}
      />
    </>
  );
}
