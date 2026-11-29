export interface PostingEvidence {
  job_id: string;
  title: string;
  company: string;
  location: string;
  apply_link?: string | null;
  source: string;
  weight: number;
}

export interface SkillDemandItem {
  skill: string;
  demand_share: number;
  weighted_count: number;
  mention_count: number;
  required_count: number;
  nice_to_have_count: number;
  total_postings: number;
  evidence: PostingEvidence[];
}

export interface CompanyLead {
  company: string;
  openings: number;
  sample_title: string;
  location: string;
  apply_link?: string | null;
}

export interface AnalyzeResponse {
  role: string;
  city: string;
  branch: string;
  total_postings: number;
  is_cached: boolean;
  extraction_mode: "gemini" | "deterministic_fallback" | "mixed";
  match_score: number;
  student_skills: string[];
  covered_skills: string[];
  missing_skills: SkillDemandItem[];
  top_skills: SkillDemandItem[];
  hiring_companies: CompanyLead[];
}

export interface SearchResource {
  title: string;
  url: string;
  snippet: string;
  displayed_link?: string | null;
}

export interface RoadmapWeek {
  week: number;
  focus_skill: string;
  summary: string;
  tasks: string[];
  resources: SearchResource[];
}

export interface RoadmapResponse {
  role: string;
  city: string;
  is_cached: boolean;
  generation_mode: "gemini" | "deterministic_fallback";
  weeks: RoadmapWeek[];
}

export interface CampusSkillGap {
  skill: string;
  demand_share: number;
  lacking_share: number;
  students_lacking: number;
  total_students: number;
  workshop_priority: number;
}

export interface WorkshopRecommendation {
  title: string;
  target_skill: string;
  branch: string;
  priority_score: number;
  lacking_percent: number;
  demand_percent: number;
  suggested_duration: string;
  recommended_format: string;
}

export interface BranchSummary {
  branch: string;
  student_count: number;
  sample_count: number;
  real_count: number;
  avg_match_score: number;
}

export interface CampusReportResponse {
  branch: string;
  role: string;
  city: string;
  total_students: number;
  sample_count: number;
  real_count: number;
  data_label: string;
  is_cached: boolean;
  top_gaps: CampusSkillGap[];
  workshops: WorkshopRecommendation[];
  branch_breakdown: BranchSummary[];
  hiring_companies: CompanyLead[];
}

export interface SurveyResponse {
  status: string;
  student_id: string;
  branch: string;
  target_role: string;
  normalized_skills: string[];
  is_sample: boolean;
}

export interface RolesMetadata {
  roles: string[];
  cities: string[];
  branches: string[];
  cache_status: { role: string; jaipur_cached_postings: number }[];
}

export interface ResumeParseResponse {
  filename: string;
  detected_skills: string[];
  extracted_chars: number;
}

export interface RecommendedJobMatch {
  job_id: string;
  title: string;
  company: string;
  location: string;
  apply_link?: string | null;
  source: string;
  matched_skills: string[];
  missing_skills: string[];
  job_match_percent: number;
}

export interface RoleRecommendationItem {
  role: string;
  match_score: number;
  market_backed: boolean;
  total_postings: number;
  covered_skills: string[];
  quick_win_skills: string[];
  matching_jobs: RecommendedJobMatch[];
}

export interface RecommendRolesResponse {
  city: string;
  branch: string;
  student_skills: string[];
  best_role?: RoleRecommendationItem | null;
  recommendations: RoleRecommendationItem[];
}

export interface InternshipPostingMatch {
  job_id: string;
  title: string;
  company: string;
  location: string;
  apply_link?: string | null;
  source: string;
  matched_skills: string[];
  missing_skills: string[];
  match_percent: number;
  has_fee_warning: boolean;
  is_verified_title: boolean;
}

export interface InternshipTrackSummary {
  track: string;
  match_score: number;
  market_backed: boolean;
  total_internships: number;
}

export interface InternshipsResponse {
  year: "2nd" | "3rd";
  year_label: string;
  track: string;
  city: string;
  branch: string;
  guidance_summary: string;
  student_skills: string[];
  match_score: number;
  market_backed: boolean;
  total_internships: number;
  covered_skills: string[];
  missing_skills: SkillDemandItem[];
  starter_checklist: string[];
  track_summaries: InternshipTrackSummary[];
  postings: InternshipPostingMatch[];
}
