import asyncio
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
    ApproveAutoApplyRequest,
    ApproveAutoApplyResponse,
    AuthConfigResponse,
    AuthSessionRequest,
    AutomationStatusResponse,
    AutomationVaultRequest,
    CampusReportResponse,
    CareerScanRequest,
    CareerScanResponse,
    ChatRequest,
    ChatResponse,
    InternshipsRequest,
    InternshipsResponse,
    LinkCollegeRequest,
    LinkedInVerifyRequest,
    LinkedInVerifyResponse,
    NormalizedPosting,
    RecommendRolesRequest,
    RecommendRolesResponse,
    ResumeParseRequest,
    ResumeParseResponse,
    RoadmapRequest,
    RoadmapResponse,
    SheetPreviewRequest,
    SheetPreviewResponse,
    SheetSyncRequest,
    SheetSyncResponse,
    ReportEvidenceResponse,
    ReportPosting,
    SkillDemandItem,
    SmartAlertsRequest,
    SmartAlertsResponse,
    SurveyRequest,
    SurveyResponse,
    TpoBulkAddStudentsRequest,
    TpoRegisterRequest,
    TpoRegisterResponse,
    TpoScheduleWorkshopRequest,
    TpoSeedRequest,
    TpoWorkshopItem,
    TpoWorkspaceResponse,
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
from app.services.auto_apply import (
    approve_or_dismiss_queued_application,
    background_auto_watch_loop,
    run_automation_watch_for_user,
    save_automation_vault,
)
from app.services.campus import (
    add_tpo_students,
    build_campus_report,
    delete_tpo_workshop,
    ensure_sample_students_seeded,
    get_tpo_workspace,
    list_tpo_workshops,
    save_consented_survey,
    schedule_tpo_workshop,
    seed_tpo_demo_cohort,
    update_student_college_link,
)
from app.services.career_scraper import scan_custom_career_source
from app.services.chatbot import handle_career_chat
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
from app.services.sheets import (
    auto_sync_student_sheet_if_connected,
    auto_sync_tpo_sheet_for_college,
    get_sheet_preview,
    sync_sheets_for_user,
)
from app.services.skills import extract_resume_details_from_bytes, normalize_skill_list
from app.services.skills import extract_skills_from_resume_bytes, normalize_skill_list
from app.services.linkedin_verify import verify_resume_against_linkedin
from app.services.videos import fetch_videos_for_skills


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    init_db()
    ensure_sample_students_seeded()
    watch_task = asyncio.create_task(background_auto_watch_loop())
    try:
        yield
    finally:
        watch_task.cancel()
        try:
            await watch_task
        except asyncio.CancelledError:
            pass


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
    matched_jobs = find_matching_jobs_for_postings(postings, extractions, norm_student, limit=8)
    unlock_targets, post_score, unlock_opps = compute_post_skill_unlocks(
        postings, extractions, top_skills, norm_student, limit=8
    )
    gj_count = sum(1 for p in postings if p.source == "google_jobs")
    li_count = sum(1 for p in postings if p.source == "linkedin")
    scraped_count = sum(1 for p in postings if p.source in ("naukri", "internshala", "web_scrape"))
    ig_count = sum(1 for p in postings if p.source == "instagram")
    comp_summary = compute_compensation_summary(postings)

    if req.user_id:
        median_pay = None
        if comp_summary and comp_summary.annual_median_lpa:
            median_pay = f"Median ₹{comp_summary.annual_median_lpa}L/yr"
        elif comp_summary and comp_summary.monthly_median_inr:
            median_pay = f"Median ₹{round(comp_summary.monthly_median_inr / 1000)}K/mo"
        asyncio.create_task(
            auto_sync_student_sheet_if_connected(
                user_id=req.user_id,
                role=req.role,
                city=req.city,
                branch=req.branch,
                skills=norm_student,
                match_score=score,
                post_skill_match_score=post_score,
                covered_skills=covered,
                missing_skills=[m.skill for m in missing],
                median_pay=median_pay,
                unlock_opportunities=unlock_opps,
            )
        )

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
        compensation=comp_summary,
        google_jobs_count=gj_count,
        linkedin_jobs_count=li_count,
        scraped_jobs_count=scraped_count,
        instagram_jobs_count=ig_count,
        matching_jobs=matched_jobs,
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
        _, top_skills, _, _ = await _get_role_market_snapshot(role=req.target_role, city=req.city or "Jaipur")
    except Exception:
        top_skills = None

    saved = save_consented_survey(
        branch=req.branch,
        target_role=req.target_role,
        skills=req.skills,
        top_skills=top_skills,
        college_code=req.college_code,
        course=req.course,
        department=req.department,
        backlogs=req.backlogs,
    )
    if req.college_code:
        asyncio.create_task(
            auto_sync_tpo_sheet_for_college(
                college_code=req.college_code,
                role=req.target_role,
                city=req.city or "Jaipur",
            )
        )
    return saved


@app.post("/extract-resume-skills", response_model=ResumeParseResponse)
async def extract_resume_skills(req: ResumeParseRequest) -> ResumeParseResponse:
    try:
        raw_bytes = base64.b64decode(req.content_base64, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid base64 resume payload.") from exc

    if len(raw_bytes) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Resume file must be 5 MB or smaller.")

    try:
        detected, char_count, excerpt = extract_resume_details_from_bytes(req.filename, raw_bytes)
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail="Could not read text from this file. Try a text-based PDF, DOCX, or TXT resume.",
        ) from exc

    return ResumeParseResponse(
        filename=req.filename,
        detected_skills=detected,
        extracted_chars=char_count,
        resume_summary=excerpt,
    )


@app.post("/verify-linkedin", response_model=LinkedInVerifyResponse)
async def verify_linkedin(req: LinkedInVerifyRequest) -> LinkedInVerifyResponse:
    try:
        return await verify_resume_against_linkedin(req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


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
async def apply_to_job(req: ApplyRequest) -> ApplicationRecord:
    rec = record_guided_application(req)
    asyncio.create_task(auto_sync_student_sheet_if_connected(user_id=req.user_id, branch=req.branch))
    if rec.college_code:
        asyncio.create_task(auto_sync_tpo_sheet_for_college(college_code=rec.college_code))
    return rec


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


# --- Phase 3 Endpoints: Scoped Career Chatbot & Google Sheets Auto-Sync ---


@app.post("/chat", response_model=ChatResponse)
async def career_chat(req: ChatRequest) -> ChatResponse:
    return await handle_career_chat(req)


@app.post("/sheets/preview", response_model=SheetPreviewResponse)
def sheets_preview(req: SheetPreviewRequest) -> SheetPreviewResponse:
    return get_sheet_preview(req)


@app.post("/sheets/sync", response_model=SheetSyncResponse)
async def sheets_sync(req: SheetSyncRequest) -> SheetSyncResponse:
    return await sync_sheets_for_user(req)


# --- TPO Command Center & Affiliated Campus Collaboration Endpoints ---


@app.get("/tpo/workspace", response_model=TpoWorkspaceResponse)
async def tpo_workspace(
    college_code: str = Query(..., min_length=3),
    branch: str = Query(default="ALL"),
    role: str = Query(default="Web Developer"),
    city: str = Query(default="Jaipur"),
) -> TpoWorkspaceResponse:
    _, top_skills, _, _ = await _get_role_market_snapshot(role=role, city=city)
    return get_tpo_workspace(
        college_code=college_code,
        role=role,
        city=city,
        branch=branch,
        top_skills=top_skills,
    )


@app.post("/tpo/students")
async def tpo_add_students(req: TpoBulkAddStudentsRequest) -> dict:
    if not req.students:
        raise HTTPException(status_code=400, detail="Provide at least one student to add.")
    inserted = add_tpo_students(req.college_code, req.students)
    asyncio.create_task(auto_sync_tpo_sheet_for_college(college_code=req.college_code))
    return {"status": "ok", "inserted": inserted}


@app.post("/tpo/seed-demo")
async def tpo_seed_demo(req: TpoSeedRequest) -> dict:
    inserted = seed_tpo_demo_cohort(req.college_code, role=req.role)
    asyncio.create_task(auto_sync_tpo_sheet_for_college(college_code=req.college_code, role=req.role))
    return {"status": "ok", "inserted": inserted}


@app.get("/tpo/workshops", response_model=List[TpoWorkshopItem])
def tpo_get_workshops(college_code: str = Query(..., min_length=3)) -> List[TpoWorkshopItem]:
    return list_tpo_workshops(college_code)


@app.post("/tpo/workshops", response_model=TpoWorkshopItem)
def tpo_create_workshop(req: TpoScheduleWorkshopRequest) -> TpoWorkshopItem:
    return schedule_tpo_workshop(
        college_code=req.college_code,
        title=req.title,
        target_skill=req.target_skill,
        branch=req.branch,
        scheduled_date=req.scheduled_date,
        duration=req.duration,
        venue=req.venue,
    )


@app.delete("/tpo/workshops/{workshop_id}")
def tpo_remove_workshop(workshop_id: str, college_code: str = Query(..., min_length=3)) -> dict:
    deleted = delete_tpo_workshop(workshop_id, college_code)
    return {"deleted": deleted}


@app.post("/student/college-link")
async def student_college_link(req: LinkCollegeRequest) -> dict:
    updated_code = update_student_college_link(req.user_id, req.college_code)
    asyncio.create_task(auto_sync_student_sheet_if_connected(user_id=req.user_id))
    if updated_code:
        asyncio.create_task(auto_sync_tpo_sheet_for_college(college_code=updated_code))
    return {"status": "ok", "college_code": updated_code}


@app.post("/scan-career-source", response_model=CareerScanResponse)
async def scan_career_source_endpoint(req: CareerScanRequest) -> CareerScanResponse:
    return await scan_custom_career_source(req)


# --- Auto-Apply Vault, AI Pre-Fill Queue & OK/Allow Approval Endpoints ---


@app.post("/automation/vault", response_model=UserProfileResponse)
async def automation_save_vault(req: AutomationVaultRequest) -> UserProfileResponse:
    prof = save_automation_vault(req)
    if not prof:
        raise HTTPException(status_code=404, detail="User profile not found.")
    asyncio.create_task(auto_sync_student_sheet_if_connected(user_id=prof.user_id))
    if prof.college_code:
        asyncio.create_task(
            auto_sync_tpo_sheet_for_college(
                college_code=prof.college_code,
                role=prof.target_role,
                city=prof.city,
            )
        )
    return prof


@app.get("/automation/status", response_model=AutomationStatusResponse)
async def automation_get_status(
    user_id: str = Query(..., min_length=2),
    role: Optional[str] = Query(default=None),
    city: Optional[str] = Query(default=None),
) -> AutomationStatusResponse:
    return await run_automation_watch_for_user(
        user_id=user_id,
        role_override=role,
        city_override=city,
        force_refresh=False,
    )


@app.post("/automation/scan-now", response_model=AutomationStatusResponse)
async def automation_scan_now(
    user_id: str = Query(..., min_length=2),
    role: Optional[str] = Query(default=None),
    city: Optional[str] = Query(default=None),
    force_refresh: bool = Query(default=False),
) -> AutomationStatusResponse:
    return await run_automation_watch_for_user(
        user_id=user_id,
        role_override=role,
        city_override=city,
        force_refresh=force_refresh,
    )


@app.post("/automation/approve", response_model=ApproveAutoApplyResponse)
async def automation_approve(req: ApproveAutoApplyRequest) -> ApproveAutoApplyResponse:
    res = await approve_or_dismiss_queued_application(req)
    if not res:
        raise HTTPException(status_code=404, detail="Queued application not found.")
    return res
