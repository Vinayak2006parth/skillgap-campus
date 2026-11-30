from collections import defaultdict
from datetime import datetime, timezone
import json
import uuid
from typing import Dict, List, Optional, Tuple

from app.cache import get_connection, init_db
from app.models import (
    BranchSummary,
    CampusReportResponse,
    CampusSkillGap,
    SkillDemandItem,
    SurveyResponse,
    WorkshopRecommendation,
)
from app.services.scoring import compute_match_and_gaps, extract_hiring_companies
from app.services.skills import normalize_skill_list


# Seeded sample campus cohort (clearly labeled is_sample=1) representing realistic tier-2 campus profiles
SAMPLE_COHORT: List[Tuple[str, str, List[str]]] = [
    # CSE (14 sample students)
    ("CSE", "Web Developer", ["HTML", "CSS", "JavaScript", "C++", "SQL"]),
    ("CSE", "Web Developer", ["HTML", "CSS", "JavaScript", "React", "Git"]),
    ("CSE", "Web Developer", ["HTML", "CSS", "Python", "Java"]),
    ("CSE", "Web Developer", ["HTML", "CSS", "JavaScript", "Bootstrap", "PHP"]),
    ("CSE", "Web Developer", ["JavaScript", "React", "Node.js", "MongoDB", "Git"]),
    ("CSE", "Web Developer", ["HTML", "CSS", "JavaScript", "MySQL"]),
    ("CSE", "Software Engineer Intern", ["C++", "DSA", "Python", "SQL", "Git"]),
    ("CSE", "Software Engineer Intern", ["Java", "DSA", "OOP", "MySQL"]),
    ("CSE", "Software Engineer Intern", ["Python", "SQL", "HTML", "CSS"]),
    ("CSE", "Software Engineer Intern", ["C++", "DSA", "JavaScript", "React"]),
    ("CSE", "Data Analyst", ["Python", "SQL", "Excel", "Pandas"]),
    ("CSE", "Data Analyst", ["Python", "Excel", "Statistics"]),
    ("CSE", "Data Analyst", ["SQL", "Excel", "Power BI", "Python"]),
    ("CSE", "Web Developer", ["HTML", "CSS", "JavaScript", "Tailwind CSS"]),
    # IT (10 sample students)
    ("IT", "Web Developer", ["HTML", "CSS", "JavaScript", "React"]),
    ("IT", "Web Developer", ["HTML", "CSS", "PHP", "MySQL"]),
    ("IT", "Web Developer", ["JavaScript", "Node.js", "Express.js", "MongoDB"]),
    ("IT", "Web Developer", ["HTML", "CSS", "Bootstrap", "Java"]),
    ("IT", "Software Engineer Intern", ["Java", "OOP", "SQL", "Git"]),
    ("IT", "Software Engineer Intern", ["Python", "DSA", "Git"]),
    ("IT", "Data Analyst", ["Excel", "SQL", "Python"]),
    ("IT", "Data Analyst", ["Excel", "Power BI", "Tableau", "SQL"]),
    ("IT", "Web Developer", ["HTML", "CSS", "JavaScript", "Python"]),
    ("IT", "Software Engineer Intern", ["C++", "DSA", "HTML", "CSS"]),
    # AI & DS (8 sample students)
    ("AI & DS", "Data Analyst", ["Python", "Pandas", "NumPy", "SQL", "Excel"]),
    ("AI & DS", "Data Analyst", ["Python", "Machine Learning", "Scikit-learn", "Matplotlib"]),
    ("AI & DS", "Data Analyst", ["Python", "SQL", "Power BI"]),
    ("AI & DS", "Data Analyst", ["Python", "Statistics", "Excel"]),
    ("AI & DS", "Software Engineer Intern", ["Python", "DSA", "Machine Learning", "Git"]),
    ("AI & DS", "Software Engineer Intern", ["Python", "FastAPI", "SQL", "Docker"]),
    ("AI & DS", "Web Developer", ["HTML", "CSS", "Python", "Django"]),
    ("AI & DS", "Data Analyst", ["Python", "Pandas", "SQL", "Tableau"]),
    # ECE (6 sample students)
    ("ECE", "Web Developer", ["HTML", "CSS", "C++"]),
    ("ECE", "Web Developer", ["HTML", "CSS", "JavaScript"]),
    ("ECE", "Software Engineer Intern", ["C++", "Python", "OOP"]),
    ("ECE", "Software Engineer Intern", ["Python", "SQL"]),
    ("ECE", "Data Analyst", ["Excel", "Python"]),
    ("ECE", "Data Analyst", ["Excel", "SQL"]),
    # MCA (4 sample students)
    ("MCA", "Web Developer", ["HTML", "CSS", "JavaScript", "PHP", "MySQL"]),
    ("MCA", "Web Developer", ["Java", "HTML", "CSS", "SQL"]),
    ("MCA", "Data Analyst", ["Excel", "SQL", "Power BI"]),
    ("MCA", "Software Engineer Intern", ["Java", "DSA", "SQL", "Git"]),
]


def ensure_sample_students_seeded() -> None:
    """Seed realistic sample student profiles (is_sample=1) once if none exist."""
    init_db()
    with get_connection() as conn:
        row = conn.execute("SELECT COUNT(*) AS cnt FROM students WHERE is_sample = 1").fetchone()
        if row and row["cnt"] > 0:
            return
        now = datetime.now(timezone.utc).isoformat()
        for idx, (branch, role, skills) in enumerate(SAMPLE_COHORT, start=1):
            norm_skills = normalize_skill_list(skills)
            conn.execute(
                """
                INSERT INTO students (id, branch, target_role, skills, created_at, is_sample)
                VALUES (?, ?, ?, ?, ?, 1)
                """,
                (
                    f"sample_{idx:03d}",
                    branch,
                    role,
                    json.dumps(norm_skills, ensure_ascii=False),
                    now,
                ),
            )


def save_consented_survey(
    branch: str,
    target_role: str,
    skills: List[str],
    top_skills: Optional[List[SkillDemandItem]] = None,
    college_code: Optional[str] = None,
) -> SurveyResponse:
    """Persist an anonymous consented student profile (is_sample=0, optional college affiliation)."""
    init_db()
    student_id = f"stu_{uuid.uuid4().hex[:12]}"
    norm_skills = normalize_skill_list(skills)
    now = datetime.now(timezone.utc).isoformat()
    clean_branch = branch.strip().upper() if len(branch.strip()) <= 5 else branch.strip()
    clean_code = college_code.strip().upper() if college_code and college_code.strip() else None

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO students (id, branch, target_role, skills, created_at, is_sample, college_code)
            VALUES (?, ?, ?, ?, ?, 0, ?)
            """,
            (
                student_id,
                clean_branch,
                target_role.strip(),
                json.dumps(norm_skills, ensure_ascii=False),
                now,
                clean_code,
            ),
        )
        if top_skills:
            score, _, missing = compute_match_and_gaps(top_skills, norm_skills)
            conn.execute(
                """
                INSERT INTO results (student_id, match_score, missing_skills)
                VALUES (?, ?, ?)
                """,
                (
                    student_id,
                    score,
                    json.dumps([m.skill for m in missing], ensure_ascii=False),
                ),
            )

    return SurveyResponse(
        status="saved",
        student_id=student_id,
        branch=clean_branch,
        target_role=target_role.strip(),
        normalized_skills=norm_skills,
        is_sample=False,
    )


def _workshop_title_for_skill(skill: str, branch: str) -> str:
    prefix = f"{branch} " if branch != "ALL" else "Campus-Wide "
    return f"{prefix}{skill} Hands-On Placement Bootcamp"


def build_campus_report(
    branch: str,
    role: str,
    city: str,
    top_skills: List[SkillDemandItem],
    postings: list,
    is_cached: bool,
    include_sample: bool = True,
    college_code: Optional[str] = None,
) -> CampusReportResponse:
    """Aggregate student skill profiles by branch (with optional TPO college isolation)."""
    ensure_sample_students_seeded()
    clean_code = college_code.strip().upper() if college_code and college_code.strip() else None
    affiliated_apps = 0

    with get_connection() as conn:
        if clean_code:
            real_rows = conn.execute(
                "SELECT id, branch, target_role, skills, is_sample FROM students WHERE is_sample = 0 AND college_code = ?",
                (clean_code,),
            ).fetchall()
            if real_rows or not include_sample:
                rows = real_rows
            else:
                rows = conn.execute(
                    "SELECT id, branch, target_role, skills, is_sample FROM students WHERE is_sample = 1"
                ).fetchall()
            app_cnt = conn.execute(
                "SELECT COUNT(*) AS cnt FROM applications WHERE college_code = ?",
                (clean_code,),
            ).fetchone()
            affiliated_apps = int(app_cnt["cnt"]) if app_cnt else 0
        else:
            if include_sample:
                rows = conn.execute(
                    "SELECT id, branch, target_role, skills, is_sample FROM students WHERE college_code IS NULL"
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT id, branch, target_role, skills, is_sample FROM students WHERE is_sample = 0 AND college_code IS NULL"
                ).fetchall()

    all_students = [
        {
            "id": r["id"],
            "branch": r["branch"],
            "target_role": r["target_role"],
            "skills": json.loads(r["skills"]),
            "is_sample": bool(r["is_sample"]),
        }
        for r in rows
    ]

    # Build branch-level summary across all branches
    by_branch: Dict[str, List[dict]] = defaultdict(list)
    for stu in all_students:
        by_branch[stu["branch"]].append(stu)

    branch_breakdown: List[BranchSummary] = []
    for b_name, b_students in sorted(by_branch.items()):
        scores = [compute_match_and_gaps(top_skills, s["skills"])[0] for s in b_students]
        avg_score = round(sum(scores) / len(scores), 1) if scores else 0.0
        s_cnt = sum(1 for s in b_students if s["is_sample"])
        r_cnt = len(b_students) - s_cnt
        branch_breakdown.append(
            BranchSummary(
                branch=b_name,
                student_count=len(b_students),
                sample_count=s_cnt,
                real_count=r_cnt,
                avg_match_score=avg_score,
            )
        )

    # Filter to selected branch (or ALL)
    norm_branch = branch.strip()
    if norm_branch.upper() == "ALL" or not norm_branch:
        scoped = all_students
        branch_label = "ALL"
    else:
        scoped = [s for s in all_students if s["branch"].lower() == norm_branch.lower()]
        branch_label = norm_branch

    sample_count = sum(1 for s in scoped if s["is_sample"])
    real_count = len(scoped) - sample_count
    total_students = len(scoped)

    if total_students == 0:
        data_label = "No student profiles yet"
    elif real_count > 0 and sample_count == 0:
        data_label = f"Real survey data (n = {real_count})"
    elif real_count > 0 and sample_count > 0:
        data_label = f"Mixed: {real_count} real survey + {sample_count} sample data"
    else:
        data_label = f"Sample data (n = {sample_count})"

    top_15 = top_skills[:15]
    top_gaps: List[CampusSkillGap] = []
    workshops: List[WorkshopRecommendation] = []

    if total_students > 0 and top_15:
        for item in top_15:
            skill_lower = item.skill.lower()
            lacking = sum(
                1
                for stu in scoped
                if skill_lower not in {sk.lower() for sk in stu["skills"]}
            )
            lacking_share = round(lacking / total_students, 4)
            # Formula from Section 6: share of branch students lacking it x demand share
            priority = round(lacking_share * item.demand_share, 4)
            top_gaps.append(
                CampusSkillGap(
                    skill=item.skill,
                    demand_share=item.demand_share,
                    lacking_share=lacking_share,
                    students_lacking=lacking,
                    total_students=total_students,
                    workshop_priority=priority,
                )
            )

        top_gaps.sort(key=lambda g: (-g.workshop_priority, -g.demand_share, g.skill.lower()))

        for gap in top_gaps[:6]:
            if gap.workshop_priority <= 0:
                continue
            lacking_pct = round(gap.lacking_share * 100, 1)
            demand_pct = round(gap.demand_share * 100, 1)
            workshops.append(
                WorkshopRecommendation(
                    title=_workshop_title_for_skill(gap.skill, branch_label),
                    target_skill=gap.skill,
                    branch=branch_label,
                    priority_score=round(gap.workshop_priority * 100, 1),
                    lacking_percent=lacking_pct,
                    demand_percent=demand_pct,
                    suggested_duration="2-Day Weekend Lab (12 hrs)" if gap.workshop_priority >= 0.25 else "1-Day Practical Sprint (6 hrs)",
                    recommended_format="Project-based lab + mock assessment",
                )
            )

    return CampusReportResponse(
        branch=branch_label,
        role=role,
        city=city,
        total_students=total_students,
        sample_count=sample_count,
        real_count=real_count,
        data_label=data_label,
        is_cached=is_cached,
        top_gaps=top_gaps,
        workshops=workshops,
        branch_breakdown=branch_breakdown,
        hiring_companies=extract_hiring_companies(postings),
        college_code=clean_code,
        affiliated_applications=affiliated_apps,
    )
