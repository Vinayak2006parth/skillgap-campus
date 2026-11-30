"use client";

import { useEffect, useState } from "react";
import { ProfessionalReport } from "@/components/ProfessionalReport";
import { loadReportPayload } from "@/lib/reportStore";
import type { ReportPayload } from "@/lib/reportStore";

export default function ReportPage() {
  const [payload, setPayload] = useState<ReportPayload | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const data = loadReportPayload();
    setPayload(data);
    setLoaded(true);

    if (data) {
      // Auto-trigger print after content renders
      const timer = setTimeout(() => {
        window.print();
      }, 1200);
      return () => clearTimeout(timer);
    }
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
        <a href="/" className="report-back-btn">← Back to SkillGap Campus</a>
      </div>
    );
  }

  return (
    <>
      {/* Screen-only controls bar (hidden during print) */}
      <div className="report-controls no-print">
        <div className="report-controls-left">
          <a href="/" className="report-back-btn">← Back to Dashboard</a>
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
        candidateName={payload.candidateName}
        generatedAt={payload.generatedAt}
      />
    </>
  );
}
