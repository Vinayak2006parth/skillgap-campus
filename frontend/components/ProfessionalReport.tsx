"use client";

import type {
  AnalyzeResponse,
  RoadmapResponse,
  ReportEvidenceResponse,
  ReportPosting,
  SkillDemandItem,
} from "@/lib/types";

interface ProfessionalReportProps {
  analysis: AnalyzeResponse;
  roadmap: RoadmapResponse | null;
  evidence: ReportEvidenceResponse | null;
  candidateName?: string;
  generatedAt: string;
}

const TEAL = "#247C83";
const GREEN = "#39765C";
const AMBER = "#A96F18";
const RED = "#A95050";

function dateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

function demand(item: SkillDemandItem) {
  return Math.max(0, item.demand_share * 100);
}

function scoreTone(value: number) {
  if (value >= 70) return GREEN;
  if (value >= 45) return TEAL;
  if (value >= 25) return AMBER;
  return RED;
}

function initials(value: string) {
  const words = value.trim().split(/\s+/).filter(Boolean);
  if (words.length > 1) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return value.slice(0, 2).toUpperCase() || "CO";
}

function sourceName(source: string) {
  return source === "linkedin" ? "LinkedIn via Scrapingdog" : "Google Jobs via Scrapingdog";
}

function applyUrl(item: ReportPosting["posting"]) {
  return item.apply_link || item.apply_options?.[0]?.link || null;
}

function ReportSection({
  number,
  title,
  subtitle,
  children,
}: {
  number: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <section className="report-page" aria-labelledby={`section-${number}`}>
      <div className="report-running-head">
        <span className="brand-lockup"><span className="brand-mark">SG</span> SkillGap Campus</span>
        <span>Career intelligence · {number} / 10</span>
      </div>
      <header className="section-heading">
        <span className="section-index">{number}</span>
        <div>
          <p className="eyebrow">JOB MARKET &amp; STUDENT SKILL GAP INTELLIGENCE</p>
          <h2 id={`section-${number}`}>{title}</h2>
          <p className="section-subtitle">{subtitle}</p>
        </div>
      </header>
      {children}
      <footer className="report-running-foot">
        <span>SkillGap Campus · Job Market &amp; Student Skill Gap Intelligence Report</span>
        <span>Page number appears in the printed page footer</span>
      </footer>
    </section>
  );
}

function DataNote({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "warning" }) {
  return <p className={`data-note ${tone === "warning" ? "data-note-warning" : ""}`}>{children}</p>;
}

function ScoreRing({ score }: { score: number }) {
  const safeScore = Math.min(100, Math.max(0, score));
  const circumference = 2 * Math.PI * 48;
  return (
    <div className="score-ring" role="img" aria-label={`Weighted market skill match ${safeScore.toFixed(1)} percent`}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="score-track" cx="60" cy="60" r="48" />
        <circle
          className="score-progress"
          cx="60"
          cy="60"
          r="48"
          style={{ stroke: scoreTone(safeScore), strokeDasharray: circumference, strokeDashoffset: circumference * (1 - safeScore / 100) }}
        />
      </svg>
      <div className="score-ring-value">
        <strong>{safeScore.toFixed(0)}%</strong>
        <span>skill match</span>
      </div>
    </div>
  );
}

function Metric({ label, value, detail }: { label: string; value: string | number; detail?: string }) {
  return (
    <div className="metric-card">
      <span className="metric-label">{label}</span>
      <strong>{value}</strong>
      {detail && <span className="metric-detail">{detail}</span>}
    </div>
  );
}

function SectionOne({ analysis, generatedAt, candidateName }: Pick<ProfessionalReportProps, "analysis" | "generatedAt" | "candidateName">) {
  return (
    <section className="cover-page">
      <div className="cover-topline"><span className="cover-brand-mark">SG</span><span>SKILLGAP CAMPUS</span><span className="cover-report-type">CAREER INTELLIGENCE REPORT</span></div>
      <div className="cover-visual" aria-hidden="true">
        <div className="cover-orbit orbit-one" /><div className="cover-orbit orbit-two" /><div className="cover-orbit orbit-three" />
        <div className="cover-signal signal-one" /><div className="cover-signal signal-two" /><div className="cover-signal signal-three" />
        <span className="cover-visual-caption">LIVE MARKET SIGNALS / SKILL ALIGNMENT</span>
      </div>
      <div className="cover-copy">
        <p className="eyebrow cover-eyebrow">DATA-DRIVEN CAREER INTELLIGENCE</p>
        <h1>Job Market &amp;<br />Student Skill Gap<br /><em>Intelligence Report</em></h1>
        <p className="cover-subtitle">A clear view of employer demand, candidate strengths and the next skills to build.</p>
      </div>
      <div className="cover-context">
        <div><span>Target role</span><strong>{analysis.role}</strong></div>
        <div><span>Location</span><strong>{analysis.city}</strong></div>
        <div><span>Postings analyzed</span><strong>{analysis.total_postings.toLocaleString("en-IN")}</strong></div>
      </div>
      <div className="cover-bottom">
        <div><span>Prepared for</span><strong>{candidateName || "Candidate profile"}</strong></div>
        <div><span>Profile / branch</span><strong>{analysis.branch || "Not available"}</strong></div>
        <div><span>Generated</span><strong>{dateTime(generatedAt)}</strong></div>
        <p>SkillGap Campus<br />Live Job Market Radar for Students &amp; Placement Cells</p>
      </div>
    </section>
  );
}

function SectionTwo({ analysis, evidence }: Pick<ProfessionalReportProps, "analysis" | "evidence">) {
  const score = analysis.match_score;
  const count = evidence?.postings.length ?? analysis.total_postings;
  const companies = evidence ? new Set(evidence.postings.map((row) => row.posting.company).filter((name) => name && name.toLowerCase() !== "unknown company")).size : analysis.hiring_companies.length;
  const top = analysis.top_skills.slice(0, 3);
  const gaps = analysis.missing_skills.slice(0, 3);
  return (
    <ReportSection number="02" title="Executive Summary" subtitle="A decision-ready overview of this candidate and the selected job market.">
      <div className="summary-hero">
        <ScoreRing score={score} />
        <div><p className="eyebrow">WEIGHTED MARKET SKILL MATCH</p><h3>{score >= 70 ? "Strong alignment in this sample" : score >= 45 ? "A useful foundation to build on" : "A focused upskilling path is available"}</h3><p>The score compares the candidate’s listed skills with the top market skills in this {analysis.role} sample for {analysis.city}. It describes skill overlap only; it does not predict hiring outcomes.</p></div>
      </div>
      <div className="metric-grid metric-grid-five">
        <Metric label="Market match" value={`${score.toFixed(1)}%`} detail="Demand-weighted" />
        <Metric label="Postings analyzed" value={count} detail="Current sample" />
        <Metric label="Skills matched" value={analysis.covered_skills.length} detail={`of ${analysis.top_skills.length} ranked`} />
        <Metric label="Priority gaps" value={analysis.missing_skills.length} detail="Within top market skills" />
        <Metric label="Companies observed" value={companies} detail="Named in sample" />
      </div>
      <div className="summary-columns">
        <div className="insight-panel"><p className="eyebrow">MARKET SIGNALS</p><h3>What employers mention most</h3>{top.length ? <ol>{top.map((item) => <li key={item.skill}><b>{item.skill}</b><span>{demand(item).toFixed(1)}% weighted demand · {item.mention_count} postings</span></li>)}</ol> : <p>No ranked skill data is available.</p>}</div>
        <div className="insight-panel insight-panel-warm"><p className="eyebrow">NEXT SKILL GAPS</p><h3>Where to focus first</h3>{gaps.length ? <ol>{gaps.map((item) => <li key={item.skill}><b>{item.skill}</b><span>{demand(item).toFixed(1)}% weighted demand · rank {analysis.top_skills.findIndex((skill) => skill.skill === item.skill) + 1}</span></li>)}</ol> : <p>No missing skills were identified in the ranked set.</p>}</div>
      </div>
      <div className="next-actions"><p className="eyebrow">RECOMMENDED NEXT ACTIONS</p><ol><li>Start with {gaps[0]?.skill || "the highest-ranked skill gap"} and follow its week in the personalized roadmap.</li><li>Build a small project that demonstrates the learned skill together with an existing strength.</li><li>Review the original job listings in Section 6 and tailor each application to the stated requirements.</li></ol></div>
    </ReportSection>
  );
}

function SectionThree({ analysis }: { analysis: AnalyzeResponse }) {
  const covered = new Set(analysis.covered_skills.map((skill) => skill.toLowerCase()));
  const coverage = analysis.top_skills.length ? (analysis.covered_skills.length / analysis.top_skills.length) * 100 : 0;
  return (
    <ReportSection number="03" title="Candidate Skill Assessment" subtitle="The candidate profile compared directly with the market’s highest-ranked skills.">
      <div className="assessment-overview"><ScoreRing score={analysis.match_score} /><div><p className="eyebrow">SKILL COVERAGE</p><h3>{analysis.covered_skills.length} of {analysis.top_skills.length} ranked skills covered</h3><div className="coverage-track"><span style={{ width: `${coverage}%` }} /></div><p>{coverage.toFixed(0)}% of the displayed top {analysis.top_skills.length} skills appear in the candidate profile. The match score is weighted by demand, so these two percentages can differ.</p></div></div>
      <div className="skill-chip-block"><h3>Candidate skills provided</h3><div className="skill-chips">{analysis.student_skills.length ? analysis.student_skills.map((skill) => <span className={covered.has(skill.toLowerCase()) ? "skill-chip is-covered" : "skill-chip"} key={skill}>{skill}</span>) : <span className="muted-copy">No candidate skills were provided.</span>}</div></div>
      <div className="skill-chip-block"><h3>Skills matched to ranked market demand</h3><div className="skill-chips">{analysis.covered_skills.length ? analysis.covered_skills.map((skill) => <span className="skill-chip is-covered" key={skill}>{skill}</span>) : <span className="muted-copy">No overlap in the current top-skill set.</span>}</div></div>
      <h3 className="subsection-title">Skill-by-skill assessment</h3>
      <div className="table-wrap"><table className="report-table"><thead><tr><th>Rank</th><th>Skill</th><th>Candidate status</th><th>Market demand</th><th>Postings</th><th>Assessment</th></tr></thead><tbody>
        {analysis.top_skills.map((item, index) => { const has = covered.has(item.skill.toLowerCase()); return <tr key={item.skill}><td>{index + 1}</td><td><strong>{item.skill}</strong></td><td><span className={`status-pill ${has ? "status-match" : "status-missing"}`}>{has ? "Matched" : "Missing"}</span></td><td>{demand(item).toFixed(1)}%</td><td>{item.mention_count} / {item.total_postings}</td><td>{has ? "Current strength" : "Development opportunity"}</td></tr>; })}
      </tbody></table></div>
      <DataNote>Partial skill matches are not returned by the current matching service. A skill is counted as covered when its normalized name matches the candidate’s normalized skill list.</DataNote>
    </ReportSection>
  );
}

function DemandChart({ skills, covered }: { skills: SkillDemandItem[]; covered: Set<string> }) {
  const maxValue = Math.max(...skills.map(demand), 1);
  return <div className="demand-chart" role="img" aria-label="Horizontal bars showing weighted demand for ranked skills"><div className="chart-legend"><span><i className="legend-match" /> In candidate profile</span><span><i className="legend-gap" /> Skill gap</span></div>{skills.map((item, index) => { const has = covered.has(item.skill.toLowerCase()); return <div className="bar-row" key={item.skill}><span className="bar-rank">{String(index + 1).padStart(2, "0")}</span><span className="bar-name">{item.skill}</span><span className="bar-track"><i className={has ? "bar-value bar-value-match" : "bar-value bar-value-gap"} style={{ width: `${(demand(item) / maxValue) * 100}%` }} /></span><strong className="bar-percent">{demand(item).toFixed(1)}%</strong><span className="bar-count">{item.mention_count}/{item.total_postings}</span></div>; })}</div>;
}

function SectionFour({ analysis }: { analysis: AnalyzeResponse }) {
  const covered = new Set(analysis.covered_skills.map((skill) => skill.toLowerCase()));
  const skills = analysis.top_skills.slice(0, 15);
  return (
    <ReportSection number="04" title="Job Market Intelligence" subtitle={`${analysis.role} · ${analysis.city} · ranked employer skill demand from the analyzed posting sample`}>
      <div className="market-callout"><strong>{analysis.total_postings}</strong><p>job postings analyzed<br /><span>{analysis.google_jobs_count ?? 0} Google Jobs · {analysis.linkedin_jobs_count ?? 0} LinkedIn</span></p><span className="market-callout-note">The percentages use weighted required and preferred skill mentions; they are not Google search interest.</span></div>
      <h3 className="subsection-title">Top {skills.length} in-demand skills</h3>
      <DemandChart skills={skills} covered={covered} />
      <div className="table-wrap"><table className="report-table"><thead><tr><th>Rank</th><th>Skill</th><th>Demand</th><th>Postings with skill</th><th>Required mentions</th><th>Preferred mentions</th><th>Profile</th></tr></thead><tbody>{skills.map((item, index) => <tr key={item.skill}><td>{index + 1}</td><td><strong>{item.skill}</strong></td><td>{demand(item).toFixed(1)}%</td><td>{item.mention_count} / {item.total_postings}</td><td>{item.required_count}</td><td>{item.nice_to_have_count}</td><td>{covered.has(item.skill.toLowerCase()) ? "Covered" : "Gap"}</td></tr>)}</tbody></table></div>
      <div className="observation-grid"><div><p className="eyebrow">HIGHEST WEIGHTED DEMAND</p><strong>{skills[0]?.skill || "Not available"}</strong><span>{skills[0] ? `${demand(skills[0]).toFixed(1)}% across this sample` : "No skill data"}</span></div><div><p className="eyebrow">PROFILE OVERLAP</p><strong>{analysis.covered_skills.length} / {skills.length}</strong><span>ranked skills already represented</span></div><div><p className="eyebrow">DATA WINDOW</p><strong>{analysis.is_cached ? "Cached snapshot" : "Current retrieval"}</strong><span>See collection timestamp in Section 10</span></div></div>
      <DataNote tone="warning">Google Trends data is not connected in this project. This report therefore shows employer posting demand only; it does not infer public search interest or trend direction.</DataNote>
    </ReportSection>
  );
}

function priorityTier(index: number, total: number) {
  if (total <= 1 || index < Math.ceil(total / 3)) return "high";
  if (index < Math.ceil((2 * total) / 3)) return "medium";
  return "low";
}

function SectionFive({ analysis, roadmap }: Pick<ProfessionalReportProps, "analysis" | "roadmap">) {
  const gaps = analysis.missing_skills;
  const weekBySkill = new Map((roadmap?.weeks || []).map((week) => [week.focus_skill.toLowerCase(), week.week]));
  return (
    <ReportSection number="05" title="Detailed Skill Gap Analysis" subtitle="Priority follows relative employer demand rank within this candidate’s missing skills.">
      {gaps.length ? <>
        <div className="priority-key"><span className="priority-high">HIGH</span><span className="priority-medium">MEDIUM</span><span className="priority-low">LOW</span><p>Tiers are relative to the missing-skill list in this sample. Demand percentages and posting counts remain the primary evidence.</p></div>
        <div className="table-wrap"><table className="report-table"><thead><tr><th>Demand rank</th><th>Missing skill</th><th>Demand</th><th>Postings</th><th>Priority</th><th>Learning order</th><th>Evidence note</th></tr></thead><tbody>{gaps.map((item, index) => { const rank = analysis.top_skills.findIndex((skill) => skill.skill === item.skill) + 1; const tier = priorityTier(index, gaps.length); const week = weekBySkill.get(item.skill.toLowerCase()); return <tr key={item.skill}><td>{rank || "—"}</td><td><strong>{item.skill}</strong></td><td>{demand(item).toFixed(1)}%</td><td>{item.mention_count} of {item.total_postings}</td><td><span className={`priority-${tier}`}>{tier.toUpperCase()}</span></td><td>{week ? `Week ${week}` : `Sequence ${index + 1}`}</td><td>Observed in {item.mention_count} sampled postings; specific usage varies by listing.</td></tr>; })}</tbody></table></div>
        <div className="gap-detail-list">{gaps.map((item, index) => <article className="gap-detail" key={item.skill}><div><span className={`priority-${priorityTier(index, gaps.length)}`}>{priorityTier(index, gaps.length).toUpperCase()} PRIORITY</span><h3>{item.skill}</h3></div><p>{item.required_count} required mentions and {item.nice_to_have_count} preferred mentions. This skill appears in {item.mention_count} of {item.total_postings} postings in the role and location sample.</p></article>)}</div>
      </> : <div className="empty-state"><h3>No ranked skill gaps in this sample</h3><p>The candidate skills cover the current top market skills. Keep validating against individual job descriptions.</p></div>}
    </ReportSection>
  );
}

function SectionSix({ analysis, evidence }: Pick<ProfessionalReportProps, "analysis" | "evidence">) {
  const postings = evidence?.postings || [];
  const grouped = new Map<string, ReportPosting[]>();
  for (const row of postings) {
    const company = row.posting.company?.trim();
    if (!company || company.toLowerCase() === "unknown company") continue;
    grouped.set(company, [...(grouped.get(company) || []), row]);
  }
  const companies = grouped.size ? Array.from(grouped.entries()).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])) : analysis.hiring_companies.map((lead) => [lead.company, []] as [string, ReportPosting[]]);
  return (
    <ReportSection number="06" title="Active Hiring Companies" subtitle={`${companies.length} named employers in the available ${analysis.city} posting sample`}>
      {companies.length ? <div className="table-wrap"><table className="report-table"><thead><tr><th>Employer</th><th>Role</th><th>Location</th><th>Observed</th><th>Relevant skills</th><th>Posting</th></tr></thead><tbody>{companies.flatMap(([company, rows]) => rows.length ? rows.map((row) => { const url = applyUrl(row.posting); return <tr key={`${company}-${row.posting.job_id}`}><td><span className="company-cell"><i>{initials(company)}</i><strong>{company}</strong></span></td><td>{row.posting.title}</td><td>{row.posting.location || analysis.city}</td><td>{row.posting.posted_date || "Not available"}</td><td>{[...row.required_skills, ...row.nice_to_have].slice(0, 6).join(", ") || "Not extracted"}</td><td>{url ? <a className="report-link" href={url} target="_blank" rel="noreferrer">View posting ↗</a> : "Not available"}</td></tr>; }) : [<tr key={company}><td><span className="company-cell"><i>{initials(company)}</i><strong>{company}</strong></span></td><td>{analysis.hiring_companies.find((lead) => lead.company === company)?.sample_title || "Not available"}</td><td>{analysis.hiring_companies.find((lead) => lead.company === company)?.location || analysis.city}</td><td colSpan={2}>Detailed posting record unavailable</td><td>{analysis.hiring_companies.find((lead) => lead.company === company)?.apply_link ? <a className="report-link" href={analysis.hiring_companies.find((lead) => lead.company === company)?.apply_link || "#"}>View posting ↗</a> : "Not available"}</td></tr>])}</tbody></table></div> : <div className="empty-state"><h3>No named companies available</h3><p>Employer names were not present in the available posting data.</p></div>}
      <DataNote>Only employer names and links returned with job postings are shown. Company career-page URLs and logos are not supplied by the current data sources, so this report does not invent them.</DataNote>
    </ReportSection>
  );
}

function SectionSeven({ analysis, evidence, generatedAt }: Pick<ProfessionalReportProps, "analysis" | "evidence" | "generatedAt">) {
  const postings = evidence?.postings || [];
  return (
    <ReportSection number="07" title="Job Posting Evidence & Market Insights" subtitle="Source-level records and extracted skills behind the market analysis.">
      <div className="evidence-summary"><strong>{postings.length || "—"}</strong><span>full posting records available for this report</span><span>Collected {evidence ? dateTime(evidence.collected_at) : dateTime(generatedAt)}</span></div>
      {postings.length ? <div className="evidence-records">{postings.map((row, index) => { const post = row.posting; const url = applyUrl(post); const skillList = [...row.required_skills, ...row.nice_to_have]; const description = post.description?.trim(); return <article className="evidence-record" key={post.job_id}><div className="evidence-record-top"><span className="evidence-index">{String(index + 1).padStart(2, "0")}</span><div><h3>{post.title}</h3><p>{post.company} · {post.location || analysis.city}</p></div><span className="source-label">{post.source === "linkedin" ? "LinkedIn" : "Google Jobs"}</span></div><div className="evidence-meta"><span>Posted: {post.posted_date || "Not available"}</span><span>Type: {post.employment_type || "Not available"}</span><span>Salary: {post.salary_text || "Not listed"}</span></div><p className="evidence-description">{description ? `${description.slice(0, 420)}${description.length > 420 ? "…" : ""}` : "Description not available in source response."}</p><div className="evidence-skills"><b>Required:</b> {row.required_skills.join(", ") || "Not extracted"}<br /><b>Preferred:</b> {row.nice_to_have.join(", ") || "Not listed"}</div><div className="evidence-record-foot"><span>{sourceName(post.source)}</span>{url ? <a className="report-link" href={url} target="_blank" rel="noreferrer">Open original posting ↗</a> : <span>Source link not supplied</span>}</div>{skillList.length === 0 && <span className="muted-copy">No technical skills extracted from this record.</span>}</article>; })}</div> : <div className="empty-state"><h3>Full posting details are unavailable</h3><p>The analysis summary contains {analysis.total_postings} postings, but complete descriptions and skill extraction records could not be loaded for this report. The ranked demand figures remain available in Sections 3–5.</p></div>}
      <DataNote>Posting text is shortened here for readability. The source link, when supplied, opens the original listing. Demand rankings are calculated across the report’s analysis sample, not from this excerpt alone.</DataNote>
    </ReportSection>
  );
}

function SectionEight({ analysis, roadmap }: Pick<ProfessionalReportProps, "analysis" | "roadmap">) {
  return (
    <ReportSection number="08" title="Personalized 30-Day Learning Roadmap" subtitle={`Four-week plan for ${analysis.role}, using the generated roadmap and its verified search resources`}>
      {roadmap?.weeks.length ? <>
        <div className="roadmap-progress"><span>WEEK 1</span><i /><span>WEEK 2</span><i /><span>WEEK 3</span><i /><span>WEEK 4</span></div>
        <div className="week-list">{roadmap.weeks.map((week) => <article className="week-card" key={week.week}><header><span className="week-number">WEEK {week.week}</span><div><h3>{week.focus_skill}</h3><p>{week.summary}</p></div></header><div className="week-columns"><div><h4>Action checklist</h4>{week.tasks.length ? <ul className="checklist">{week.tasks.map((task, index) => <li key={`${week.week}-${index}`}><span className="check-box" />{task}</li>)}</ul> : <p className="muted-copy">No tasks supplied for this week.</p>}</div><div><h4>Learning resources</h4>{week.resources.length ? <ul className="resource-list">{week.resources.map((resource) => <li key={resource.url}><a href={resource.url} className="report-link" target="_blank" rel="noreferrer">{resource.title} ↗</a>{resource.snippet && <span>{resource.snippet}</span>}</li>)}</ul> : <p className="muted-copy">No verified resource links were returned for this week.</p>}</div></div><p className="week-outcome"><b>Expected outcome:</b> {week.summary}</p></article>)}</div>
        <DataNote>Tasks and skill order come from the roadmap generated for this candidate. Resource links are copied from Scrapingdog Google Search results; no link is added when a verified result was unavailable.</DataNote>
      </> : <div className="empty-state"><h3>Roadmap not included</h3><p>Generate the 30-day roadmap in the dashboard, then export the report again to include its weekly tasks and resource links.</p><p>Current priority gaps: {analysis.missing_skills.slice(0, 4).map((skill) => skill.skill).join(", ") || "None in the ranked set"}.</p></div>}
    </ReportSection>
  );
}

function SectionNine({ analysis }: { analysis: AnalyzeResponse }) {
  const gapList = analysis.missing_skills.slice(0, 5);
  const adjacentRoles = [`Junior ${analysis.role}`, `${analysis.role} Trainee`, `Associate ${analysis.role}`];
  return (
    <ReportSection number="09" title="Career Action Plan" subtitle="Market-backed priorities separated from general career guidance.">
      <div className="action-source-grid"><div className="action-source-card"><p className="eyebrow">DATA-DRIVEN FROM THIS SAMPLE</p><h3>Skills to learn first</h3>{gapList.length ? <ol>{gapList.map((skill) => <li key={skill.skill}><b>{skill.skill}</b><span>{demand(skill).toFixed(1)}% weighted demand · {skill.mention_count}/{skill.total_postings} postings</span></li>)}</ol> : <p>No missing skills in the ranked set. Validate your profile against individual job requirements.</p>}<p>Resume: surface the covered skills that are relevant to each listing, then add evidence from projects that demonstrate them.</p></div><div className="action-source-card guidance-card"><p className="eyebrow">PRACTICAL CAREER GUIDANCE</p><h3>Build proof and prepare</h3><ul><li>Choose a project that combines {gapList.slice(0, 2).map((skill) => skill.skill).join(" and ") || analysis.covered_skills.slice(0, 2).join(" and ") || "your strongest relevant skills"}.</li><li>Write a concise README with setup steps, decisions and screenshots or results.</li><li>Practise explaining the project, trade-offs, debugging and the skills named in the listings.</li><li>Tailor each resume version to the actual posting; do not add skills you cannot demonstrate.</li></ul><p className="muted-copy">These are general recommendations generated from the role and candidate profile; they are not employer-provided requirements.</p></div></div>
      <div className="application-plan"><p className="eyebrow">APPLICATION STRATEGY</p><ol><li>Prioritize roles whose listed requirements overlap with current strengths.</li><li>Address the highest-demand gaps using the four-week plan and track completed project evidence.</li><li>Apply through the original posting link and tailor the application to that listing.</li><li>Keep a record of role, date, source and follow-up so the search remains organized.</li></ol></div>
      <div className="roles-panel"><h3>Potential adjacent titles to explore</h3><div className="role-tags">{adjacentRoles.map((role) => <span key={role}>{role}</span>)}</div><p className="muted-copy">These are title variations based on the selected role, not recommendations validated by separate demand data. Use Role Finder for market-ranked alternatives.</p></div>
    </ReportSection>
  );
}

function SectionTen({ analysis, evidence, generatedAt }: Pick<ProfessionalReportProps, "analysis" | "evidence" | "generatedAt">) {
  const sourceMode = evidence?.extraction_mode || analysis.extraction_mode;
  return (
    <ReportSection number="10" title="Methodology, Data Sources & Disclaimer" subtitle="How to interpret this report and where its data comes from.">
      <div className="method-grid"><article><span>01</span><h3>Job collection</h3><p>Scrapingdog’s Google Jobs and LinkedIn job-search integrations retrieve listings for the selected role and location. Results may be cached and represent a time-bounded sample.</p></article><article><span>02</span><h3>Posting and company evidence</h3><p>Job titles, company names, locations, dates, descriptions and application URLs are included only when supplied by the source response. The project does not currently discover company career pages.</p></article><article><span>03</span><h3>Skill extraction</h3><p>Skills are extracted from job descriptions using {sourceMode === "gemini" ? "Gemini" : sourceMode === "mixed" ? "Gemini with deterministic fallback" : "deterministic keyword matching"}; cached extraction results may be reused. Skills are normalized before aggregation.</p></article><article><span>04</span><h3>Demand calculation</h3><p>Required mentions receive weight 1.0 and preferred mentions 0.5. For each skill, weighted mentions are divided by the number of postings with extracted skills; posting counts are also shown separately.</p></article><article><span>05</span><h3>Candidate match</h3><p>The score compares normalized candidate skills with the top 15 ranked market skills: matched demand shares divided by the total demand share in that set, multiplied by 100.</p></article><article><span>06</span><h3>Roadmap and trends</h3><p>Learning resources come from Scrapingdog Google Search and are retained only when the result URL was returned by the search. Google Trends is not integrated; no search-interest series or direction is inferred.</p></article></div>
      <div className="method-facts"><div><span>Role / location</span><strong>{analysis.role} · {analysis.city}</strong></div><div><span>Postings analyzed</span><strong>{analysis.total_postings}</strong></div><div><span>Full evidence records</span><strong>{evidence?.postings.length ?? "Unavailable"}</strong></div><div><span>Report generated (IST)</span><strong>{dateTime(generatedAt)}</strong></div><div><span>Evidence collected (IST)</span><strong>{evidence ? dateTime(evidence.collected_at) : "Not available"}</strong></div><div><span>Snapshot type</span><strong>{analysis.is_cached ? "Cached or reused data" : "Live retrieval"}</strong></div></div>
      <div className="disclaimer"><h3>Scope and limitations</h3><p>This report describes only the job postings and skill information available to SkillGap Campus at the time shown. Postings may expire, source fields may be incomplete, and extracted skills can miss context. Demand percentages describe this sample and should not be interpreted as a whole-market census. A match score is a skill-overlap measure, not a guarantee of interview, hiring or employment. Confirm requirements and links on the original posting before applying.</p></div>
      <p className="source-attribution">Source attribution: Scrapingdog Google Jobs, LinkedIn Jobs and Google Search integrations, where applicable. No API keys, tokens or credentials are included in this report.</p>
    </ReportSection>
  );
}

export function ProfessionalReport({ analysis, roadmap, evidence, candidateName, generatedAt }: ProfessionalReportProps) {
  return (
    <main className="report-root">
      <div className="print-running-header"><span>SkillGap Campus · {analysis.role} · {analysis.city}</span><span>Job Market &amp; Student Skill Gap Intelligence Report</span></div>
      <div className="print-running-footer"><span>SkillGap Campus · Job Market &amp; Student Skill Gap Intelligence Report</span><span>Generated {dateTime(generatedAt)} · <i className="print-page-counter" /></span></div>
      <SectionOne analysis={analysis} generatedAt={generatedAt} candidateName={candidateName} />
      <SectionTwo analysis={analysis} evidence={evidence} />
      <SectionThree analysis={analysis} />
      <SectionFour analysis={analysis} />
      <SectionFive analysis={analysis} roadmap={roadmap} />
      <SectionSix analysis={analysis} evidence={evidence} />
      <SectionSeven analysis={analysis} evidence={evidence} generatedAt={generatedAt} />
      <SectionEight analysis={analysis} roadmap={roadmap} />
      <SectionNine analysis={analysis} />
      <SectionTen analysis={analysis} evidence={evidence} generatedAt={generatedAt} />
    </main>
  );
}
