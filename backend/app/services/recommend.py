from typing import Dict, List, Optional, Set, Tuple

from app.cache import get_latest_postings_cache, get_postings_cache, make_query_key
from app.models import (
    ExtractedPostingSkills,
    NormalizedPosting,
    RecommendedJobMatch,
    RecommendRolesResponse,
    RoleRecommendationItem,
)
from app.services.jobs import fetch_postings_for_role
from app.services.llm import extract_skills_for_postings
from app.services.scoring import (
    compute_match_and_gaps,
    compute_post_skill_unlocks,
    compute_skill_demand,
    priority_sort_tuple,
)
from app.services.skills import normalize_skill_list

ROLE_SKILL_BLUEPRINTS: Dict[str, List[str]] = {
    "Web Developer": ["HTML", "CSS", "JavaScript", "React", "TypeScript", "Tailwind CSS", "Node.js", "REST APIs", "SQL", "Git"],
    "Data Analyst": ["SQL", "Excel", "Python", "Power BI", "Tableau", "Pandas", "Statistics", "Data Visualization", "Data Cleaning", "MySQL"],
    "Software Engineer Intern": ["Python", "Java", "C++", "DSA", "OOP", "Git", "SQL", "JavaScript", "REST APIs", "Linux"],
    "Full Stack Developer": ["JavaScript", "TypeScript", "React", "Next.js", "Node.js", "Express.js", "PostgreSQL", "MongoDB", "REST APIs", "Docker", "Git"],
    "Frontend Developer": ["HTML", "CSS", "JavaScript", "TypeScript", "React", "Next.js", "Tailwind CSS", "Redux", "Responsive Design", "Figma", "Git"],
    "Backend Developer": ["Python", "Node.js", "Java", "FastAPI", "Django", "Spring Boot", "PostgreSQL", "MongoDB", "Redis", "REST APIs", "Docker", "Git"],
    "Python Developer": ["Python", "FastAPI", "Django", "Flask", "SQL", "PostgreSQL", "REST APIs", "Pytest", "Pandas", "Docker", "Git"],
    "Data Scientist": ["Python", "SQL", "Pandas", "NumPy", "Machine Learning", "Scikit-learn", "Statistics", "Deep Learning", "TensorFlow", "Matplotlib"],
    "Machine Learning Engineer": ["Python", "Machine Learning", "Deep Learning", "PyTorch", "TensorFlow", "Scikit-learn", "NLP", "OpenCV", "LangChain", "Docker"],
    "DevOps Engineer": ["Linux", "Docker", "Kubernetes", "AWS", "CI/CD", "Terraform", "Jenkins", "Ansible", "Prometheus", "Grafana", "Git"],
    "Cloud Engineer": ["AWS", "Azure", "GCP", "Linux", "Docker", "Kubernetes", "Terraform", "CI/CD", "Python", "Git"],
    "Android Developer": ["Kotlin", "Java", "Jetpack Compose", "Flutter", "Dart", "React Native", "Firebase", "REST APIs", "SQLite", "Git"],
    "QA / Automation Engineer": ["Testing", "Selenium", "Playwright", "Cypress", "Java", "Python", "JavaScript", "REST APIs", "SQL", "Jest", "Pytest", "Git"],
    "UI/UX Designer": ["Figma", "Adobe XD", "UI/UX Design", "Wireframing", "Prototyping", "Responsive Design", "HTML", "CSS", "Tailwind CSS"],
    "Cybersecurity Analyst": ["Linux", "Wireshark", "Nmap", "OWASP", "Python", "SQL", "AWS", "Docker", "Git", "CI/CD"],
}


def find_matching_jobs_for_postings(
    postings: List[NormalizedPosting],
    extractions: List[ExtractedPostingSkills],
    student_skills: List[str],
    limit: int = 6,
) -> List[RecommendedJobMatch]:
    """Rank individual postings by overlap with the student's current skills."""
    student_set: Set[str] = {s.lower() for s in normalize_skill_list(student_skills)}
    posting_by_id = {p.job_id: p for p in postings}
    ext_by_id = {e.job_id: e for e in extractions if e.job_id in posting_by_id}

    scored: List[Tuple[Tuple[int, int, int, int, float, int], RecommendedJobMatch]] = []
    for job_id, ext in ext_by_id.items():
        posting = posting_by_id[job_id]
        job_skills = normalize_skill_list(list(ext.required_skills) + list(ext.nice_to_have))
        if not job_skills:
            continue
        matched = [s for s in job_skills if s.lower() in student_set]
        if not matched:
            continue
        missing = [s for s in job_skills if s.lower() not in student_set]
        pct = round((len(matched) / len(job_skills)) * 100.0, 1)
        has_link = 1 if posting.apply_link else 0
        item = RecommendedJobMatch(
            job_id=posting.job_id,
            title=posting.title,
            company=posting.company,
            location=posting.location,
            apply_link=posting.apply_link,
            source=posting.source,
            matched_skills=matched[:8],
            missing_skills=missing[:5],
            job_match_percent=pct,
            salary_text=posting.salary_text,
            is_remote=posting.is_remote,
            employment_type=posting.employment_type,
            thumbnail=posting.thumbnail,
            apply_options=posting.apply_options,
            posted_date=posting.posted_date,
            posted_hours_ago=posting.posted_hours_ago,
            is_new_job=posting.is_new_job,
            deadline_text=posting.deadline_text,
            deadline_days_left=posting.deadline_days_left,
            is_closing_soon=posting.is_closing_soon,
            priority_bucket=posting.priority_bucket,
        )
        p_rank, p_sub1, p_sub2 = priority_sort_tuple(
            posting.priority_bucket, posting.posted_hours_ago, posting.deadline_days_left
        )
        scored.append(((p_rank, p_sub1, p_sub2, -len(matched), -pct, -has_link), item))

    scored.sort(key=lambda pair: (*pair[0], pair[1].title.lower()))
    return [item for _, item in scored[:limit]]


def _load_cached_postings_for(role: str, city: str) -> Optional[List[NormalizedPosting]]:
    exact = get_postings_cache(make_query_key(role, city))
    if isinstance(exact, dict) and isinstance(exact.get("postings"), list) and exact["postings"]:
        return [NormalizedPosting(**p) for p in exact["postings"]]
    latest = get_latest_postings_cache(role, city)
    if isinstance(latest, dict) and isinstance(latest.get("postings"), list) and latest["postings"]:
        return [NormalizedPosting(**p) for p in latest["postings"]]
    return None


async def _evaluate_from_postings(
    role: str,
    postings: List[NormalizedPosting],
    norm_student: List[str],
) -> RoleRecommendationItem:
    extractions, _, _ = await extract_skills_for_postings(postings)
    demand = compute_skill_demand(postings, extractions)
    score, covered, missing = compute_match_and_gaps(demand, norm_student)
    jobs = find_matching_jobs_for_postings(postings, extractions, norm_student, limit=6)
    _, post_score, unlocks = compute_post_skill_unlocks(postings, extractions, demand, norm_student, limit=6)
    return RoleRecommendationItem(
        role=role,
        match_score=score,
        market_backed=True,
        total_postings=len(postings),
        covered_skills=covered,
        quick_win_skills=[m.skill for m in missing[:4]],
        matching_jobs=jobs,
        post_skill_match_score=post_score,
        unlock_opportunities=unlocks,
    )


def _evaluate_from_blueprint(role: str, norm_student: List[str]) -> RoleRecommendationItem:
    blueprint = ROLE_SKILL_BLUEPRINTS.get(role, ROLE_SKILL_BLUEPRINTS["Web Developer"])
    student_set = {s.lower() for s in norm_student}
    covered = [s for s in blueprint if s.lower() in student_set]
    missing = [s for s in blueprint if s.lower() not in student_set]
    score = round((len(covered) / len(blueprint)) * 100.0, 1) if blueprint else 0.0
    return RoleRecommendationItem(
        role=role,
        match_score=score,
        market_backed=False,
        total_postings=0,
        covered_skills=covered,
        quick_win_skills=missing[:4],
        matching_jobs=[],
    )


async def recommend_roles_for_student(
    roles: List[str],
    city: str,
    branch: str,
    skills: List[str],
    fetch_live_top: bool = True,
) -> RecommendRolesResponse:
    """Rank roles for the student's skill set and attach matching live job openings."""
    norm_student = normalize_skill_list(skills)
    candidates: List[RoleRecommendationItem] = []

    for role in roles:
        cached_postings = _load_cached_postings_for(role, city)
        if cached_postings:
            candidates.append(await _evaluate_from_postings(role, cached_postings, norm_student))
        else:
            candidates.append(_evaluate_from_blueprint(role, norm_student))

    candidates.sort(
        key=lambda r: (-r.match_score, -len(r.covered_skills), 0 if r.market_backed else 1, r.role)
    )

    # Optionally fetch live Scrapingdog postings once for the #1 winning uncached role
    if fetch_live_top and candidates and norm_student:
        top_role = candidates[0].role
        top_cached = _load_cached_postings_for(top_role, city)
        has_scraped_sources = bool(
            top_cached and any(p.source in ("naukri", "internshala", "instagram", "web_scrape") for p in top_cached)
        )
        if not candidates[0].market_backed or not has_scraped_sources:
            try:
                if top_cached and not has_scraped_sources:
                    from app.services.career_scraper import fetch_scraped_portal_postings

                    extra, _ = await fetch_scraped_portal_postings(role=top_role, city=city, limit_total=10)
                    if extra:
                        combined = top_cached[:38] + extra
                        candidates[0] = await _evaluate_from_postings(top_role, combined, norm_student)
                else:
                    live_postings, _ = await fetch_postings_for_role(role=top_role, city=city, target_count=50)
                    if live_postings:
                        candidates[0] = await _evaluate_from_postings(top_role, live_postings, norm_student)
                candidates.sort(
                    key=lambda r: (-r.match_score, -len(r.covered_skills), 0 if r.market_backed else 1, r.role)
                )
            except Exception:
                pass

    top_list = candidates[:6]
    return RecommendRolesResponse(
        city=city,
        branch=branch,
        student_skills=norm_student,
        best_role=top_list[0] if top_list else None,
        recommendations=top_list,
    )
