import base64
from contextlib import asynccontextmanager
from typing import AsyncIterator, List, Optional, Tuple
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from app.cache import get_postings_cache, init_db, make_query_key
from app.config import settings
from app.models import (
    AnalyzeRequest,
    AnalyzeResponse,
    CampusReportResponse,
    InternshipsRequest,
    InternshipsResponse,
    NormalizedPosting,
    RecommendRolesRequest,
    RecommendRolesResponse,
    ResumeParseRequest,
    ResumeParseResponse,
    RoadmapRequest,
    RoadmapResponse,
    SkillDemandItem,
    SurveyRequest,
    SurveyResponse,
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
from app.services.recommend import recommend_roles_for_student
from app.services.scoring import (
    compute_match_and_gaps,
    compute_skill_demand,
    extract_hiring_companies,
)
from app.services.skills import extract_skills_from_resume_bytes, normalize_skill_list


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
) -> Tuple[List[NormalizedPosting], List[SkillDemandItem], bool, str]:
    postings, postings_cached = await fetch_postings_for_role(
        role=role,
        city=city,
        target_count=50,
        force_refresh=force_refresh,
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
    )
    norm_student = normalize_skill_list(req.skills)
    score, covered, missing = compute_match_and_gaps(top_skills, norm_student)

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
    )
