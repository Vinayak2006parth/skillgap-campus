"use client";

/**
 * ProfessionalReport.tsx
 * Complete 10-section premium PDF report for SkillGap Campus.
 * Rendered at /report and printed via window.print().
 *
 * Sections:
 *  1. Cover Page
 *  2. Executive Summary
 *  3. Candidate Skill Assessment
 *  4. Job Market Intelligence
 *  5. Detailed Skill Gap Analysis
 *  6. Active Hiring Companies
 *  7. Job Posting Evidence & Market Insights
 *  8. Personalized 30-Day Learning Roadmap
 *  9. Career Action Plan
 * 10. Methodology, Data Sources & Disclaimer
 */

import React from "react";
import type { AnalyzeResponse, RoadmapResponse, SkillDemandItem } from "@/lib/types";

// ─── Helpers ────────────────────────────────────────────────────────────────

function fmt(n: number, dec = 1) {
  return n.toFixed(dec);
}

function demandPct(item: SkillDemandItem) {
  return Number((item.demand_share * 100).toFixed(1));
}

function priorityLabel(pct: number): { label: string; cls: string } {
  if (pct >= 25) return { label: "HIGH PRIORITY", cls: "priority-high" };
  if (pct >= 12) return { label: "MEDIUM PRIORITY", cls: "priority-medium" };
  return { label: "LOW PRIORITY", cls: "priority-low" };
}

function scoreLabel(score: number) {
  if (score >= 70) return "Job-Ready";
  if (score >= 50) return "Competitive";
  if (score >= 30) return "Developing";
  return "Early Stage";
}

function scoreColor(score: number) {
  if (score >= 70) return "#1e8f5e";
  if (score >= 50) return "#247C83";
  if (score >= 30) return "#c17d0a";
  return "#b03a2e";
}

function getInitials(name: string) {
  const words = name.trim().split(/\s+/);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function today(isoStr: string) {
  const d = new Date(isoStr);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });
}

function timeOf(isoStr: string) {
  const d = new Date(isoStr);
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
}

function clamp(val: number, min = 0, max = 100) {
  return Math.min(max, Math.max(min, val));
}

// Market observations based on real data
function marketObservations(topSkills: SkillDemandItem[], role: string): string[] {
  const top3 = topSkills.slice(0, 3).map((s) => `${s.skill} (${demandPct(s)}%)`).join(", ");
  const highDemand = topSkills.filter((s) => demandPct(s) >= 25).length;
  const obs: string[] = [];
  obs.push(`The top three in-demand skills for ${role} are: ${top3}.`);
  if (highDemand > 0) {
    obs.push(`${highDemand} skill${highDemand > 1 ? "s" : ""} show high-priority demand (≥25% of postings), indicating core requirements.`);
  }
  obs.push(`Analysis is based on ${topSkills[0]?.total_postings ?? "N/A"} live job postings, providing a statistically significant market sample.`);
  return obs;
}

function getActionPlan(role: string, missingSkills: SkillDemandItem[], coveredSkills: string[]) {
  const topMissing = missingSkills.slice(0, 3).map((s) => s.skill);
  const projects: string[] = [];
  const interview: string[] = [];
  const resume: string[] = [];

  if (role.toLowerCase().includes("web") || role.toLowerCase().includes("frontend")) {
    projects.push("Build a responsive portfolio website showcasing 3–4 original projects");
    projects.push("Create a full-stack CRUD application using a modern framework");
    interview.push("Practice JavaScript closure, async/await, and event loop questions");
    interview.push("Review CSS layout (Flexbox, Grid) with hands-on exercises");
  } else if (role.toLowerCase().includes("data") || role.toLowerCase().includes("analyst")) {
    projects.push("Complete an end-to-end data analysis project using a public dataset");
    projects.push("Build a Tableau/Power BI dashboard and publish it online");
    interview.push("Practice SQL queries (JOINs, subqueries, window functions)");
    interview.push("Review statistics fundamentals: mean, median, standard deviation");
  } else if (role.toLowerCase().includes("machine learning") || role.toLowerCase().includes("ml") || role.toLowerCase().includes("ai")) {
    projects.push("Train and deploy a machine learning model on a public dataset");
    projects.push("Implement a recommendation system or classification pipeline");
    interview.push("Review core ML algorithms: linear regression, decision trees, neural networks");
    interview.push("Practice Python data manipulation with pandas and NumPy");
  } else {
    projects.push("Build a capstone project demonstrating the top 3 required skills");
    projects.push("Contribute to an open-source project in your domain");
    interview.push("Practice role-specific technical questions from LeetCode or HackerRank");
    interview.push("Review system design fundamentals");
  }

  topMissing.forEach((skill) => {
    projects.push(`Build a mini-project specifically showcasing your ${skill} skills`);
  });

  resume.push("Quantify achievements with specific numbers (e.g., 'reduced load time by 40%')");
  resume.push("Align resume keywords with terms in the job description");
  resume.push(`Highlight proficiency in: ${coveredSkills.slice(0, 5).join(", ")}`);

  const recommended: string[] = [];
  if (role.toLowerCase().includes("web developer")) {
    recommended.push("Frontend Developer", "Full Stack Developer", "React Developer");
  } else if (role.toLowerCase().includes("data analyst")) {
    recommended.push("Business Analyst", "BI Developer", "Data Engineer");
  } else {
    recommended.push("Junior " + role, role + " Trainee", "Associate " + role);
  }

  return { projects, interview, resume, recommended };
}

// ─── Sub-components ─────────────────────────────────────────────────────────

function PageBreak() {
  return <div className="page-break" />;
}

function SectionHeader({ number, title, subtitle }: { number: string; title: string; subtitle?: string }) {
  return (
    <div className="section-header">
      <div className="section-number">{number}</div>
      <div>
        <h2 className="section-title">{title}</h2>
        {subtitle && <p className="section-subtitle">{subtitle}</p>}
      </div>
    </div>
  );
}

function KpiCard({ label, value, unit, color }: { label: string; value: string | number; unit?: string; color?: string }) {
  return (
    <div className="kpi-card">
      <div className="kpi-value" style={{ color: color || "#14243A" }}>
        {value}
        {unit && <span className="kpi-unit">{unit}</span>}
      </div>
      <div className="kpi-label">{label}</div>
    </div>
  );
}

function SkillBar({ skill, pct, covered }: { skill: string; pct: number; covered: boolean }) {
  const barColor = covered ? "#1e8f5e" : pct >= 25 ? "#b03a2e" : "#c17d0a";
  return (
    <div className="skill-bar-row">
      <div className="skill-bar-label">{skill}</div>
      <div className="skill-bar-track">
        <div className="skill-bar-fill" style={{ width: `${clamp(pct)}%`, backgroundColor: barColor }} />
      </div>
      <div className="skill-bar-pct">{pct}%</div>
      <div className={`skill-bar-status ${covered ? "status-covered" : "status-gap"}`}>
        {covered ? "✓ Covered" : "✗ Gap"}
      </div>
    </div>
  );
}

// ─── Section Components ──────────────────────────────────────────────────────

function CoverPage({ analysis, generatedAt, candidateName }: { analysis: AnalyzeResponse; generatedAt: string; candidateName?: string }) {
  const score = Math.round(analysis.match_score);
  return (
    <div className="cover-page">
      {/* Top bar */}
      <div className="cover-topbar">
        <div className="cover-logo">
          <div className="cover-logo-icon">SC</div>
          <div>
            <div className="cover-logo-name">SkillGap Campus</div>
            <div className="cover-logo-tagline">Live Job Market Intelligence</div>
          </div>
        </div>
        <div className="cover-confidential">CONFIDENTIAL REPORT</div>
      </div>

      {/* Hero area */}
      <div className="cover-hero">
        <div className="cover-badge">Job Market & Skill Gap Intelligence</div>
        <h1 className="cover-title">
          Job Market &amp; Student<br />
          Skill Gap Intelligence<br />
          Report
        </h1>
        <p className="cover-subtitle">Data-Driven Career Intelligence &amp; Skill Gap Analysis</p>
      </div>

      {/* Meta grid */}
      <div className="cover-meta-grid">
        <div className="cover-meta-item">
          <div className="cover-meta-label">Target Job Role</div>
          <div className="cover-meta-value">{analysis.role}</div>
        </div>
        <div className="cover-meta-item">
          <div className="cover-meta-label">Target Location</div>
          <div className="cover-meta-value">{analysis.city}</div>
        </div>
        <div className="cover-meta-item">
          <div className="cover-meta-label">Academic Branch</div>
          <div className="cover-meta-value">{analysis.branch}</div>
        </div>
        <div className="cover-meta-item">
          <div className="cover-meta-label">Postings Analyzed</div>
          <div className="cover-meta-value">{analysis.total_postings}</div>
        </div>
        <div className="cover-meta-item">
          <div className="cover-meta-label">Report Date</div>
          <div className="cover-meta-value">{today(generatedAt)}</div>
        </div>
        <div className="cover-meta-item">
          <div className="cover-meta-label">Generated At</div>
          <div className="cover-meta-value">{timeOf(generatedAt)}</div>
        </div>
        {candidateName && (
          <div className="cover-meta-item">
            <div className="cover-meta-label">Candidate</div>
            <div className="cover-meta-value">{candidateName}</div>
          </div>
        )}
      </div>

      {/* Score ring */}
      <div className="cover-score-section">
        <div className="cover-score-ring" style={{ borderColor: scoreColor(score) }}>
          <div className="cover-score-num" style={{ color: scoreColor(score) }}>{score}%</div>
          <div className="cover-score-label">Match Score</div>
        </div>
        <div className="cover-score-info">
          <div className="cover-score-status" style={{ color: scoreColor(score) }}>{scoreLabel(score)}</div>
          <div className="cover-score-desc">
            Your current skill profile matches <strong>{score}%</strong> of employer requirements
            for <strong>{analysis.role}</strong> positions in <strong>{analysis.city}</strong>.
          </div>
        </div>
      </div>

      {/* Footer strip */}
      <div className="cover-footer">
        <span>Powered by Live Scrapingdog Job &amp; Search Intelligence</span>
        <span>SkillGap Campus © {new Date(generatedAt).getFullYear()}</span>
      </div>
    </div>
  );
}

function ExecutiveSummary({ analysis }: { analysis: AnalyzeResponse }) {
  const score = Math.round(analysis.match_score);
  const topMissing3 = analysis.missing_skills.slice(0, 3);
  const obs = marketObservations(analysis.top_skills, analysis.role);

  const readiness =
    score >= 70
      ? `The candidate demonstrates strong market readiness for ${analysis.role} roles in ${analysis.city}, covering ${analysis.covered_skills.length} of the top-15 employer-required skills. Immediate job applications are recommended.`
      : score >= 50
      ? `The candidate has a competitive foundation for ${analysis.role} roles, with ${analysis.covered_skills.length} market-aligned skills. Targeted upskilling in ${topMissing3.length} key areas will significantly improve hire-ability.`
      : score >= 30
      ? `The candidate is in a developing stage for ${analysis.role} roles. With ${analysis.missing_skills.length} skill gaps identified, a structured 30-day learning plan is recommended before active job applications.`
      : `The candidate is at an early stage for ${analysis.role} roles in ${analysis.city}. The 30-day roadmap and skill-gap analysis in this report provide a clear upskilling pathway.`;

  const nextActions = [
    `Focus immediately on learning: ${topMissing3.map((s) => s.skill).join(", ")}`,
    `Build portfolio projects demonstrating ${analysis.covered_skills.slice(0, 2).join(" and ")} proficiency`,
    score >= 50 ? "Begin applying to companies listed in Section 6 of this report" : "Complete the 30-Day Learning Roadmap before job applications",
  ];

  return (
    <div className="report-section">
      <SectionHeader number="02" title="Executive Summary" subtitle="At-a-Glance Market Readiness Overview" />

      {/* KPI Row */}
      <div className="kpi-row">
        <KpiCard label="Skill Match Score" value={score} unit="%" color={scoreColor(score)} />
        <KpiCard label="Postings Analyzed" value={analysis.total_postings} color="#14243A" />
        <KpiCard label="Skills Matched" value={analysis.covered_skills.length} color="#1e8f5e" />
        <KpiCard label="Skill Gaps" value={analysis.missing_skills.length} color="#b03a2e" />
        <KpiCard label="Hiring Companies" value={analysis.hiring_companies.length} color="#247C83" />
      </div>

      {/* Readiness narrative */}
      <div className="exec-narrative">
        <h3 className="exec-sub-title">Market Readiness Assessment</h3>
        <p className="exec-text">{readiness}</p>
      </div>

      {/* Three columns */}
      <div className="exec-three-col">
        <div className="exec-col">
          <div className="exec-col-header" style={{ background: "#EAF7F7", borderLeft: "4px solid #247C83" }}>
            <span className="exec-col-icon">📊</span>
            <strong>Market Findings</strong>
          </div>
          <ul className="exec-list">
            {obs.map((o, i) => <li key={i}>{o}</li>)}
          </ul>
        </div>
        <div className="exec-col">
          <div className="exec-col-header" style={{ background: "#FEF3F2", borderLeft: "4px solid #b03a2e" }}>
            <span className="exec-col-icon">⚠️</span>
            <strong>Critical Skill Gaps</strong>
          </div>
          <ul className="exec-list">
            {topMissing3.map((s) => (
              <li key={s.skill}><strong>{s.skill}</strong> — required in {demandPct(s)}% of postings ({s.mention_count} jobs)</li>
            ))}
            {topMissing3.length === 0 && <li>No critical skill gaps identified. Excellent profile alignment.</li>}
          </ul>
        </div>
        <div className="exec-col">
          <div className="exec-col-header" style={{ background: "#F0FFF4", borderLeft: "4px solid #1e8f5e" }}>
            <span className="exec-col-icon">🎯</span>
            <strong>Recommended Actions</strong>
          </div>
          <ul className="exec-list">
            {nextActions.map((a, i) => <li key={i}>{a}</li>)}
          </ul>
        </div>
      </div>

      {/* Score interpretation */}
      <div className="score-interp-box" style={{ borderColor: scoreColor(score) }}>
        <div className="score-interp-label" style={{ color: scoreColor(score) }}>
          Score Interpretation: {scoreLabel(score)} ({score}%)
        </div>
        <div className="score-scale">
          {[
            { label: "Early Stage", range: "0–29%", color: "#b03a2e" },
            { label: "Developing", range: "30–49%", color: "#c17d0a" },
            { label: "Competitive", range: "50–69%", color: "#247C83" },
            { label: "Job-Ready", range: "70–100%", color: "#1e8f5e" },
          ].map((s) => (
            <div key={s.label} className="score-scale-item">
              <div className="score-scale-dot" style={{ background: s.color }} />
              <div>
                <div className="score-scale-name" style={{ color: s.color }}>{s.label}</div>
                <div className="score-scale-range">{s.range}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function CandidateSkillAssessment({ analysis }: { analysis: AnalyzeResponse }) {
  const score = Math.round(analysis.match_score);
  const coveredSet = new Set(analysis.covered_skills.map((s) => s.toLowerCase()));

  return (
    <div className="report-section">
      <SectionHeader number="03" title="Candidate Skill Assessment" subtitle="Detailed Profile vs. Market Demand Comparison" />

      <div className="skill-assess-top">
        {/* Score ring */}
        <div className="skill-score-ring-wrap">
          <svg viewBox="0 0 120 120" width="120" height="120">
            <circle cx="60" cy="60" r="52" fill="none" stroke="#EAF0F4" strokeWidth="10" />
            <circle
              cx="60" cy="60" r="52"
              fill="none"
              stroke={scoreColor(score)}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${(score / 100) * 326.7} 326.7`}
              transform="rotate(-90 60 60)"
            />
          </svg>
          <div className="skill-score-label">
            <div className="skill-score-num" style={{ color: scoreColor(score) }}>{score}%</div>
            <div className="skill-score-text">Match</div>
          </div>
        </div>

        {/* Summary stats */}
        <div className="skill-assess-stats">
          <div className="stat-pill" style={{ background: "#F0FFF4", border: "1px solid #c3eeda", color: "#1e8f5e" }}>
            ✓ {analysis.covered_skills.length} Skills Covered
          </div>
          <div className="stat-pill" style={{ background: "#FEF3F2", border: "1px solid #f5c6c3", color: "#b03a2e" }}>
            ✗ {analysis.missing_skills.length} Skills Missing
          </div>
          <div className="stat-pill" style={{ background: "#EAF7F7", border: "1px solid #c3dfe0", color: "#247C83" }}>
            📋 {analysis.student_skills.length} Total Profile Skills
          </div>
          <div className="stat-pill" style={{ background: "#EAF0F4", border: "1px solid #c8d5e3", color: "#14243A" }}>
            🏢 {analysis.total_postings} Market Postings
          </div>
        </div>
      </div>

      {/* Your skills */}
      {analysis.student_skills.length > 0 && (
        <div className="skill-chips-section">
          <h3 className="skill-chips-title">Your Current Skill Profile</h3>
          <div className="skill-chips">
            {analysis.student_skills.map((skill) => {
              const isCovered = coveredSet.has(skill.toLowerCase());
              return (
                <span key={skill} className={`skill-chip ${isCovered ? "chip-covered" : "chip-neutral"}`}>
                  {isCovered ? "✓ " : ""}{skill}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Assessment table */}
      <h3 className="table-heading">Skill-by-Skill Assessment (Top 15 Market Skills)</h3>
      <table className="report-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Skill</th>
            <th>Your Status</th>
            <th>Market Demand</th>
            <th>Postings</th>
            <th>Assessment</th>
          </tr>
        </thead>
        <tbody>
          {analysis.top_skills.slice(0, 15).map((item, idx) => {
            const isCovered = coveredSet.has(item.skill.toLowerCase());
            const pct = demandPct(item);
            const { label, cls } = priorityLabel(pct);
            return (
              <tr key={item.skill} className={idx % 2 === 0 ? "row-even" : "row-odd"}>
                <td className="td-center">{idx + 1}</td>
                <td className="td-bold">{item.skill}</td>
                <td>
                  <span className={isCovered ? "badge-covered" : "badge-gap"}>
                    {isCovered ? "✓ You Have It" : "✗ Missing"}
                  </span>
                </td>
                <td className="td-center">{pct}%</td>
                <td className="td-center">{item.mention_count} / {item.total_postings}</td>
                <td>
                  {isCovered ? (
                    <span className="badge-strength">Strength</span>
                  ) : (
                    <span className={cls}>{label}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Bar chart */}
      <h3 className="table-heading" style={{ marginTop: "20px" }}>Visual Demand Bars</h3>
      <div className="bar-chart-section">
        {analysis.top_skills.slice(0, 15).map((item) => {
          const isCovered = coveredSet.has(item.skill.toLowerCase());
          return (
            <SkillBar key={item.skill} skill={item.skill} pct={demandPct(item)} covered={isCovered} />
          );
        })}
      </div>
      <div className="chart-legend">
        <span className="legend-dot" style={{ background: "#1e8f5e" }} /> Covered (you have it)
        <span className="legend-dot" style={{ background: "#b03a2e", marginLeft: "16px" }} /> High-Priority Gap
        <span className="legend-dot" style={{ background: "#c17d0a", marginLeft: "16px" }} /> Medium-Priority Gap
      </div>
    </div>
  );
}

function MarketIntelligence({ analysis }: { analysis: AnalyzeResponse }) {
  const coveredSet = new Set(analysis.covered_skills.map((s) => s.toLowerCase()));
  const obs = marketObservations(analysis.top_skills, analysis.role);
  const top5 = analysis.top_skills.slice(0, 5);
  const maxPct = top5.length > 0 ? demandPct(top5[0]) : 1;

  return (
    <div className="report-section">
      <SectionHeader number="04" title="Job Market Intelligence" subtitle={`Live Skill Demand Analysis — ${analysis.role} in ${analysis.city}`} />

      {/* Summary strip */}
      <div className="market-strip">
        <div className="market-strip-item">
          <div className="market-strip-num">{analysis.total_postings}</div>
          <div className="market-strip-label">Job Postings Analyzed</div>
        </div>
        <div className="market-strip-item">
          <div className="market-strip-num">{analysis.top_skills.length}</div>
          <div className="market-strip-label">Unique Skills Detected</div>
        </div>
        <div className="market-strip-item">
          <div className="market-strip-num">{analysis.hiring_companies.length}</div>
          <div className="market-strip-label">Companies Hiring</div>
        </div>
        <div className="market-strip-item">
          <div className="market-strip-num">
            {analysis.top_skills.length > 0 ? `${demandPct(analysis.top_skills[0])}%` : "N/A"}
          </div>
          <div className="market-strip-label">Top Skill Demand</div>
        </div>
      </div>

      {/* Full table */}
      <h3 className="table-heading">Top 15 In-Demand Skills Ranked by Market Demand</h3>
      <table className="report-table">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Skill</th>
            <th>Demand %</th>
            <th>Postings</th>
            <th>Required</th>
            <th>Nice-to-Have</th>
            <th>Your Status</th>
          </tr>
        </thead>
        <tbody>
          {analysis.top_skills.slice(0, 15).map((item, idx) => {
            const isCovered = coveredSet.has(item.skill.toLowerCase());
            const pct = demandPct(item);
            return (
              <tr key={item.skill} className={idx % 2 === 0 ? "row-even" : "row-odd"}>
                <td className="td-center">#{idx + 1}</td>
                <td className="td-bold">{item.skill}</td>
                <td className="td-center">{pct}%</td>
                <td className="td-center">{item.mention_count} / {item.total_postings}</td>
                <td className="td-center">{item.required_count}</td>
                <td className="td-center">{item.nice_to_have_count}</td>
                <td>
                  <span className={isCovered ? "badge-covered" : "badge-gap"}>
                    {isCovered ? "✓ Covered" : "✗ Missing"}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Horizontal bar chart */}
      <h3 className="table-heading" style={{ marginTop: "20px" }}>Market Demand Chart</h3>
      <div className="market-chart">
        {analysis.top_skills.slice(0, 15).map((item, idx) => {
          const isCovered = coveredSet.has(item.skill.toLowerCase());
          const pct = demandPct(item);
          const widthPct = maxPct > 0 ? (pct / maxPct) * 100 : 0;
          const barColor = isCovered ? "#1e8f5e" : pct >= 25 ? "#b03a2e" : "#c17d0a";
          return (
            <div key={item.skill} className="market-chart-row">
              <div className="market-chart-rank">#{idx + 1}</div>
              <div className="market-chart-skill">{item.skill}</div>
              <div className="market-chart-bar-wrap">
                <div className="market-chart-bar" style={{ width: `${widthPct}%`, background: barColor }} />
              </div>
              <div className="market-chart-label">{pct}%</div>
            </div>
          );
        })}
      </div>
      <div className="chart-legend" style={{ marginTop: "8px" }}>
        <span className="legend-dot" style={{ background: "#1e8f5e" }} /> Covered
        <span className="legend-dot" style={{ background: "#b03a2e", marginLeft: "16px" }} /> High Gap (≥25%)
        <span className="legend-dot" style={{ background: "#c17d0a", marginLeft: "16px" }} /> Medium Gap
      </div>

      {/* Key observations */}
      <div className="market-observations">
        <h3 className="obs-title">Key Market Observations</h3>
        {obs.map((o, i) => (
          <div key={i} className="obs-item">
            <div className="obs-dot" />
            <p>{o}</p>
          </div>
        ))}
        <div className="obs-item">
          <div className="obs-dot" />
          <p>
            Data sourced from live job postings via Scrapingdog Google Jobs &amp; LinkedIn API integration.
            Demand percentages represent weighted skill mentions (required skills = 1.0 weight, nice-to-have = 0.5 weight).
          </p>
        </div>
      </div>
    </div>
  );
}

function SkillGapAnalysis({ analysis }: { analysis: AnalyzeResponse }) {
  const highPriority = analysis.missing_skills.filter((s) => demandPct(s) >= 25);
  const medPriority = analysis.missing_skills.filter((s) => demandPct(s) >= 12 && demandPct(s) < 25);
  const lowPriority = analysis.missing_skills.filter((s) => demandPct(s) < 12);

  const renderGroup = (title: string, items: SkillDemandItem[], colorClass: string, bgColor: string, borderColor: string) => {
    if (items.length === 0) return null;
    return (
      <div className="gap-group" style={{ background: bgColor, border: `1px solid ${borderColor}` }}>
        <div className="gap-group-header" style={{ color: borderColor }}>
          {title} ({items.length} skill{items.length !== 1 ? "s" : ""})
        </div>
        <table className="report-table" style={{ marginTop: "8px" }}>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Skill</th>
              <th>Demand %</th>
              <th>Postings Requiring It</th>
              <th>Priority</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => {
              const pct = demandPct(item);
              const { label, cls } = priorityLabel(pct);
              return (
                <tr key={item.skill} className={idx % 2 === 0 ? "row-even" : "row-odd"}>
                  <td className="td-center">#{idx + 1}</td>
                  <td className="td-bold">{item.skill}</td>
                  <td className="td-center">{pct}%</td>
                  <td className="td-center">{item.mention_count} of {item.total_postings}</td>
                  <td><span className={cls}>{label}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="report-section">
      <SectionHeader number="05" title="Detailed Skill Gap Analysis" subtitle="Priority-Ranked Missing Skills with Market Context" />

      {analysis.missing_skills.length === 0 ? (
        <div className="no-gaps-box">
          <div className="no-gaps-icon">🏆</div>
          <div className="no-gaps-title">Excellent! No skill gaps detected.</div>
          <div className="no-gaps-desc">
            Your skill profile covers all top-15 employer requirements for {analysis.role} in {analysis.city}.
            Focus on building portfolio projects and interview preparation.
          </div>
        </div>
      ) : (
        <>
          {/* Summary */}
          <div className="gap-summary">
            <div className="gap-summary-item" style={{ background: "#FEF3F2", border: "1px solid #f5c6c3" }}>
              <div className="gap-summary-num" style={{ color: "#b03a2e" }}>{highPriority.length}</div>
              <div className="gap-summary-label">High Priority Gaps</div>
            </div>
            <div className="gap-summary-item" style={{ background: "#FFFBEB", border: "1px solid #fde68a" }}>
              <div className="gap-summary-num" style={{ color: "#c17d0a" }}>{medPriority.length}</div>
              <div className="gap-summary-label">Medium Priority Gaps</div>
            </div>
            <div className="gap-summary-item" style={{ background: "#F0F9FF", border: "1px solid #bae6fd" }}>
              <div className="gap-summary-num" style={{ color: "#0369a1" }}>{lowPriority.length}</div>
              <div className="gap-summary-label">Low Priority Gaps</div>
            </div>
          </div>

          {/* Priority legend */}
          <div className="priority-legend">
            <div className="priority-legend-item">
              <span className="priority-high">HIGH PRIORITY</span>
              <span>≥25% employer demand — core requirement for this role</span>
            </div>
            <div className="priority-legend-item">
              <span className="priority-medium">MEDIUM PRIORITY</span>
              <span>12–24% employer demand — useful differentiator skill</span>
            </div>
            <div className="priority-legend-item">
              <span className="priority-low">LOW PRIORITY</span>
              <span>&lt;12% employer demand — nice-to-have, learn after core gaps</span>
            </div>
          </div>

          {renderGroup("🔴 HIGH PRIORITY GAPS", highPriority, "priority-high", "#FFF5F5", "#f5c6c3")}
          {renderGroup("🟡 MEDIUM PRIORITY GAPS", medPriority, "priority-medium", "#FFFBEB", "#fde68a")}
          {renderGroup("🔵 LOW PRIORITY GAPS", lowPriority, "priority-low", "#F0F9FF", "#bae6fd")}
        </>
      )}
    </div>
  );
}

function HiringCompanies({ analysis }: { analysis: AnalyzeResponse }) {
  const companies = analysis.hiring_companies;
  const AVATAR_COLORS = ["#6366F1", "#247C83", "#10B981", "#F59E0B", "#EC4899", "#8B5CF6", "#0EA5E9", "#14243A"];

  if (companies.length === 0) {
    return (
      <div className="report-section">
        <SectionHeader number="06" title="Active Hiring Companies" subtitle="Employer Landscape Overview" />
        <div className="no-data-box">
          No company data available for this job market snapshot. This may occur when postings were retrieved without company attribution.
        </div>
      </div>
    );
  }

  return (
    <div className="report-section">
      <SectionHeader number="06" title="Active Hiring Companies" subtitle={`${companies.length} Employers Identified in the ${analysis.city} Job Market`} />

      <table className="report-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Company</th>
            <th>Job Title</th>
            <th>Location</th>
            <th>Open Roles</th>
            <th>Apply Link</th>
          </tr>
        </thead>
        <tbody>
          {companies.map((co, idx) => {
            const color = AVATAR_COLORS[idx % AVATAR_COLORS.length];
            return (
              <tr key={co.company} className={idx % 2 === 0 ? "row-even" : "row-odd"}>
                <td className="td-center">
                  <span className="company-avatar" style={{ background: color }}>{getInitials(co.company)}</span>
                </td>
                <td className="td-bold">{co.company}</td>
                <td>{co.sample_title}</td>
                <td>{co.location || analysis.city}</td>
                <td className="td-center">{co.openings}</td>
                <td>
                  {co.apply_link ? (
                    <a href={co.apply_link} className="report-link" target="_blank" rel="noopener noreferrer">
                      Apply →
                    </a>
                  ) : (
                    <span className="text-muted">Search directly</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="companies-note">
        <strong>Note:</strong> Company data is extracted from live job postings. The number of open roles indicates the count of postings observed
        in the current dataset sample. Apply links lead directly to the original job posting.
      </div>
    </div>
  );
}

function JobPostingEvidence({ analysis }: { analysis: AnalyzeResponse }) {
  // Collect all evidence from top skills
  type EvidenceRow = { company: string; title: string; location: string; applyLink?: string | null; source: string; skills: string[] };
  const evidenceMap = new Map<string, EvidenceRow>();

  for (const skillItem of analysis.top_skills.slice(0, 15)) {
    for (const ev of skillItem.evidence) {
      if (!evidenceMap.has(ev.job_id)) {
        evidenceMap.set(ev.job_id, {
          company: ev.company,
          title: ev.title,
          location: ev.location,
          applyLink: ev.apply_link,
          source: ev.source,
          skills: [],
        });
      }
      evidenceMap.get(ev.job_id)!.skills.push(skillItem.skill);
    }
  }

  const rows = Array.from(evidenceMap.values()).slice(0, 40); // limit for PDF page count

  return (
    <div className="report-section">
      <SectionHeader number="07" title="Job Posting Evidence & Market Insights" subtitle="Real Postings Supporting This Analysis" />

      <div className="evidence-intro">
        This section presents a sample of the actual job postings analyzed to generate this report.
        All skill demand percentages, rankings, and match scores are derived exclusively from these real postings.
        Source links are clickable for verification.
      </div>

      {rows.length === 0 ? (
        <div className="no-data-box">Detailed posting evidence is not available in the current cache snapshot.</div>
      ) : (
        <>
          <table className="report-table evidence-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Company</th>
                <th>Job Role</th>
                <th>Location</th>
                <th>Skills Detected</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => (
                <tr key={idx} className={idx % 2 === 0 ? "row-even" : "row-odd"}>
                  <td className="td-center">{idx + 1}</td>
                  <td className="td-bold">{row.company}</td>
                  <td>{row.title}</td>
                  <td>{row.location}</td>
                  <td className="skills-cell">{row.skills.slice(0, 5).join(", ")}{row.skills.length > 5 ? ` +${row.skills.length - 5}` : ""}</td>
                  <td>
                    {row.applyLink ? (
                      <a href={row.applyLink} className="report-link" target="_blank" rel="noopener noreferrer">
                        {row.source === "linkedin" ? "LinkedIn" : "Google Jobs"} ↗
                      </a>
                    ) : (
                      <span className="text-muted">{row.source === "linkedin" ? "LinkedIn" : "Google Jobs"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="evidence-footer">
            Showing {rows.length} of {analysis.total_postings} postings analyzed. All data collected via Scrapingdog API.
          </div>
        </>
      )}
    </div>
  );
}

function LearningRoadmap({ analysis, roadmap }: { analysis: AnalyzeResponse; roadmap: RoadmapResponse | null }) {
  const weekColors = ["#14243A", "#247C83", "#1e8f5e", "#c17d0a"];
  const weekBg = ["#EEF2F7", "#EAF7F7", "#F0FFF4", "#FFFBEB"];

  if (!roadmap) {
    return (
      <div className="report-section">
        <SectionHeader number="08" title="Personalized 30-Day Learning Roadmap" subtitle="4-Week Action Plan" />
        <div className="no-data-box">
          No roadmap data available. Generate a roadmap from the main dashboard before exporting the PDF.
          The roadmap is dynamically built from your missing skills: {analysis.missing_skills.slice(0, 4).map((s) => s.skill).join(", ")}.
        </div>
      </div>
    );
  }

  return (
    <div className="report-section">
      <SectionHeader number="08" title="Personalized 30-Day Learning Roadmap" subtitle={`4-Week Action Plan for ${analysis.role} — Adapts to Your Actual Skill Gaps`} />

      {/* Timeline overview */}
      <div className="roadmap-timeline-bar">
        {roadmap.weeks.map((week, idx) => (
          <div key={week.week} className="roadmap-timeline-item" style={{ background: weekBg[idx], borderColor: weekColors[idx] }}>
            <div className="roadmap-timeline-week" style={{ color: weekColors[idx] }}>WEEK {week.week}</div>
            <div className="roadmap-timeline-focus">{week.focus_skill}</div>
          </div>
        ))}
      </div>

      {/* Week cards */}
      {roadmap.weeks.map((week, idx) => (
        <div key={week.week} className="week-card" style={{ borderLeft: `4px solid ${weekColors[idx]}`, background: weekBg[idx] }}>
          <div className="week-card-header">
            <div className="week-badge" style={{ background: weekColors[idx] }}>W{week.week}</div>
            <div>
              <div className="week-title">Week {week.week}: {week.focus_skill}</div>
              <div className="week-subtitle">{week.summary}</div>
            </div>
          </div>

          {/* Tasks */}
          <div className="week-tasks">
            <div className="week-tasks-heading">📋 Action Items</div>
            {week.tasks.map((task, ti) => (
              <div key={ti} className="week-task-item">
                <span className="week-task-checkbox">☐</span>
                <span>{task}</span>
              </div>
            ))}
          </div>

          {/* Resources */}
          {week.resources.length > 0 && (
            <div className="week-resources">
              <div className="week-resources-heading">📚 Verified Learning Resources</div>
              <div className="week-resources-grid">
                {week.resources.slice(0, 4).map((res, ri) => (
                  <div key={ri} className="week-resource-card">
                    <div className="resource-title">
                      <a href={res.url} className="report-link" target="_blank" rel="noopener noreferrer">
                        {res.title}
                      </a>
                    </div>
                    {res.snippet && <div className="resource-snippet">{res.snippet}</div>}
                    <div className="resource-url">{res.displayed_link || res.url}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}

      <div className="roadmap-note">
        All learning resources are sourced via live Scrapingdog Google Search results. Links are verified at time of report generation.
        The roadmap is dynamically generated based on your actual missing skills and is not a generic template.
      </div>
    </div>
  );
}

function CareerActionPlan({ analysis }: { analysis: AnalyzeResponse }) {
  const { projects, interview, resume, recommended } = getActionPlan(
    analysis.role,
    analysis.missing_skills,
    analysis.covered_skills
  );

  return (
    <div className="report-section">
      <SectionHeader number="09" title="Career Action Plan" subtitle="Data-Driven Next Steps for Job Market Success" />

      <div className="action-plan-grid">
        {/* Skills to learn */}
        <div className="action-plan-card" style={{ borderColor: "#b03a2e", background: "#FFF5F5" }}>
          <div className="action-card-title" style={{ color: "#b03a2e" }}>🎯 Skills to Learn First</div>
          <ul className="action-list">
            {analysis.missing_skills.slice(0, 5).map((s) => (
              <li key={s.skill}>
                <strong>{s.skill}</strong> — {demandPct(s)}% employer demand
                <div className="action-list-sub">{s.mention_count} of {s.total_postings} postings require this skill</div>
              </li>
            ))}
            {analysis.missing_skills.length === 0 && (
              <li>No critical gaps — focus on advanced topics and portfolio building</li>
            )}
          </ul>
        </div>

        {/* Projects */}
        <div className="action-plan-card" style={{ borderColor: "#247C83", background: "#EAF7F7" }}>
          <div className="action-card-title" style={{ color: "#247C83" }}>🛠️ Projects to Build</div>
          <ul className="action-list">
            {projects.slice(0, 4).map((p, i) => <li key={i}>{p}</li>)}
          </ul>
        </div>

        {/* Resume */}
        <div className="action-plan-card" style={{ borderColor: "#1e8f5e", background: "#F0FFF4" }}>
          <div className="action-card-title" style={{ color: "#1e8f5e" }}>📄 Resume Improvement</div>
          <ul className="action-list">
            {resume.map((r, i) => <li key={i}>{r}</li>)}
            <li>Add a Skills section featuring: {analysis.covered_skills.slice(0, 6).join(", ")}</li>
          </ul>
        </div>

        {/* Interview prep */}
        <div className="action-plan-card" style={{ borderColor: "#c17d0a", background: "#FFFBEB" }}>
          <div className="action-card-title" style={{ color: "#c17d0a" }}>💡 Interview Preparation</div>
          <ul className="action-list">
            {interview.map((it, i) => <li key={i}>{it}</li>)}
            <li>Practice explaining your projects using the STAR method (Situation, Task, Action, Result)</li>
          </ul>
        </div>
      </div>

      {/* Job application strategy */}
      <div className="strategy-box">
        <h3 className="strategy-title">📋 Job Application Strategy</h3>
        <div className="strategy-grid">
          <div>
            <div className="strategy-step-title">Step 1 — Build Skills (Week 1–3)</div>
            <div className="strategy-step-desc">
              Focus on the {Math.min(3, analysis.missing_skills.length)} highest-priority gaps:
              {analysis.missing_skills.slice(0, 3).map((s) => ` ${s.skill}`).join(",") || " continue advancing existing skills"}
            </div>
          </div>
          <div>
            <div className="strategy-step-title">Step 2 — Build Portfolio (Week 2–4)</div>
            <div className="strategy-step-desc">
              Create 2–3 projects that visibly demonstrate your top skills.
              Host on GitHub and deploy at least one project publicly.
            </div>
          </div>
          <div>
            <div className="strategy-step-title">Step 3 — Apply (Week 4+)</div>
            <div className="strategy-step-desc">
              Apply to companies listed in Section 6. Target {analysis.hiring_companies.length > 0 ? analysis.hiring_companies[0].company : "top employers"} first.
              Customize each application to the job description.
            </div>
          </div>
        </div>
      </div>

      {/* Recommended roles */}
      <div className="recommended-roles">
        <h3 className="strategy-title">💼 Recommended Job Roles Based on Your Skills</h3>
        <div className="role-chips">
          {recommended.map((r) => (
            <span key={r} className="role-chip">{r}</span>
          ))}
          <span className="role-chip" style={{ background: "#F0FFF4", border: "1px solid #c3eeda", color: "#1e8f5e" }}>
            {analysis.role} (Target)
          </span>
        </div>
        <p className="recommended-note">
          Role recommendations are based on your current skill profile ({analysis.student_skills.join(", ")}).
          As you acquire missing skills, your fit for {analysis.role} will improve to {Math.min(100, Math.round(analysis.match_score) + 20)}%+ match.
        </p>
      </div>
    </div>
  );
}

function MethodologySection({ analysis, generatedAt }: { analysis: AnalyzeResponse; generatedAt: string }) {
  return (
    <div className="report-section">
      <SectionHeader number="10" title="Methodology, Data Sources & Disclaimer" subtitle="How This Report Was Generated" />

      <div className="methodology-grid">
        <div className="methodology-card">
          <div className="method-card-title">📡 Data Collection</div>
          <ul className="method-list">
            <li><strong>Source:</strong> Live job postings via Scrapingdog Google Jobs &amp; LinkedIn API integration</li>
            <li><strong>Query:</strong> {analysis.role} in {analysis.city}</li>
            <li><strong>Total Postings Retrieved:</strong> {analysis.total_postings}</li>
            <li><strong>Collection Timestamp:</strong> {today(generatedAt)} at {timeOf(generatedAt)}</li>
            <li><strong>Extraction Mode:</strong> {analysis.extraction_mode === "gemini" ? "AI-powered (Google Gemini)" : analysis.extraction_mode === "mixed" ? "AI + Deterministic hybrid" : "Deterministic keyword matching"}</li>
          </ul>
        </div>

        <div className="methodology-card">
          <div className="method-card-title">🔬 Skill Extraction Methodology</div>
          <ul className="method-list">
            <li>Job description text is processed to identify technical skills</li>
            <li>Skills are classified as <em>required</em> (weight 1.0) or <em>nice-to-have</em> (weight 0.5)</li>
            <li>Skill names are normalized to canonical form (e.g., "JS" → "JavaScript")</li>
            <li>Duplicates within a single posting are deduplicated before counting</li>
          </ul>
        </div>

        <div className="methodology-card">
          <div className="method-card-title">📊 Demand Score Calculation</div>
          <ul className="method-list">
            <li><strong>Demand Share</strong> = (sum of skill weights across all postings) / total postings</li>
            <li>A required skill in every posting has demand_share = 1.0 (100%)</li>
            <li>A nice-to-have in every posting has demand_share = 0.5 (50%)</li>
            <li>Top 15 skills are ranked by weighted demand share, then mention count</li>
          </ul>
        </div>

        <div className="methodology-card">
          <div className="method-card-title">🎯 Match Score Calculation</div>
          <ul className="method-list">
            <li>Your skills are compared against the top-15 market skills</li>
            <li><strong>Match Score</strong> = (sum of demand_share for matched skills) / (sum of demand_share for all top-15 skills) × 100</li>
            <li>Skill matching uses normalized lowercase comparison</li>
            <li>Score range: 0% (no matches) to 100% (all top-15 covered)</li>
          </ul>
        </div>
      </div>

      {/* Data sources */}
      <div className="sources-box">
        <div className="sources-title">📌 Data Sources</div>
        <div className="sources-grid">
          <div className="source-item">
            <div className="source-name">Scrapingdog Google Jobs API</div>
            <div className="source-desc">Live job posting retrieval for specified role and location</div>
          </div>
          <div className="source-item">
            <div className="source-name">Scrapingdog LinkedIn API</div>
            <div className="source-desc">LinkedIn job posting data for comprehensive market coverage</div>
          </div>
          <div className="source-item">
            <div className="source-name">Scrapingdog Google Search API</div>
            <div className="source-desc">Learning resource discovery and verification for the roadmap</div>
          </div>
          <div className="source-item">
            <div className="source-name">Google Gemini AI</div>
            <div className="source-desc">Skill extraction from job description text (when available)</div>
          </div>
        </div>
      </div>

      {/* Disclaimer */}
      <div className="disclaimer-box">
        <div className="disclaimer-title">⚠️ Important Disclaimer</div>
        <div className="disclaimer-text">
          <p>
            This report is generated by SkillGap Campus using live job market data and is intended for educational and career planning purposes only.
            It reflects the available job posting sample at the time of data collection and <strong>does not guarantee employment or specific outcomes</strong>.
          </p>
          <p style={{ marginTop: "8px" }}>
            Skill demand percentages are calculated from the retrieved posting sample ({analysis.total_postings} postings) and may not represent the entire job market.
            Job market conditions change over time, and this report should be regenerated periodically for current insights.
          </p>
          <p style={{ marginTop: "8px" }}>
            Recommendations in this report are data-driven suggestions. Career decisions should be made in consultation with academic advisors, placement officers, and industry professionals.
            No API keys, credentials, or confidential system information are disclosed in this report.
          </p>
          <p style={{ marginTop: "8px" }}>
            <strong>Report generated:</strong> {today(generatedAt)} at {timeOf(generatedAt)} |
            <strong> Role:</strong> {analysis.role} |
            <strong> Location:</strong> {analysis.city} |
            <strong> Platform:</strong> SkillGap Campus
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

interface ProfessionalReportProps {
  analysis: AnalyzeResponse;
  roadmap: RoadmapResponse | null;
  candidateName?: string;
  generatedAt?: string;
}

export function ProfessionalReport({ analysis, roadmap, candidateName, generatedAt }: ProfessionalReportProps) {
  const isoNow = generatedAt || new Date().toISOString();

  return (
    <div className="report-root">
      {/* ── Section 1: Cover ─────────────────────────── */}
      <CoverPage analysis={analysis} generatedAt={isoNow} candidateName={candidateName} />

      {/* Running header/footer injected via CSS @page */}

      {/* ── Section 2: Executive Summary ─────────────── */}
      <div className="report-page">
        <div className="page-running-header">
          <span>SkillGap Campus — Job Market &amp; Skill Gap Intelligence Report</span>
          <span>{analysis.role} · {analysis.city}</span>
        </div>
        <ExecutiveSummary analysis={analysis} />
        <div className="page-running-footer">
          <span>{today(isoNow)}</span>
          <span className="page-num">Page <span className="page-counter" /></span>
        </div>
      </div>

      <PageBreak />

      {/* ── Section 3: Skill Assessment ──────────────── */}
      <div className="report-page">
        <div className="page-running-header">
          <span>SkillGap Campus — Candidate Skill Assessment</span>
          <span>{analysis.role} · {analysis.city}</span>
        </div>
        <CandidateSkillAssessment analysis={analysis} />
        <div className="page-running-footer">
          <span>{today(isoNow)}</span>
          <span className="page-num">Page <span className="page-counter" /></span>
        </div>
      </div>

      <PageBreak />

      {/* ── Section 4: Market Intelligence ──────────── */}
      <div className="report-page">
        <div className="page-running-header">
          <span>SkillGap Campus — Job Market Intelligence</span>
          <span>{analysis.role} · {analysis.city}</span>
        </div>
        <MarketIntelligence analysis={analysis} />
        <div className="page-running-footer">
          <span>{today(isoNow)}</span>
          <span className="page-num">Page <span className="page-counter" /></span>
        </div>
      </div>

      <PageBreak />

      {/* ── Section 5: Skill Gap Analysis ────────────── */}
      <div className="report-page">
        <div className="page-running-header">
          <span>SkillGap Campus — Skill Gap Analysis</span>
          <span>{analysis.role} · {analysis.city}</span>
        </div>
        <SkillGapAnalysis analysis={analysis} />
        <div className="page-running-footer">
          <span>{today(isoNow)}</span>
          <span className="page-num">Page <span className="page-counter" /></span>
        </div>
      </div>

      <PageBreak />

      {/* ── Section 6: Hiring Companies ──────────────── */}
      <div className="report-page">
        <div className="page-running-header">
          <span>SkillGap Campus — Active Hiring Companies</span>
          <span>{analysis.role} · {analysis.city}</span>
        </div>
        <HiringCompanies analysis={analysis} />
        <div className="page-running-footer">
          <span>{today(isoNow)}</span>
          <span className="page-num">Page <span className="page-counter" /></span>
        </div>
      </div>

      <PageBreak />

      {/* ── Section 7: Job Posting Evidence ──────────── */}
      <div className="report-page">
        <div className="page-running-header">
          <span>SkillGap Campus — Job Posting Evidence</span>
          <span>{analysis.role} · {analysis.city}</span>
        </div>
        <JobPostingEvidence analysis={analysis} />
        <div className="page-running-footer">
          <span>{today(isoNow)}</span>
          <span className="page-num">Page <span className="page-counter" /></span>
        </div>
      </div>

      <PageBreak />

      {/* ── Section 8: Learning Roadmap ──────────────── */}
      <div className="report-page">
        <div className="page-running-header">
          <span>SkillGap Campus — 30-Day Learning Roadmap</span>
          <span>{analysis.role} · {analysis.city}</span>
        </div>
        <LearningRoadmap analysis={analysis} roadmap={roadmap} />
        <div className="page-running-footer">
          <span>{today(isoNow)}</span>
          <span className="page-num">Page <span className="page-counter" /></span>
        </div>
      </div>

      <PageBreak />

      {/* ── Section 9: Career Action Plan ────────────── */}
      <div className="report-page">
        <div className="page-running-header">
          <span>SkillGap Campus — Career Action Plan</span>
          <span>{analysis.role} · {analysis.city}</span>
        </div>
        <CareerActionPlan analysis={analysis} />
        <div className="page-running-footer">
          <span>{today(isoNow)}</span>
          <span className="page-num">Page <span className="page-counter" /></span>
        </div>
      </div>

      <PageBreak />

      {/* ── Section 10: Methodology ──────────────────── */}
      <div className="report-page">
        <div className="page-running-header">
          <span>SkillGap Campus — Methodology &amp; Disclaimer</span>
          <span>{analysis.role} · {analysis.city}</span>
        </div>
        <MethodologySection analysis={analysis} generatedAt={isoNow} />
        <div className="page-running-footer">
          <span>{today(isoNow)}</span>
          <span className="page-num">Page <span className="page-counter" /></span>
        </div>
      </div>
    </div>
  );
}
