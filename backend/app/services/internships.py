from typing import Dict, List, Literal, Optional, Set, Tuple

from app.cache import get_latest_postings_cache, get_postings_cache, make_query_key
from app.models import (
    ExtractedPostingSkills,
    InternshipPostingMatch,
    InternshipsResponse,
    InternshipTrackSummary,
    NormalizedPosting,
    SkillDemandItem,
)
from app.services.jobs import fetch_postings_for_role
from app.services.llm import extract_skills_for_postings
from app.services.scoring import (
    compute_compensation_summary,
    compute_match_and_gaps,
    compute_skill_demand,
    priority_sort_tuple,
)
from app.services.skills import (
    has_paid_training_warning,
    is_intern_posting,
    normalize_skill_list,
)

INTERNSHIP_TRACKS: List[str] = [
    "Software Engineer Intern",
    "Web Developer Intern",
    "Data Analyst Intern",
    "Python Developer Intern",
]

# Skills excluded from penalizing 2nd-year starter readiness
SENIOR_PROD_TOOLS: Set[str] = {
    "kubernetes",
    "terraform",
    "ansible",
    "prometheus",
    "grafana",
    "system design",
    "ci/cd",
    "apache spark",
    "pyspark",
}

FOUNDATION_BLUEPRINTS: Dict[str, List[str]] = {
    "Software Engineer Intern": ["Python", "Java", "C++", "DSA", "OOP", "Git", "SQL", "HTML", "CSS", "JavaScript"],
    "Web Developer Intern": ["HTML", "CSS", "JavaScript", "React", "Git", "Node.js", "REST APIs", "SQL", "Tailwind CSS", "Responsive Design"],
    "Data Analyst Intern": ["Excel", "SQL", "Python", "Power BI", "Tableau", "Pandas", "Statistics", "Data Visualization", "Data Cleaning", "MySQL"],
    "Python Developer Intern": ["Python", "SQL", "Git", "REST APIs", "FastAPI", "Django", "Flask", "OOP", "Pytest", "Linux"],
}

YEAR_GUIDANCE: Dict[Literal["2nd", "3rd"], Dict[str, object]] = {
    "2nd": {
        "label": "2nd Year · Foundation & Starter Internships",
        "summary": (
            "Evaluated for post-4th semester starter internships & AICTE credit projects. "
            "Focuses on core coding, Git/GitHub, SQL basics, and 1–2 working mini-projects "
            "(senior prod-ops tools excluded from score)."
        ),
        "checklist": [
            "Master 1 primary language (Python, C++, or Java) + Arrays, Strings & Recursion.",
            "Push 2 clean mini-projects to GitHub with live demos or clear READMEs.",
            "Learn Git branches/PRs and basic SQL queries for database CRUD.",
            "Apply to local startups, open-source programs, or AICTE-verified portals — avoid unpaid fee-based certificates.",
        ],
    },
    "3rd": {
        "label": "3rd Year · Summer Internships & PPO Track",
        "summary": (
            "Evaluated for post-6th semester 6–8 week summer internships & PPO pipelines. "
            "Prioritizes DSA + Core CS (OOP, DBMS/SQL) + a deployed Full-Stack or Data/Python project."
        ),
        "checklist": [
            "Practice Medium DSA (Trees, Graphs, Sliding Window, Hash Maps) alongside OOP & SQL.",
            "Deploy 1 end-to-end project (auth + database + REST API + live URL) instead of basic clones.",
            "Add unit/API testing (Jest or Pytest) and clean error handling to stand out in reviews.",
            "Apply early across LinkedIn, Wellfound, Unstop, and alumni referrals before summer drives close.",
        ],
    },
}


def _load_cached_intern_postings(
    track: str,
    city: str,
    remote_only: bool = False,
) -> Optional[List[NormalizedPosting]]:
    if remote_only:
        rem = get_postings_cache(f"{make_query_key(track, city)}|remote")
        if isinstance(rem, dict) and isinstance(rem.get("postings"), list) and rem["postings"]:
            return [NormalizedPosting(**p) for p in rem["postings"]]
        return None
    exact = get_postings_cache(make_query_key(track, city))
    if isinstance(exact, dict) and isinstance(exact.get("postings"), list) and exact["postings"]:
        return [NormalizedPosting(**p) for p in exact["postings"]]
    latest = get_latest_postings_cache(track, city)
    if isinstance(latest, dict) and isinstance(latest.get("postings"), list) and latest["postings"]:
        return [NormalizedPosting(**p) for p in latest["postings"]]
    return None


def _filter_strict_intern_postings(
    postings: List[NormalizedPosting],
    extractions: List[ExtractedPostingSkills],
) -> Tuple[List[NormalizedPosting], List[ExtractedPostingSkills]]:
    """Filter postings strictly to intern/trainee titles/descriptions, falling back if tiny."""
    ext_map = {e.job_id: e for e in extractions}
    filtered_p: List[NormalizedPosting] = []
    filtered_e: List[ExtractedPostingSkills] = []
    for p in postings:
        emp_is_intern = "intern" in (p.employment_type or "").lower()
        if emp_is_intern or is_intern_posting(p.title, p.description):
            filtered_p.append(p)
            if p.job_id in ext_map:
                filtered_e.append(ext_map[p.job_id])
    if len(filtered_p) >= 3:
        return filtered_p, filtered_e
    return postings, extractions


def _build_posting_matches(
    postings: List[NormalizedPosting],
    extractions: List[ExtractedPostingSkills],
    norm_student: List[str],
    year: Literal["2nd", "3rd"],
    limit: int = 20,
) -> List[InternshipPostingMatch]:
    student_set = {s.lower() for s in norm_student}
    posting_by_id = {p.job_id: p for p in postings}
    ext_by_id = {e.job_id: e for e in extractions if e.job_id in posting_by_id}

    scored: List[Tuple[Tuple[int, int, int, int, int, float, int], InternshipPostingMatch]] = []
    for job_id, ext in ext_by_id.items():
        p = posting_by_id[job_id]
        raw_skills = normalize_skill_list(list(ext.required_skills) + list(ext.nice_to_have))
        if year == "2nd":
            job_skills = [s for s in raw_skills if s.lower() not in SENIOR_PROD_TOOLS] or raw_skills
        else:
            job_skills = raw_skills
        if not job_skills:
            continue

        matched = [s for s in job_skills if s.lower() in student_set]
        missing = [s for s in job_skills if s.lower() not in student_set]
        pct = round((len(matched) / len(job_skills)) * 100.0, 1)
        verified_title = is_intern_posting(p.title, "") or ("intern" in (p.employment_type or "").lower())
        fee_warn = has_paid_training_warning(p.description)
        has_link = 1 if p.apply_link else 0

        item = InternshipPostingMatch(
            job_id=p.job_id,
            title=p.title,
            company=p.company,
            location=p.location,
            apply_link=p.apply_link,
            source=p.source,
            matched_skills=matched[:8],
            missing_skills=missing[:5],
            match_percent=pct,
            has_fee_warning=fee_warn,
            is_verified_title=verified_title,
            salary_text=p.salary_text,
            salary_min_monthly_inr=p.salary_min_monthly_inr,
            salary_max_monthly_inr=p.salary_max_monthly_inr,
            salary_min_lpa=p.salary_min_lpa,
            salary_max_lpa=p.salary_max_lpa,
            is_remote=p.is_remote,
            employment_type=p.employment_type,
            thumbnail=p.thumbnail,
            apply_options=p.apply_options,
            posted_date=p.posted_date,
            posted_hours_ago=p.posted_hours_ago,
            is_new_job=p.is_new_job,
            deadline_text=p.deadline_text,
            deadline_days_left=p.deadline_days_left,
            is_closing_soon=p.is_closing_soon,
            priority_bucket=p.priority_bucket,
        )
        p_rank, p_sub1, p_sub2 = priority_sort_tuple(p.priority_bucket, p.posted_hours_ago, p.deadline_days_left)
        scored.append(((0 if verified_title else 1, p_rank, p_sub1, p_sub2, -len(matched), -pct, -has_link), item))

    scored.sort(key=lambda x: (*x[0], x[1].title.lower()))
    return [item for _, item in scored[:limit]]


def _score_year_calibrated(
    demand: List[SkillDemandItem],
    norm_student: List[str],
    year: Literal["2nd", "3rd"],
    track: str,
) -> Tuple[float, List[str], List[SkillDemandItem]]:
    """Compute readiness score calibrated for 2nd-year foundation vs 3rd-year summer PPO."""
    if year == "2nd":
        # Exclude senior prod-ops tools and cap at core foundation skills
        filtered_demand = [d for d in demand if d.skill.lower() not in SENIOR_PROD_TOOLS]
        if filtered_demand:
            return compute_match_and_gaps(filtered_demand, norm_student)
        blueprint = FOUNDATION_BLUEPRINTS.get(track, FOUNDATION_BLUEPRINTS["Software Engineer Intern"])
        student_set = {s.lower() for s in norm_student}
        covered = [s for s in blueprint if s.lower() in student_set]
        missing = [
            SkillDemandItem(
                skill=s,
                demand_share=0.5,
                weighted_count=1.0,
                mention_count=1,
                required_count=1,
                nice_to_have_count=0,
                total_postings=1,
                evidence=[],
            )
            for s in blueprint
            if s.lower() not in student_set
        ]
        score = round((len(covered) / len(blueprint)) * 100.0, 1) if blueprint else 0.0
        return score, covered, missing

    return compute_match_and_gaps(demand, norm_student)


async def build_internships_hub(
    year: Literal["2nd", "3rd"],
    track: str,
    city: str,
    branch: str,
    skills: List[str],
    fetch_live: bool = True,
    remote_only: bool = False,
) -> InternshipsResponse:
    """Evaluate 2nd/3rd year internship readiness across live intern postings & tracks."""
    norm_student = normalize_skill_list(skills)
    resolved_track = track if track in INTERNSHIP_TRACKS else INTERNSHIP_TRACKS[0]

    summaries: List[InternshipTrackSummary] = []
    selected_postings: List[NormalizedPosting] = []
    selected_extractions: List[ExtractedPostingSkills] = []
    selected_demand: List[SkillDemandItem] = []
    selected_market_backed = False

    for tr in INTERNSHIP_TRACKS:
        cached_ps = _load_cached_intern_postings(tr, city, remote_only=(remote_only and tr == resolved_track))
        if not cached_ps and tr == resolved_track and fetch_live:
            try:
                live_ps, _ = await fetch_postings_for_role(
                    role=tr,
                    city=city,
                    target_count=35,
                    remote_only=remote_only,
                )
                if live_ps:
                    cached_ps = live_ps
            except Exception:
                cached_ps = None

        if cached_ps and tr == resolved_track:
            has_extra = any(p.source in ("internshala", "naukri", "instagram", "web_scrape") for p in cached_ps)
            if not has_extra and fetch_live:
                try:
                    from app.services.career_scraper import fetch_scraped_portal_postings

                    extra, _ = await fetch_scraped_portal_postings(
                        role=tr, city=city, remote_only=remote_only, limit_total=10
                    )
                    if extra:
                        cached_ps = extra + cached_ps
                except Exception:
                    pass

        if cached_ps:
            exts, _, _ = await extract_skills_for_postings(cached_ps)
            intern_ps, intern_exts = _filter_strict_intern_postings(cached_ps, exts)
            demand = compute_skill_demand(intern_ps, intern_exts)
            score, _, _ = _score_year_calibrated(demand, norm_student, year, tr)
            summaries.append(
                InternshipTrackSummary(
                    track=tr,
                    match_score=score,
                    market_backed=True,
                    total_internships=len(intern_ps),
                )
            )
            if tr == resolved_track:
                selected_postings = intern_ps
                selected_extractions = intern_exts
                selected_demand = demand
                selected_market_backed = True
        else:
            bp = FOUNDATION_BLUEPRINTS.get(tr, FOUNDATION_BLUEPRINTS["Software Engineer Intern"])
            sset = {s.lower() for s in norm_student}
            cov = sum(1 for s in bp if s.lower() in sset)
            summaries.append(
                InternshipTrackSummary(
                    track=tr,
                    match_score=round((cov / len(bp)) * 100.0, 1) if bp else 0.0,
                    market_backed=False,
                    total_internships=0,
                )
            )

    if selected_market_backed:
        score, covered, missing = _score_year_calibrated(selected_demand, norm_student, year, resolved_track)
        posting_matches = _build_posting_matches(
            selected_postings,
            selected_extractions,
            norm_student,
            year=year,
            limit=20,
        )
        comp = compute_compensation_summary(selected_postings)
    else:
        score, covered, missing = _score_year_calibrated([], norm_student, "2nd", resolved_track)
        posting_matches = []
        comp = None

    guidance = YEAR_GUIDANCE[year]
    return InternshipsResponse(
        year=year,
        year_label=str(guidance["label"]),
        track=resolved_track,
        city=city,
        branch=branch,
        guidance_summary=str(guidance["summary"]),
        student_skills=norm_student,
        match_score=score,
        market_backed=selected_market_backed,
        total_internships=len(selected_postings),
        covered_skills=covered,
        missing_skills=missing,
        starter_checklist=list(guidance["checklist"]),  # type: ignore[arg-type]
        track_summaries=summaries,
        postings=posting_matches,
        remote_only=remote_only,
        remote_count=comp.remote_count if comp else 0,
        stipend_count=comp.disclosed_count if comp else 0,
        compensation=comp,
    )
