import base64
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import AsyncIterator, List, Optional, Tuple
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from app.cache import get_latest_postings_cache, get_postings_cache, init_db, make_query_key
from app.config import settings
from app.models import (
    AnalyzeRequest,
    AnalyzeResponse,
    ApplicationRecord,
    ApplyRequest,
    AuthConfigResponse,
    AuthSessionRequest,
    CampusReportResponse,
    InternshipsRequest,
    InternshipsResponse,
    LinkedInVerifyRequest,
    LinkedInVerifyResponse,
    NormalizedPosting,
    RecommendRolesRequest,
    RecommendRolesResponse,
    ResumeParseRequest,
    ResumeParseResponse,
    RoadmapRequest,
    RoadmapResponse,
    ReportEvidenceResponse,
    ReportPosting,
    SkillDemandItem,
    SmartAlertsRequest,
    SmartAlertsResponse,
    SurveyRequest,
    SurveyResponse,
    TpoRegisterRequest,
    TpoRegisterResponse,
    UserProfileResponse,
    VideosRequest,
    VideosResponse,
)
from app.services.auth_alerts import (
    evaluate_smart_alerts,
    list_user_applications,
    record_guided_application,
    register_tpo_college,
    upsert_user_profile,
    verify_supabase_token,
)
from app.services.campus import (
    build_campus_report,
    ensure_sample_students_seeded,
    save_consented_survey,
)
from app.services.internships import build_internships_hub
from app.services.jobs import fetch_postings_for_role
from app.services.llm import extract_skills_for_postings
from app.services.roadmap import build_roadmap
from app.services.recommend import find_matching_jobs_for_postings, recommend_roles_for_student
from app.services.scoring import (
    compute_compensation_summary,
    compute_match_and_gaps,
    compute_post_skill_unlocks,
    compute_skill_demand,
    extract_hiring_companies,
)
from app.services.skills import extract_skills_from_resume_bytes, normalize_skill_list
from app.services.linkedin_verify import verify_resume_against_linkedin
from app.services.videos import fetch_videos_for_skills


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    init_db()
    ensure_sample_students_seeded()
    yield


app = FastAPI(
    title="SkillGap Campus API",
    description="Live job-market skill demand, student match scoring, 30-day roadmaps, and campus gap analytics.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "*",
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

PRESET_ROLES = [
    "Web Developer",
    "Data Analyst",
    "Software Engineer Intern",
    "Full Stack Developer",
    "Frontend Developer",
    "Backend Developer",
    "Python Developer",
    "Data Scientist",
    "Machine Learning Engineer",
    "DevOps Engineer",
    "Cloud Engineer",
    "Android Developer",
    "QA / Automation Engineer",
    "UI/UX Designer",
    "Cybersecurity Analyst",
]
PRESET_CITIES = ["Jaipur", "Bengaluru", "Delhi", "Pune", "Hyderabad", "India"]
PRESET_BRANCHES = ["CSE", "IT", "AI & DS", "ECE", "MCA"]


async def _get_role_market_snapshot(
    role: str,
    city: str,
    force_refresh: bool = False,
    remote_only: bool = False,
) -> Tuple[List[NormalizedPosting], List[SkillDemandItem], bool, str]:
    postings, postings_cached = await fetch_postings_for_role(
        role=role,
        city=city,
        target_count=50,
        force_refresh=force_refresh,
        remote_only=remote_only,
    )
    if not postings:
        raise HTTPException(status_code=404, detail=f"No postings found for '{role}' in '{city}'.")

    extractions, llm_cached, extraction_mode = await extract_skills_for_postings(postings)
    demand = compute_skill_demand(postings, extractions)
    return postings, demand, (postings_cached or llm_cached), extraction_mode


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "scrapingdog_configured": bool(settings.scrapingdog_api_key.strip()),
        "gemini_configured": bool(settings.gemini_api_key.strip()),
        "gemini_model": settings.gemini_model,
    }


@app.get("/roles")
def list_roles() -> dict:
    role_status = []
    for role in PRESET_ROLES:
        cached = get_postings_cache(make_query_key(role, "Jaipur"))
        count = len(cached.get("postings", [])) if isinstance(cached, dict) else 0
        role_status.append({"role": role, "jaipur_cached_postings": count})
    return {
        "roles": PRESET_ROLES,
        "cities": PRESET_CITIES,
        "branches": PRESET_BRANCHES,
        "cache_status": role_status,
    }


@app.post("/analyze", response_model=AnalyzeResponse)
async def analyze_student(req: AnalyzeRequest) -> AnalyzeResponse:
    postings, top_skills, is_cached, extraction_mode = await _get_role_market_snapshot(
        role=req.role,
        city=req.city,
        force_refresh=req.force_refresh,
        remote_only=req.remote_only,
    )
    norm_student = normalize_skill_list(req.skills)
    score, covered, missing = compute_match_and_gaps(top_skills, norm_student)
    extractions, _, _ = await extract_skills_for_postings(postings)
    unlock_targets, post_score, unlock_opps = compute_post_skill_unlocks(
        postings, extractions, top_skills, norm_student, limit=8
    )
    gj_count = sum(1 for p in postings if p.source == "google_jobs")
    li_count = sum(1 for p in postings if p.source == "linkedin")

    return AnalyzeResponse(
        role=req.role,
        city=req.city,
        branch=req.branch,
        total_postings=len(postings),
        is_cached=is_cached,
        extraction_mode=extraction_mode,  # type: ignore[arg-type]
        match_score=score,
        student_skills=norm_student,
        covered_skills=covered,
        missing_skills=missing,
        top_skills=top_skills[:15],
        hiring_companies=extract_hiring_companies(postings),
        compensation=compute_compensation_summary(postings),
        google_jobs_count=gj_count,
        linkedin_jobs_count=li_count,
        unlocked_target_skills=unlock_targets,
        post_skill_match_score=post_score,
        unlock_opportunities=unlock_opps,
    )


@app.post("/report-data", response_model=ReportEvidenceResponse)
async def report_data(req: AnalyzeRequest) -> ReportEvidenceResponse:
    """Return complete cached job and extracted-skill evidence for PDF reports."""
    postings, _ = await fetch_postings_for_role(
        role=req.role,
        city=req.city,
        target_count=50,
        force_refresh=req.force_refresh,
        remote_only=req.remote_only,
    )
    if not postings:
        raise HTTPException(status_code=404, detail=f"No postings found for '{req.role}' in '{req.city}'.")

    extractions, _, extraction_mode = await extract_skills_for_postings(postings)
    extraction_by_id = {item.job_id: item for item in extractions}
    return ReportEvidenceResponse(
        role=req.role,
        city=req.city,
        collected_at=datetime.now(timezone.utc).isoformat(),
        extraction_mode=extraction_mode,
        postings=[
            ReportPosting(
                posting=posting,
                required_skills=extraction_by_id[posting.job_id].required_skills
                if posting.job_id in extraction_by_id
                else [],
                nice_to_have=extraction_by_id[posting.job_id].nice_to_have
                if posting.job_id in extraction_by_id
                else [],
            )
            for posting in postings
        ],
    )


@app.post("/roadmap", response_model=RoadmapResponse)
async def create_roadmap(req: RoadmapRequest) -> RoadmapResponse:
    return await build_roadmap(
        role=req.role,
        city=req.city,
        missing_skills=req.missing_skills,
        force_refresh=req.force_refresh,
    )


@app.get("/campus-report", response_model=CampusReportResponse)
async def campus_report(
    branch: str = Query(default="ALL"),
    role: str = Query(default="Web Developer"),
    city: str = Query(default="Jaipur"),
    include_sample: bool = Query(default=True),
    college_code: Optional[str] = Query(default=None),
) -> CampusReportResponse:
    postings, top_skills, is_cached, _ = await _get_role_market_snapshot(role=role, city=city)
    return build_campus_report(
        branch=branch,
        role=role,
        city=city,
        top_skills=top_skills,
        postings=postings,
        is_cached=is_cached,
        include_sample=include_sample,
        college_code=college_code,
    )


@app.post("/survey", response_model=SurveyResponse)
async def submit_survey(req: SurveyRequest) -> SurveyResponse:
    if not req.consent:
        raise HTTPException(
            status_code=400,
            detail="Consent is required before saving an anonymous skill profile.",
        )
    top_skills: Optional[List[SkillDemandItem]] = None
    try:
        _, top_skills, _, _ = await _get_role_market_snapshot(role=req.target_role, city="Jaipur")
    except Exception:
        top_skills = None

    return save_consented_survey(
        branch=req.branch,
        target_role=req.target_role,
        skills=req.skills,
        top_skills=top_skills,
        college_code=req.college_code,
    )


@app.post("/extract-resume-skills", response_model=ResumeParseResponse)
async def extract_resume_skills(req: ResumeParseRequest) -> ResumeParseResponse:
    try:
        raw_bytes = base64.b64decode(req.content_base64, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid base64 resume payload.") from exc

    if len(raw_bytes) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Resume file must be 5 MB or smaller.")

    try:
        detected, char_count = extract_skills_from_resume_bytes(req.filename, raw_bytes)
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail="Could not read text from this file. Try a text-based PDF, DOCX, or TXT resume.",
        ) from exc

    return ResumeParseResponse(
        filename=req.filename,
        detected_skills=detected,
        extracted_chars=char_count,
    )


@app.post("/verify-linkedin", response_model=LinkedInVerifyResponse)
async def verify_linkedin(req: LinkedInVerifyRequest) -> LinkedInVerifyResponse:
    try:
        return await verify_resume_against_linkedin(req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/recommend-roles", response_model=RecommendRolesResponse)
async def recommend_roles(req: RecommendRolesRequest) -> RecommendRolesResponse:
    return await recommend_roles_for_student(
        roles=PRESET_ROLES,
        city=req.city,
        branch=req.branch,
        skills=req.skills,
        fetch_live_top=req.fetch_live_top,
    )


@app.post("/internships", response_model=InternshipsResponse)
async def get_internships_hub(req: InternshipsRequest) -> InternshipsResponse:
    return await build_internships_hub(
        year=req.year,
        track=req.track,
        city=req.city,
        branch=req.branch,
        skills=req.skills,
        fetch_live=req.fetch_live,
        remote_only=req.remote_only,
    )


# --- Phase 2 Endpoints: Auth, TPO Registration, Scrapingdog Videos, Guided Apply & Alerts ---


@app.get("/auth/config", response_model=AuthConfigResponse)
def auth_config() -> AuthConfigResponse:
    url = (settings.supabase_url or "").strip() or None
    anon = (settings.supabase_anon_key or settings.supabase_key or "").strip() or None
    return AuthConfigResponse(
        supabase_configured=bool(url and anon),
        supabase_url=url,
        supabase_anon_key=anon,
    )


@app.post("/auth/session", response_model=UserProfileResponse)
async def upsert_auth_session(req: AuthSessionRequest) -> UserProfileResponse:
    supabase_enabled = bool(
        (settings.supabase_url or "").strip()
        and (settings.supabase_anon_key or settings.supabase_key or "").strip()
    )
    resolved_uid = req.user_id
    resolved_email = req.email
    resolved_name = req.full_name
    auth_mode = "local"

    if supabase_enabled or req.access_token:
        if not req.access_token or not req.access_token.strip():
            raise HTTPException(
                status_code=401,
                detail="Authentication token is required when Supabase Auth is enabled.",
            )
        sb_user = await verify_supabase_token(req.access_token)
        if not sb_user:
            raise HTTPException(
                status_code=401,
                detail="Invalid or expired Supabase session token.",
            )
        resolved_uid = str(sb_user.get("id") or "")
        resolved_email = str(sb_user.get("email") or "")
        meta = sb_user.get("user_metadata") if isinstance(sb_user.get("user_metadata"), dict) else {}
        if isinstance(meta, dict) and isinstance(meta.get("full_name"), str) and meta.get("full_name").strip():
            resolved_name = meta["full_name"].strip()
        auth_mode = "supabase"

    return upsert_user_profile(
        user_id=resolved_uid,
        email=resolved_email,
        full_name=resolved_name,
        role=req.role,
        college_code=req.college_code,
        college_name=req.college_name,
        target_role=req.target_role,
        city=req.city,
        branch=req.branch,
        skills=req.skills,
        desktop_alerts=req.desktop_alerts,
        auth_mode=auth_mode,
    )


@app.post("/tpo/register", response_model=TpoRegisterResponse)
def tpo_register(req: TpoRegisterRequest) -> TpoRegisterResponse:
    return register_tpo_college(
        college_code=req.college_code,
        college_name=req.college_name,
        tpo_email=req.tpo_email,
    )


@app.post("/videos", response_model=VideosResponse)
async def get_skill_videos(req: VideosRequest) -> VideosResponse:
    groups = await fetch_videos_for_skills(req.skills, force_refresh=req.force_refresh)
    return VideosResponse(groups=groups)


@app.post("/apply", response_model=ApplicationRecord)
def apply_to_job(req: ApplyRequest) -> ApplicationRecord:
    return record_guided_application(req)


@app.get("/applications", response_model=List[ApplicationRecord])
def get_applications(user_id: str = Query(..., min_length=2)) -> List[ApplicationRecord]:
    return list_user_applications(user_id)


@app.post("/alerts/evaluate", response_model=SmartAlertsResponse)
async def evaluate_alerts_endpoint(req: SmartAlertsRequest) -> SmartAlertsResponse:
    cached = get_postings_cache(make_query_key(req.role, req.city)) or get_latest_postings_cache(req.role, req.city)
    eligible_jobs: List[dict] = []
    trending_missing: List[str] = []

    if isinstance(cached, dict) and isinstance(cached.get("postings"), list) and cached["postings"]:
        postings = [NormalizedPosting(**p) for p in cached["postings"]]
        extractions, _, _ = await extract_skills_for_postings(postings)
        demand = compute_skill_demand(postings, extractions)
        norm_student = normalize_skill_list(req.skills)
        _, _, missing = compute_match_and_gaps(demand, norm_student)
        trending_missing = [m.skill for m in missing[:4]]
        matches = find_matching_jobs_for_postings(postings, extractions, norm_student, limit=10)
        eligible_jobs = [
            {
                "job_id": j.job_id,
                "title": j.title,
                "company": j.company,
                "location": j.location,
                "apply_link": j.apply_link,
                "salary_text": j.salary_text,
                "match_percent": j.job_match_percent,
                "matched_skills": j.matched_skills,
                "missing_skills": j.missing_skills,
            }
            for j in matches
            if j.job_match_percent >= 70.0
        ]

    return evaluate_smart_alerts(req, eligible_jobs=eligible_jobs, trending_missing=trending_missing)
