import type { Metadata } from "next";
import "./report.css";

export const metadata: Metadata = {
  title: "SkillGap Campus — Professional Report",
  description: "Job Market & Student Skill Gap Intelligence Report",
};

/**
 * Report sub-layout: does NOT re-declare <html>/<body> to avoid
 * React hydration mismatch. The root layout handles those.
 * We apply report-body class via a wrapper div.
 */
export default function ReportLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="report-body" id="report-layout-root">
      {children}
    </div>
  );
}
