import type { AnalyzeResponse, CampusReportResponse, RoadmapResponse } from "./types";

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function csvCell(val: unknown): string {
  const str = val === null || val === undefined ? "" : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "report";
}

export function downloadStudentMarkdownReport(
  result: AnalyzeResponse,
  roadmap: RoadmapResponse | null
) {
  const lines: string[] = [
    `# SkillGap Campus — Readiness & Skill-Gap Report`,
    ``,
    `- **Target Role:** ${result.role}`,
    `- **City:** ${result.city}`,
    `- **Branch:** ${result.branch}`,
    `- **Readiness Match Score:** ${result.match_score}% (${result.total_postings} live postings analyzed)`,
    ...(result.post_skill_match_score
      ? [`- **Projected Score After Learning Top 3 Gaps (${result.unlocked_target_skills?.join(", ")}):** ${result.post_skill_match_score}%`]
      : []),
    ...(result.compensation?.disclosed_count
      ? [
          `- **Market Pay (${result.compensation.disclosed_count} disclosed):** ${
            result.compensation.annual_median_lpa
              ? `Median ₹${result.compensation.annual_median_lpa}L/yr (Range ₹${result.compensation.annual_min_lpa}L–₹${result.compensation.annual_max_lpa}L)`
              : result.compensation.monthly_median_inr
                ? `Median ₹${Math.round(result.compensation.monthly_median_inr / 1000)}K/mo`
                : result.compensation.sample_ranges.join(", ")
          }`,
        ]
      : []),
    ``,
    `## Covered Skills (${result.covered_skills.length})`,
    result.covered_skills.length ? result.covered_skills.map((s) => `- ${s}`).join("\n") : "_None matched yet_",
    ``,
    `## Missing Skills Ranked by Demand (${result.missing_skills.length})`,
    `| Rank | Skill | Demand % | Mentions | Median Pay |`,
    `|---:|---|---:|---:|---|`,
    ...result.missing_skills.map((m, idx) => {
      const pay = m.median_annual_lpa
        ? `~₹${m.median_annual_lpa}L/yr`
        : m.median_monthly_inr
          ? `~₹${Math.round(m.median_monthly_inr / 1000)}K/mo`
          : "—";
      return `| ${idx + 1} | ${m.skill} | ${(m.demand_share * 100).toFixed(1)}% | ${m.mention_count}/${m.total_postings} | ${pay} |`;
    }),
  ];

  if (result.unlock_opportunities?.length) {
    lines.push(``, `## Jobs Unlocked Next (After Learning Missing Skills)`);
    for (const job of result.unlock_opportunities) {
      lines.push(
        `- **${job.title}** at ${job.company} (${job.location}) — ${job.current_match_percent}% -> **${job.after_learning_match_percent}%** (Learn: ${job.skills_needed_to_unlock.join(", ")})`
      );
    }
  }

  if (roadmap?.weeks?.length) {
    lines.push(``, `## 30-Day Learning Roadmap`);
    for (const w of roadmap.weeks) {
      lines.push(``, `### Week ${w.week}: ${w.focus_skill}`, w.summary);
      for (const t of w.tasks) {
        lines.push(`- [ ] ${t}`);
      }
      if (w.resources.length) {
        lines.push(`**Free Resources:**`);
        for (const r of w.resources) {
          lines.push(`- [${r.title}](${r.url})`);
        }
      }
    }
  }

  triggerDownload(
    `skillgap-${slugify(result.role)}-${slugify(result.city)}.md`,
    lines.join("\n"),
    "text/markdown;charset=utf-8"
  );
}

export function downloadStudentCsvReport(result: AnalyzeResponse) {
  const rows: string[][] = [
    ["SkillGap Campus Student Report", result.role, result.city, result.branch, `Match ${result.match_score}%`],
    [],
    ["Section", "Skill / Company", "Demand % / Openings", "Status / Location", "Median Pay / Link"],
  ];

  const coveredSet = new Set(result.covered_skills.map((s) => s.toLowerCase()));
  for (const sk of result.top_skills) {
    const pay = sk.median_annual_lpa
      ? `~₹${sk.median_annual_lpa}L/yr`
      : sk.median_monthly_inr
        ? `~₹${Math.round(sk.median_monthly_inr / 1000)}K/mo`
        : "";
    rows.push([
      "Top Skill",
      sk.skill,
      `${(sk.demand_share * 100).toFixed(1)}%`,
      coveredSet.has(sk.skill.toLowerCase()) ? "Covered" : "Missing Gap",
      pay,
    ]);
  }

  for (const c of result.hiring_companies) {
    rows.push(["Hiring Lead", c.company, String(c.openings), c.location || result.city, c.apply_link || ""]);
  }

  if (result.unlock_opportunities?.length) {
    for (const u of result.unlock_opportunities) {
      rows.push([
        "Unlock Opportunity",
        `${u.title} (${u.company})`,
        `${u.current_match_percent}% -> ${u.after_learning_match_percent}%`,
        `Learn: ${u.skills_needed_to_unlock.join(" + ")}`,
        u.apply_link || "",
      ]);
    }
  }

  const csv = "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  triggerDownload(
    `skillgap-${slugify(result.role)}-${slugify(result.city)}.csv`,
    csv,
    "text/csv;charset=utf-8"
  );
}

export function downloadCampusTpoCsv(report: CampusReportResponse) {
  const rows: string[][] = [
    ["SkillGap Campus TPO Placement Report", `Branch: ${report.branch}`, `Role: ${report.role}`, `City: ${report.city}`, `Students: ${report.total_students}`],
    [],
    ["Branch Readiness Leaderboard"],
    ["Branch", "Total Students", "Sample", "Real", "Avg Match %"],
    ...report.branch_breakdown.map((b) => [
      b.branch,
      String(b.student_count),
      String(b.sample_count),
      String(b.real_count),
      `${b.avg_match_score}%`,
    ]),
    [],
    ["Campus Priority Skill Gaps"],
    ["Skill", "Market Demand %", "Students Lacking %", "Students Lacking", "Priority Score"],
    ...report.top_gaps.map((g) => [
      g.skill,
      `${(g.demand_share * 100).toFixed(1)}%`,
      `${(g.lacking_share * 100).toFixed(1)}%`,
      `${g.students_lacking}/${g.total_students}`,
      `${(g.workshop_priority * 100).toFixed(1)}%`,
    ]),
    [],
    ["Recommended Workshops"],
    ["Workshop Title", "Target Skill", "Duration", "Format", "Priority %"],
    ...report.workshops.map((w) => [
      w.title,
      w.target_skill,
      w.suggested_duration,
      w.recommended_format,
      `${(w.priority_score * 100).toFixed(1)}%`,
    ]),
    [],
    ["Hiring Partners"],
    ["Company", "Openings", "Sample Role", "Location", "Apply Link"],
    ...report.hiring_companies.map((h) => [
      h.company,
      String(h.openings),
      h.sample_title,
      h.location,
      h.apply_link || "",
    ]),
  ];

  const csv = "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  triggerDownload(
    `tpo-placement-report-${slugify(report.branch)}-${slugify(report.role)}.csv`,
    csv,
    "text/csv;charset=utf-8"
  );
}
