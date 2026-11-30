export type PriorityBucket = "new" | "closing_soon" | "other";

export interface ApplyOption {
  platform: string;
  link: string;
}

export interface UnlockedJobOpportunity {
  job_id: string;
  title: string;
  company: string;
  location: string;
  apply_link?: string | null;
  source: string;
  current_match_percent: number;
  after_learning_match_percent: number;
  skills_needed_to_unlock: string[];
  salary_text?: string | null;
  is_remote?: boolean;
  posted_date?: string | null;
  is_new_job?: boolean;
  deadline_text?: string | null;
  is_closing_soon?: boolean;
  priority_bucket?: PriorityBucket;
  apply_options?: ApplyOption[];
}

export interface CompensationSummary {
  disclosed_count: number;
  total_postings: number;
  monthly_min_inr?: number | null;
  monthly_max_inr?: number | null;
  monthly_median_inr?: number | null;
  annual_min_lpa?: number | null;
  annual_max_lpa?: number | null;
  annual_median_lpa?: number | null;
  remote_count: number;
  internship_count: number;
  fulltime_count: number;
  sample_ranges: string[];
}

export interface PostingEvidence {
  job_id: string;
  title: string;
  company: string;
  location: string;
  apply_link?: string | null;
  source: string;
  weight: number;
  salary_text?: string | null;
  is_remote?: boolean;
  employment_type?: string | null;
  apply_options?: ApplyOption[];
  posted_date?: string | null;
  posted_hours_ago?: number | null;
  is_new_job?: boolean;
  deadline_text?: string | null;
  deadline_days_left?: number | null;
  is_closing_soon?: boolean;
  priority_bucket?: PriorityBucket;
}

export interface SkillDemandItem {
  skill: string;
  demand_share: number;
  weighted_count: number;
  mention_count: number;
  required_count: number;
  nice_to_have_count: number;
  total_postings: number;
  salary_postings_count?: number;
  median_annual_lpa?: number | null;
  median_monthly_inr?: number | null;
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
  compensation?: CompensationSummary | null;
  google_jobs_count?: number;
  linkedin_jobs_count?: number;
  unlocked_target_skills?: string[];
  post_skill_match_score?: number | null;
  unlock_opportunities?: UnlockedJobOpportunity[];
}

export interface ReportPosting {
  posting: {
    job_id: string;
    title: string;
    company: string;
    location: string;
    description: string;
    apply_link?: string | null;
    source: "linkedin" | "google_jobs";
    posted_date?: string | null;
    salary_text?: string | null;
    employment_type?: string | null;
    via_platform?: string | null;
    thumbnail?: string | null;
    apply_options: ApplyOption[];
  };
  required_skills: string[];
  nice_to_have: string[];
}

export interface ReportEvidenceResponse {
  role: string;
  city: string;
  collected_at: string;
  extraction_mode: "gemini" | "deterministic_fallback" | "mixed";
  postings: ReportPosting[];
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
  college_code?: string | null;
  affiliated_applications?: number;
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
  salary_text?: string | null;
  is_remote?: boolean;
  employment_type?: string | null;
  thumbnail?: string | null;
  apply_options?: ApplyOption[];
  posted_date?: string | null;
  posted_hours_ago?: number | null;
  is_new_job?: boolean;
  deadline_text?: string | null;
  deadline_days_left?: number | null;
  is_closing_soon?: boolean;
  priority_bucket?: PriorityBucket;
}

export interface RoleRecommendationItem {
  role: string;
  match_score: number;
  market_backed: boolean;
  total_postings: number;
  covered_skills: string[];
  quick_win_skills: string[];
  matching_jobs: RecommendedJobMatch[];
  post_skill_match_score?: number | null;
  unlock_opportunities?: UnlockedJobOpportunity[];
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
  salary_text?: string | null;
  salary_min_monthly_inr?: number | null;
  salary_max_monthly_inr?: number | null;
  salary_min_lpa?: number | null;
  salary_max_lpa?: number | null;
  is_remote?: boolean;
  employment_type?: string | null;
  thumbnail?: string | null;
  apply_options?: ApplyOption[];
  posted_date?: string | null;
  posted_hours_ago?: number | null;
  is_new_job?: boolean;
  deadline_text?: string | null;
  deadline_days_left?: number | null;
  is_closing_soon?: boolean;
  priority_bucket?: PriorityBucket;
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
  remote_only?: boolean;
  remote_count?: number;
  stipend_count?: number;
  compensation?: CompensationSummary | null;
}

export interface AuthConfigResponse {
  supabase_configured: boolean;
  supabase_url?: string | null;
  supabase_anon_key?: string | null;
}

export interface UserProfileResponse {
  user_id: string;
  email: string;
  full_name: string;
  role: "student" | "tpo";
  college_code?: string | null;
  college_name?: string | null;
  target_role: string;
  city: string;
  branch: string;
  skills: string[];
  desktop_alerts: boolean;
  days_inactive: number;
  is_inactive: boolean;
  auth_mode: "supabase" | "local";
  created_at: string;
}

export interface TpoRegisterResponse {
  college_code: string;
  college_name: string;
  tpo_email: string;
  affiliated_students: number;
}

export interface VideoLesson {
  title: string;
  url: string;
  channel: string;
  duration?: string | null;
  views?: string | null;
  thumbnail?: string | null;
}

export interface SkillVideosGroup {
  skill: string;
  is_cached: boolean;
  videos: VideoLesson[];
}

export interface VideosResponse {
  groups: SkillVideosGroup[];
}

export interface ApplicationRecord {
  id: string;
  user_id: string;
  job_id: string;
  title: string;
  company: string;
  location: string;
  apply_link?: string | null;
  salary_text?: string | null;
  match_percent: number;
  pitch_text: string;
  status: string;
  college_code?: string | null;
  created_at: string;
}

export interface SmartAlertItem {
  id: string;
  branch: "eligible" | "skill_reminder" | "inactivity";
  title: string;
  message: string;
  cta_label: string;
  job_id?: string | null;
  job_title?: string | null;
  company?: string | null;
  location?: string | null;
  apply_link?: string | null;
  salary_text?: string | null;
  match_percent?: number | null;
  matched_skills: string[];
  missing_skills: string[];
  recommended_skills: string[];
}

export interface SmartAlertsResponse {
  eligible_count: number;
  alerts: SmartAlertItem[];
}

export interface GuidedApplyTarget {
  job_id: string;
  title: string;
  company: string;
  location: string;
  apply_link?: string | null;
  salary_text?: string | null;
  match_percent: number;
  matched_skills?: string[];
  missing_skills?: string[];
}

export type VerificationStatus =
  | "Verified Match"
  | "Partial Match"
  | "Mismatch"
  | "Not Found"
  | "Unable to Verify";

export interface VerificationCheckItem {
  category:
    | "Skills"
    | "Employment History"
    | "Education"
    | "Certifications"
    | "Projects & Experience";
  status: VerificationStatus;
  matched_items: string[];
  review_items: string[];
  evidence: string;
}

export interface LinkedInProfileSummary {
  name?: string | null;
  headline?: string | null;
  profile_url: string;
  skills: string[];
  experience: string[];
  education: string[];
  certifications: string[];
  projects: string[];
}

export interface LinkedInVerifyResponse {
  overall_status: VerificationStatus;
  source:
    | "scrapingdog_live"
    | "scrapingdog_cached"
    | "linkedin_pdf_fallback"
    | "linkedin_text_fallback"
    | "unavailable";
  summary_message: string;
  disclaimer: string;
  profile?: LinkedInProfileSummary | null;
  checks: VerificationCheckItem[];
  can_proceed: boolean;
  requires_review: boolean;
}
