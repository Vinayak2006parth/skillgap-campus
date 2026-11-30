from typing import List, Literal, Optional
from pydantic import BaseModel, Field


ExperienceLevel = Literal["intern", "fresher", "junior", "mid", "senior"]
PriorityBucket = Literal["new", "closing_soon", "other"]


class ApplyOption(BaseModel):
    """Direct or portal application option extracted from Google Jobs."""

    platform: str
    link: str


class CompensationSummary(BaseModel):
    """Real INR salary, internship stipend, and work-mode statistics across postings."""

    disclosed_count: int = 0
    total_postings: int = 0
    monthly_min_inr: Optional[int] = None
    monthly_max_inr: Optional[int] = None
    monthly_median_inr: Optional[int] = None
    annual_min_lpa: Optional[float] = None
    annual_max_lpa: Optional[float] = None
    annual_median_lpa: Optional[float] = None
    remote_count: int = 0
    internship_count: int = 0
    fulltime_count: int = 0
    sample_ranges: List[str] = Field(default_factory=list)


class NormalizedPosting(BaseModel):
    """Unified job posting schema normalized across LinkedIn and Google Jobs."""

    job_id: str
    title: str
    company: str
    location: str
    description: str
    apply_link: Optional[str] = None
    source: Literal["linkedin", "google_jobs"]
    posted_date: Optional[str] = None
    experience_hint: Optional[str] = None
    salary_text: Optional[str] = None
    salary_min_monthly_inr: Optional[int] = None
    salary_max_monthly_inr: Optional[int] = None
    salary_min_lpa: Optional[float] = None
    salary_max_lpa: Optional[float] = None
    is_remote: bool = False
    employment_type: Optional[str] = None
    via_platform: Optional[str] = None
    thumbnail: Optional[str] = None
    apply_options: List[ApplyOption] = Field(default_factory=list)
    posted_hours_ago: Optional[int] = None
    is_new_job: bool = False
    deadline_text: Optional[str] = None
    deadline_days_left: Optional[int] = None
    is_closing_soon: bool = False
    priority_bucket: PriorityBucket = "other"


class ExtractedPostingSkills(BaseModel):
    """Structured skill extraction result for one job posting."""

    job_id: str
    required_skills: List[str] = Field(default_factory=list, max_length=15)
    nice_to_have: List[str] = Field(default_factory=list)
    experience_level: ExperienceLevel = "fresher"


class PostingEvidence(BaseModel):
    """Posting snippet attached to a skill for the evidence drawer."""

    job_id: str
    title: str
    company: str
    location: str
    apply_link: Optional[str] = None
    source: str
    weight: float
    salary_text: Optional[str] = None
    is_remote: bool = False
    employment_type: Optional[str] = None
    apply_options: List[ApplyOption] = Field(default_factory=list)
    posted_date: Optional[str] = None
    posted_hours_ago: Optional[int] = None
    is_new_job: bool = False
    deadline_text: Optional[str] = None
    deadline_days_left: Optional[int] = None
    is_closing_soon: bool = False
    priority_bucket: PriorityBucket = "other"


class SkillDemandItem(BaseModel):
    """Aggregated demand stats for a normalized canonical skill."""

    skill: str
    demand_share: float
    weighted_count: float
    mention_count: int
    required_count: int
    nice_to_have_count: int
    total_postings: int
    salary_postings_count: int = 0
    median_annual_lpa: Optional[float] = None
    median_monthly_inr: Optional[int] = None
    evidence: List[PostingEvidence] = Field(default_factory=list)


class AnalyzeRequest(BaseModel):
    role: str = Field(..., min_length=2, max_length=80)
    city: str = Field(default="Jaipur", min_length=2, max_length=60)
    branch: str = Field(default="CSE", min_length=2, max_length=40)
    skills: List[str] = Field(default_factory=list)
    force_refresh: bool = False
    remote_only: bool = False


class CompanyLead(BaseModel):
    company: str
    openings: int
    sample_title: str
    location: str
    apply_link: Optional[str] = None


class UnlockedJobOpportunity(BaseModel):
    """Real job opening unlocked after learning top missing skills."""

    job_id: str
    title: str
    company: str
    location: str
    apply_link: Optional[str] = None
    source: str
    current_match_percent: float
    after_learning_match_percent: float
    skills_needed_to_unlock: List[str] = Field(default_factory=list)
    salary_text: Optional[str] = None
    is_remote: bool = False
    posted_date: Optional[str] = None
    is_new_job: bool = False
    deadline_text: Optional[str] = None
    is_closing_soon: bool = False
    priority_bucket: PriorityBucket = "other"
    apply_options: List[ApplyOption] = Field(default_factory=list)


class AnalyzeResponse(BaseModel):
    role: str
    city: str
    branch: str
    total_postings: int
    is_cached: bool
    extraction_mode: Literal["gemini", "deterministic_fallback", "mixed"]
    match_score: float
    student_skills: List[str]
    covered_skills: List[str]
    missing_skills: List[SkillDemandItem]
    top_skills: List[SkillDemandItem]
    hiring_companies: List[CompanyLead]
    compensation: Optional[CompensationSummary] = None
    google_jobs_count: int = 0
    linkedin_jobs_count: int = 0
    unlocked_target_skills: List[str] = Field(default_factory=list)
    post_skill_match_score: Optional[float] = None
    unlock_opportunities: List[UnlockedJobOpportunity] = Field(default_factory=list)


class ReportPosting(BaseModel):
    """One source posting paired with the skills extracted for report evidence."""

    posting: NormalizedPosting
    required_skills: List[str] = Field(default_factory=list)
    nice_to_have: List[str] = Field(default_factory=list)


class ReportEvidenceResponse(BaseModel):
    """Full report-specific evidence without expanding the dashboard analysis payload."""

    role: str
    city: str
    collected_at: str
    extraction_mode: Literal["gemini", "deterministic_fallback", "mixed"]
    postings: List[ReportPosting] = Field(default_factory=list)


class SearchResource(BaseModel):
    title: str
    url: str
    snippet: str = ""
    displayed_link: Optional[str] = None


class RoadmapWeek(BaseModel):
    week: int = Field(..., ge=1, le=4)
    focus_skill: str
    summary: str
    tasks: List[str] = Field(default_factory=list)
    resources: List[SearchResource] = Field(default_factory=list)


class RoadmapRequest(BaseModel):
    role: str = Field(default="Web Developer")
    city: str = Field(default="Jaipur")
    missing_skills: List[str] = Field(default_factory=list)
    force_refresh: bool = False


class RoadmapResponse(BaseModel):
    role: str
    city: str
    is_cached: bool
    generation_mode: Literal["gemini", "deterministic_fallback"]
    weeks: List[RoadmapWeek]


class SurveyRequest(BaseModel):
    branch: str = Field(..., min_length=2, max_length=40)
    target_role: str = Field(..., min_length=2, max_length=80)
    skills: List[str] = Field(default_factory=list)
    consent: bool = False
    college_code: Optional[str] = None


class SurveyResponse(BaseModel):
    status: str
    student_id: str
    branch: str
    target_role: str
    normalized_skills: List[str]
    is_sample: bool = False


class CampusSkillGap(BaseModel):
    skill: str
    demand_share: float
    lacking_share: float
    students_lacking: int
    total_students: int
    workshop_priority: float


class WorkshopRecommendation(BaseModel):
    title: str
    target_skill: str
    branch: str
    priority_score: float
    lacking_percent: float
    demand_percent: float
    suggested_duration: str
    recommended_format: str


class BranchSummary(BaseModel):
    branch: str
    student_count: int
    sample_count: int
    real_count: int
    avg_match_score: float


class CampusReportResponse(BaseModel):
    branch: str
    role: str
    city: str
    total_students: int
    sample_count: int
    real_count: int
    data_label: str
    is_cached: bool
    top_gaps: List[CampusSkillGap]
    workshops: List[WorkshopRecommendation]
    branch_breakdown: List[BranchSummary]
    hiring_companies: List[CompanyLead]
    college_code: Optional[str] = None
    affiliated_applications: int = 0


class ResumeParseRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    content_base64: str = Field(..., min_length=1)


class ResumeParseResponse(BaseModel):
    filename: str
    detected_skills: List[str]
    extracted_chars: int


class RecommendedJobMatch(BaseModel):
    job_id: str
    title: str
    company: str
    location: str
    apply_link: Optional[str] = None
    source: str
    matched_skills: List[str]
    missing_skills: List[str]
    job_match_percent: float
    salary_text: Optional[str] = None
    is_remote: bool = False
    employment_type: Optional[str] = None
    thumbnail: Optional[str] = None
    apply_options: List[ApplyOption] = Field(default_factory=list)
    posted_date: Optional[str] = None
    posted_hours_ago: Optional[int] = None
    is_new_job: bool = False
    deadline_text: Optional[str] = None
    deadline_days_left: Optional[int] = None
    is_closing_soon: bool = False
    priority_bucket: PriorityBucket = "other"


class RoleRecommendationItem(BaseModel):
    role: str
    match_score: float
    market_backed: bool
    total_postings: int
    covered_skills: List[str]
    quick_win_skills: List[str]
    matching_jobs: List[RecommendedJobMatch] = Field(default_factory=list)
    post_skill_match_score: Optional[float] = None
    unlock_opportunities: List[UnlockedJobOpportunity] = Field(default_factory=list)


class RecommendRolesRequest(BaseModel):
    city: str = Field(default="Jaipur")
    branch: str = Field(default="CSE")
    skills: List[str] = Field(default_factory=list)
    fetch_live_top: bool = True


class RecommendRolesResponse(BaseModel):
    city: str
    branch: str
    student_skills: List[str]
    best_role: Optional[RoleRecommendationItem] = None
    recommendations: List[RoleRecommendationItem]


class InternshipPostingMatch(BaseModel):
    job_id: str
    title: str
    company: str
    location: str
    apply_link: Optional[str] = None
    source: str
    matched_skills: List[str]
    missing_skills: List[str]
    match_percent: float
    has_fee_warning: bool = False
    is_verified_title: bool = True
    salary_text: Optional[str] = None
    salary_min_monthly_inr: Optional[int] = None
    salary_max_monthly_inr: Optional[int] = None
    salary_min_lpa: Optional[float] = None
    salary_max_lpa: Optional[float] = None
    is_remote: bool = False
    employment_type: Optional[str] = None
    thumbnail: Optional[str] = None
    apply_options: List[ApplyOption] = Field(default_factory=list)
    posted_date: Optional[str] = None
    posted_hours_ago: Optional[int] = None
    is_new_job: bool = False
    deadline_text: Optional[str] = None
    deadline_days_left: Optional[int] = None
    is_closing_soon: bool = False
    priority_bucket: PriorityBucket = "other"


class InternshipTrackSummary(BaseModel):
    track: str
    match_score: float
    market_backed: bool
    total_internships: int


class InternshipsRequest(BaseModel):
    year: Literal["2nd", "3rd"] = "3rd"
    track: str = Field(default="Software Engineer Intern")
    city: str = Field(default="Jaipur")
    branch: str = Field(default="CSE")
    skills: List[str] = Field(default_factory=list)
    fetch_live: bool = True
    remote_only: bool = False


class InternshipsResponse(BaseModel):
    year: Literal["2nd", "3rd"]
    year_label: str
    track: str
    city: str
    branch: str
    guidance_summary: str
    student_skills: List[str]
    match_score: float
    market_backed: bool
    total_internships: int
    covered_skills: List[str]
    missing_skills: List[SkillDemandItem]
    starter_checklist: List[str]
    track_summaries: List[InternshipTrackSummary]
    postings: List[InternshipPostingMatch]
    remote_only: bool = False
    remote_count: int = 0
    stipend_count: int = 0
    compensation: Optional[CompensationSummary] = None


# --- Phase 2: Progressive Auth, YouTube Videos, Guided Apply & Smart Alerts ---


class AuthConfigResponse(BaseModel):
    supabase_configured: bool
    supabase_url: Optional[str] = None
    supabase_anon_key: Optional[str] = None


class AuthSessionRequest(BaseModel):
    access_token: Optional[str] = None
    user_id: Optional[str] = None
    email: str = Field(..., min_length=3, max_length=160)
    full_name: str = ""
    role: Literal["student", "tpo"] = "student"
    college_code: Optional[str] = None
    college_name: Optional[str] = None
    target_role: str = "Web Developer"
    city: str = "Jaipur"
    branch: str = "CSE"
    skills: List[str] = Field(default_factory=list)
    desktop_alerts: Optional[bool] = None


class UserProfileResponse(BaseModel):
    user_id: str
    email: str
    full_name: str
    role: Literal["student", "tpo"]
    college_code: Optional[str] = None
    college_name: Optional[str] = None
    target_role: str
    city: str
    branch: str
    skills: List[str] = Field(default_factory=list)
    desktop_alerts: bool = False
    days_inactive: int = 0
    is_inactive: bool = False
    auth_mode: Literal["supabase", "local"] = "local"
    created_at: str


class TpoRegisterRequest(BaseModel):
    college_code: str = Field(..., min_length=3, max_length=32)
    college_name: str = Field(default="", max_length=120)
    tpo_email: str = Field(..., min_length=3, max_length=160)


class TpoRegisterResponse(BaseModel):
    college_code: str
    college_name: str
    tpo_email: str
    affiliated_students: int = 0


class VideoLesson(BaseModel):
    title: str
    url: str
    channel: str
    duration: Optional[str] = None
    views: Optional[str] = None
    thumbnail: Optional[str] = None


class SkillVideosGroup(BaseModel):
    skill: str
    is_cached: bool = False
    videos: List[VideoLesson] = Field(default_factory=list)


class VideosRequest(BaseModel):
    skills: List[str] = Field(default_factory=list)
    force_refresh: bool = False


class VideosResponse(BaseModel):
    groups: List[SkillVideosGroup] = Field(default_factory=list)


class ApplyRequest(BaseModel):
    user_id: str = Field(..., min_length=2)
    student_name: str = ""
    branch: str = "CSE"
    college_code: Optional[str] = None
    job_id: str
    title: str
    company: str
    location: str = ""
    apply_link: Optional[str] = None
    salary_text: Optional[str] = None
    match_percent: float = 0.0
    matched_skills: List[str] = Field(default_factory=list)
    missing_skills: List[str] = Field(default_factory=list)


class ApplicationRecord(BaseModel):
    id: str
    user_id: str
    job_id: str
    title: str
    company: str
    location: str
    apply_link: Optional[str] = None
    salary_text: Optional[str] = None
    match_percent: float
    pitch_text: str
    status: str
    college_code: Optional[str] = None
    created_at: str


class SmartAlertItem(BaseModel):
    id: str
    branch: Literal["eligible", "skill_reminder", "inactivity"]
    title: str
    message: str
    cta_label: str
    job_id: Optional[str] = None
    job_title: Optional[str] = None
    company: Optional[str] = None
    location: Optional[str] = None
    apply_link: Optional[str] = None
    salary_text: Optional[str] = None
    match_percent: Optional[float] = None
    matched_skills: List[str] = Field(default_factory=list)
    missing_skills: List[str] = Field(default_factory=list)
    recommended_skills: List[str] = Field(default_factory=list)


class SmartAlertsRequest(BaseModel):
    user_id: Optional[str] = None
    role: str = "Web Developer"
    city: str = "Jaipur"
    skills: List[str] = Field(default_factory=list)
    match_score: float = 0.0
    days_inactive: int = 0
    simulate_inactive: bool = False


class SmartAlertsResponse(BaseModel):
    eligible_count: int = 0
    alerts: List[SmartAlertItem] = Field(default_factory=list)


VerificationStatus = Literal[
    "Verified Match",
    "Partial Match",
    "Mismatch",
    "Not Found",
    "Unable to Verify",
]


class LinkedInVerifyRequest(BaseModel):
    linkedin_url: str = Field(..., min_length=1, max_length=500)
    resume_skills: List[str] = Field(default_factory=list)
    resume_text: str = ""
    resume_filename: Optional[str] = None
    resume_file_base64: Optional[str] = None
    linkedin_pdf_filename: Optional[str] = None
    linkedin_pdf_base64: Optional[str] = None
    linkedin_fallback_text: str = ""
    force_refresh: bool = False


class VerificationCheckItem(BaseModel):
    category: Literal[
        "Skills",
        "Employment History",
        "Education",
        "Certifications",
        "Projects & Experience",
    ]
    status: VerificationStatus
    matched_items: List[str] = Field(default_factory=list)
    review_items: List[str] = Field(default_factory=list)
    evidence: str


class LinkedInProfileSummary(BaseModel):
    name: Optional[str] = None
    headline: Optional[str] = None
    profile_url: str
    skills: List[str] = Field(default_factory=list)
    experience: List[str] = Field(default_factory=list)
    education: List[str] = Field(default_factory=list)
    certifications: List[str] = Field(default_factory=list)
    projects: List[str] = Field(default_factory=list)


class LinkedInVerifyResponse(BaseModel):
    overall_status: VerificationStatus
    source: Literal["scrapingdog_live", "scrapingdog_cached", "linkedin_pdf_fallback", "linkedin_text_fallback", "unavailable"]
    summary_message: str
    disclaimer: str
    profile: Optional[LinkedInProfileSummary] = None
    checks: List[VerificationCheckItem] = Field(default_factory=list)
    can_proceed: bool = False
    requires_review: bool = False
