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
    TpoApplicationDetail,
    TpoStudentDetail,
    TpoStudentInputItem,
    TpoWorkshopItem,
    TpoWorkspaceResponse,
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


def infer_course_and_department(
    branch: str,
    explicit_course: Optional[str] = None,
    explicit_department: Optional[str] = None,
) -> Tuple[str, str]:
    """Derive standardized Course and Department from branch unless explicitly provided."""
    b = (branch or "CSE").strip().upper()
    default_course = "B.Tech"
    if "MCA" in b:
        default_course = "MCA"
    elif "M.TECH" in b or "MTECH" in b:
        default_course = "M.Tech"
    elif "BCA" in b:
        default_course = "BCA"
    elif "MBA" in b:
        default_course = "MBA"

    dept_map = {
        "CSE": "Computer Science & Engineering",
        "IT": "Information Technology",
        "AI & DS": "Artificial Intelligence & Data Science",
        "ECE": "Electronics & Communication Engineering",
        "MCA": "Computer Applications",
        "BCA": "Computer Applications",
    }
    default_dept = dept_map.get(b, f"{branch.strip() or 'Engineering'} Department")
    final_course = (explicit_course or "").strip() or default_course
    final_dept = (explicit_department or "").strip() or default_dept
    return final_course, final_dept


def save_consented_survey(
    branch: str,
    target_role: str,
    skills: List[str],
    top_skills: Optional[List[SkillDemandItem]] = None,
    college_code: Optional[str] = None,
    course: str = "B.Tech",
    department: str = "",
    backlogs: int = 0,
) -> SurveyResponse:
    """Persist an anonymous consented student profile (is_sample=0, optional college affiliation)."""
    init_db()
    student_id = f"stu_{uuid.uuid4().hex[:12]}"
    norm_skills = normalize_skill_list(skills)
    now = datetime.now(timezone.utc).isoformat()
    clean_branch = branch.strip().upper() if len(branch.strip()) <= 5 else branch.strip()
    clean_code = college_code.strip().upper() if college_code and college_code.strip() else None
    resolved_course, resolved_dept = infer_course_and_department(clean_branch, course, department)

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO students
            (id, branch, target_role, skills, created_at, is_sample, college_code, course, department, backlogs)
            VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
            """,
            (
                student_id,
                clean_branch,
                target_role.strip(),
                json.dumps(norm_skills, ensure_ascii=False),
                now,
                clean_code,
                resolved_course,
                resolved_dept,
                max(0, int(backlogs or 0)),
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
            roster = _load_affiliated_roster(clean_code)
            if roster or not include_sample:
                all_students = [
                    {
                        "id": s["student_id"],
                        "branch": s["branch"],
                        "target_role": s["target_role"],
                        "skills": s["skills"],
                        "is_sample": False,
                    }
                    for s in roster
                ]
            else:
                rows = conn.execute(
                    "SELECT id, branch, target_role, skills, is_sample FROM students WHERE is_sample = 1"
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


def _readiness_tier(score: float) -> str:
    if score >= 70.0:
        return "ready"
    if score >= 45.0:
        return "close"
    return "needs_training"


def _load_affiliated_roster(clean_code: str) -> List[dict]:
    """Load unique affiliated students for a college_code, never touching college_code IS NULL."""
    by_key: Dict[str, dict] = {}
    with get_connection() as conn:
        prof_rows = conn.execute(
            """
            SELECT user_id, email, full_name, branch, course, department, backlogs, target_role, skills_json, created_at
            FROM user_profiles
            WHERE role = 'student' AND college_code = ?
            """,
            (clean_code,),
        ).fetchall()

        stu_rows = conn.execute(
            """
            SELECT id, branch, course, department, backlogs, target_role, skills, created_at, student_name, email
            FROM students
            WHERE is_sample = 0 AND college_code = ?
            ORDER BY created_at DESC
            """,
            (clean_code,),
        ).fetchall()

    for pr in prof_rows:
        uid = pr["user_id"]
        linked_stu_id = f"stu_{uid[:12]}"
        skills = json.loads(pr["skills_json"] or "[]")
        p_keys = pr.keys()
        br = pr["branch"] or "CSE"
        crs, dept = infer_course_and_department(
            br,
            pr["course"] if "course" in p_keys else "",
            pr["department"] if "department" in p_keys else "",
        )
        bl = int(pr["backlogs"] or 0) if "backlogs" in p_keys else 0
        by_key[linked_stu_id] = {
            "student_id": uid,
            "lookup_keys": {uid, linked_stu_id},
            "name": (pr["full_name"] or pr["email"].split("@")[0].title()).strip(),
            "email": pr["email"] or "",
            "branch": br,
            "course": crs,
            "department": dept,
            "backlogs": bl,
            "target_role": pr["target_role"] or "Web Developer",
            "skills": normalize_skill_list(skills),
            "created_at": pr["created_at"] or "",
        }

    for sr in stu_rows:
        sid = sr["id"]
        s_keys = sr.keys()
        if sid in by_key:
            # Keep user_profile name/email while honoring latest skill list if profile had fewer
            if not by_key[sid]["skills"]:
                by_key[sid]["skills"] = normalize_skill_list(json.loads(sr["skills"] or "[]"))
            continue
        raw_name = (sr["student_name"] or "").strip() if "student_name" in s_keys else ""
        raw_email = (sr["email"] or "").strip() if "email" in s_keys else ""
        fallback_label = f"Student ({sid[-6:].upper()})"
        br = sr["branch"] or "CSE"
        crs, dept = infer_course_and_department(
            br,
            sr["course"] if "course" in s_keys else "",
            sr["department"] if "department" in s_keys else "",
        )
        bl = int(sr["backlogs"] or 0) if "backlogs" in s_keys else 0
        by_key[sid] = {
            "student_id": sid,
            "lookup_keys": {sid},
            "name": raw_name or (raw_email.split("@")[0].title() if raw_email else fallback_label),
            "email": raw_email,
            "branch": br,
            "course": crs,
            "department": dept,
            "backlogs": bl,
            "target_role": sr["target_role"] or "Web Developer",
            "skills": normalize_skill_list(json.loads(sr["skills"] or "[]")),
            "created_at": sr["created_at"] or "",
        }

    return list(by_key.values())


def get_tpo_workspace(
    college_code: str,
    role: str,
    city: str,
    branch: str,
    top_skills: List[SkillDemandItem],
) -> TpoWorkspaceResponse:
    """Return full student-level readiness roster, application pipeline, and scheduled workshops for a TPO."""
    init_db()
    clean_code = college_code.strip().upper()
    with get_connection() as conn:
        col_row = conn.execute(
            "SELECT college_name, tpo_email FROM tpo_colleges WHERE college_code = ?",
            (clean_code,),
        ).fetchone()
        app_rows = conn.execute(
            """
            SELECT id, user_id, title, company, location, salary_text, match_percent, status, apply_link, posted_date, job_type, created_at
            FROM applications
            WHERE college_code = ?
            ORDER BY created_at DESC
            """,
            (clean_code,),
        ).fetchall()
        ws_rows = conn.execute(
            """
            SELECT id, college_code, title, target_skill, branch, scheduled_date, duration, venue, created_at
            FROM tpo_workshops
            WHERE college_code = ?
            ORDER BY created_at DESC
            """,
            (clean_code,),
        ).fetchall()

    college_name = col_row["college_name"] if col_row else f"Campus ({clean_code})"
    tpo_email = col_row["tpo_email"] if col_row else ""

    roster_raw = _load_affiliated_roster(clean_code)
    app_counts: Dict[str, int] = defaultdict(int)
    student_meta_by_uid: Dict[str, Tuple[str, str]] = {}
    for entry in roster_raw:
        for k in entry["lookup_keys"]:
            student_meta_by_uid[k] = (entry["name"], entry["branch"])

    for ar in app_rows:
        app_counts[ar["user_id"]] += 1

    norm_branch = branch.strip().upper()
    students_out: List[TpoStudentDetail] = []
    for entry in roster_raw:
        if norm_branch and norm_branch != "ALL" and entry["branch"].strip().upper() != norm_branch:
            continue
        score, _, missing = compute_match_and_gaps(top_skills, entry["skills"])
        cnt = sum(app_counts.get(k, 0) for k in entry["lookup_keys"])
        students_out.append(
            TpoStudentDetail(
                student_id=entry["student_id"],
                name=entry["name"],
                email=entry["email"],
                branch=entry["branch"],
                course=entry["course"],
                department=entry["department"],
                backlogs=entry["backlogs"],
                target_role=entry["target_role"],
                skills=entry["skills"],
                match_score=score,
                missing_skills=[m.skill for m in missing[:4]],
                readiness_tier=_readiness_tier(score),  # type: ignore[arg-type]
                applications_count=cnt,
                created_at=entry["created_at"],
            )
        )

    students_out.sort(key=lambda s: (-s.match_score, s.name.lower()))
    ready_cnt = sum(1 for s in students_out if s.readiness_tier == "ready")
    close_cnt = sum(1 for s in students_out if s.readiness_tier == "close")
    needs_cnt = sum(1 for s in students_out if s.readiness_tier == "needs_training")
    avg_score = round(sum(s.match_score for s in students_out) / len(students_out), 1) if students_out else 0.0

    apps_out: List[TpoApplicationDetail] = []
    for ar in app_rows:
        s_name, s_branch = student_meta_by_uid.get(ar["user_id"], (f"Student ({ar['user_id'][-6:].upper()})", "CSE"))
        if norm_branch and norm_branch != "ALL" and s_branch.strip().upper() != norm_branch:
            continue
        ar_keys = ar.keys()
        apps_out.append(
            TpoApplicationDetail(
                id=ar["id"],
                student_id=ar["user_id"],
                student_name=s_name,
                branch=s_branch,
                title=ar["title"],
                company=ar["company"],
                location=ar["location"],
                salary_text=ar["salary_text"],
                match_percent=float(ar["match_percent"]),
                status=ar["status"],
                apply_link=ar["apply_link"],
                posted_date=ar["posted_date"] if "posted_date" in ar_keys and ar["posted_date"] else ar["created_at"][:10],
                job_type=ar["job_type"] if "job_type" in ar_keys and ar["job_type"] else "Full-Time",
                created_at=ar["created_at"],
            )
        )

    workshops_out = [
        TpoWorkshopItem(
            id=w["id"],
            college_code=w["college_code"],
            title=w["title"],
            target_skill=w["target_skill"],
            branch=w["branch"],
            scheduled_date=w["scheduled_date"],
            duration=w["duration"],
            venue=w["venue"],
            created_at=w["created_at"],
        )
        for w in ws_rows
    ]

    return TpoWorkspaceResponse(
        college_code=clean_code,
        college_name=college_name,
        tpo_email=tpo_email,
        role=role,
        city=city,
        total_students=len(students_out),
        ready_count=ready_cnt,
        close_count=close_cnt,
        needs_training_count=needs_cnt,
        avg_match_score=avg_score,
        applications_count=len(apps_out),
        students=students_out,
        applications=apps_out,
        workshops=workshops_out,
    )


def add_tpo_students(college_code: str, students: List[TpoStudentInputItem]) -> int:
    """Add single or bulk-imported students to a specific college_code cohort."""
    init_db()
    clean_code = college_code.strip().upper()
    now = datetime.now(timezone.utc).isoformat()
    inserted = 0
    with get_connection() as conn:
        for item in students:
            sid = f"stu_{uuid.uuid4().hex[:12]}"
            norm_skills = normalize_skill_list(item.skills)
            clean_branch = item.branch.strip().upper() if len(item.branch.strip()) <= 6 else item.branch.strip()
            resolved_course, resolved_dept = infer_course_and_department(
                clean_branch or "CSE",
                item.course,
                item.department,
            )
            conn.execute(
                """
                INSERT INTO students
                (id, branch, target_role, skills, created_at, is_sample, college_code, student_name, email, course, department, backlogs)
                VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
                """,
                (
                    sid,
                    clean_branch or "CSE",
                    item.target_role.strip() or "Web Developer",
                    json.dumps(norm_skills, ensure_ascii=False),
                    now,
                    clean_code,
                    item.name.strip(),
                    item.email.strip().lower(),
                    resolved_course,
                    resolved_dept,
                    max(0, int(item.backlogs or 0)),
                ),
            )
            inserted += 1
    return inserted


def seed_tpo_demo_cohort(college_code: str, role: str = "Web Developer") -> int:
    """Populate a realistic batch of affiliated students and applications strictly for a TPO's college_code."""
    init_db()
    clean_code = college_code.strip().upper()
    now = datetime.now(timezone.utc).isoformat()
    demo_students = [
        ("Aarav Sharma", "aarav.sharma@campus.edu", "CSE", "Web Developer", ["HTML", "CSS", "JavaScript", "React", "TypeScript", "Next.js", "Node.js", "Tailwind CSS", "SQL", "REST API", "Git", "MongoDB"]),
        ("Ananya Verma", "ananya.verma@campus.edu", "CSE", "Web Developer", ["HTML", "CSS", "JavaScript", "React", "TypeScript", "Next.js", "Node.js", "MySQL", "Express.js", "SQL", "REST API", "Git", "Docker"]),
        ("Rohan Kulkarni", "rohan.k@campus.edu", "IT", "Software Engineer Intern", ["Python", "JavaScript", "React", "FastAPI", "Node.js", "SQL", "Docker", "REST API", "Git", "DSA", "AWS"]),
        ("Sneha Patel", "sneha.patel@campus.edu", "AI & DS", "Data Analyst", ["Python", "SQL", "Pandas", "Power BI", "Excel", "Statistics", "Tableau", "Git"]),
        ("Kabir Mehta", "kabir.mehta@campus.edu", "CSE", "Web Developer", ["HTML", "CSS", "JavaScript", "Git", "MySQL"]),
        ("Priya Nair", "priya.nair@campus.edu", "IT", "Web Developer", ["HTML", "CSS", "JavaScript", "React", "Node.js", "MongoDB"]),
        ("Vivaan Joshi", "vivaan.j@campus.edu", "ECE", "Software Engineer Intern", ["C++", "Python", "DSA", "SQL"]),
        ("Ishita Gupta", "ishita.g@campus.edu", "AI & DS", "Data Analyst", ["Python", "NumPy", "Pandas", "Matplotlib", "SQL", "Machine Learning"]),
        ("Devansh Tiwari", "devansh.t@campus.edu", "MCA", "Web Developer", ["Java", "HTML", "CSS", "SQL"]),
        ("Meera Krishnan", "meera.k@campus.edu", "CSE", "Web Developer", ["HTML", "CSS", "JavaScript", "React", "TypeScript", "Next.js", "Node.js", "MySQL", "REST API", "SQL", "Git", "Tailwind CSS"]),
    ]

    inserted = 0
    with get_connection() as conn:
        for idx, (name, email, branch, t_role, sks) in enumerate(demo_students, start=1):
            sid = f"demo_{clean_code.lower()}_{idx:02d}"
            exists = conn.execute("SELECT 1 FROM students WHERE id = ?", (sid,)).fetchone()
            if exists:
                continue
            norm_skills = normalize_skill_list(sks)
            resolved_course, resolved_dept = infer_course_and_department(branch)
            demo_backlogs = 1 if idx in (5, 7, 9) else (2 if idx == 6 else 0)
            conn.execute(
                """
                INSERT INTO students
                (id, branch, target_role, skills, created_at, is_sample, college_code, student_name, email, course, department, backlogs)
                VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
                """,
                (
                    sid,
                    branch,
                    t_role or role,
                    json.dumps(norm_skills, ensure_ascii=False),
                    now,
                    clean_code,
                    name,
                    email,
                    resolved_course,
                    resolved_dept,
                    demo_backlogs,
                ),
            )
            inserted += 1

        # Also add realistic sample job applications for top students if none exist yet for this college
        app_cnt = conn.execute(
            "SELECT COUNT(*) AS cnt FROM applications WHERE college_code = ?",
            (clean_code,),
        ).fetchone()
        if not app_cnt or int(app_cnt["cnt"]) == 0:
            demo_apps = [
                (f"demo_{clean_code.lower()}_01", "Frontend Developer (React/TS)", "TechNova Systems", "Jaipur, Rajasthan", "₹4.5L–₹6.5L/yr", 82.0),
                (f"demo_{clean_code.lower()}_02", "Full Stack Intern", "CloudPulse India", "Remote / Jaipur", "₹22,000/mo", 76.0),
                (f"demo_{clean_code.lower()}_03", "Backend Python Engineer", "FinStack Labs", "Bengaluru / Remote", "₹6.0L–₹8.0L/yr", 79.0),
                (f"demo_{clean_code.lower()}_04", "Junior Data Analyst", "MetricFlow Analytics", "Jaipur, Rajasthan", "₹4.2L/yr", 74.0),
            ]
            for j_idx, (sid, title, company, loc, sal, pct) in enumerate(demo_apps, start=1):
                aid = f"app_demo_{clean_code.lower()}_{j_idx:02d}"
                conn.execute(
                    """
                    INSERT OR IGNORE INTO applications
                    (id, user_id, job_id, title, company, location, apply_link, salary_text, match_percent, pitch_text, status, college_code, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'applied', ?, ?)
                    """,
                    (
                        aid,
                        sid,
                        f"job_demo_{j_idx}",
                        title,
                        company,
                        loc,
                        "https://www.linkedin.com/jobs/",
                        sal,
                        pct,
                        f"Confirmed campus drive application for {title} at {company}.",
                        clean_code,
                        now,
                    ),
                )
    return inserted


def schedule_tpo_workshop(
    college_code: str,
    title: str,
    target_skill: str,
    branch: str,
    scheduled_date: str,
    duration: str,
    venue: str,
) -> TpoWorkshopItem:
    init_db()
    clean_code = college_code.strip().upper()
    wid = f"ws_{uuid.uuid4().hex[:10]}"
    now = datetime.now(timezone.utc).isoformat()
    date_val = scheduled_date.strip() or datetime.now(timezone.utc).strftime("%Y-%m-%d")

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO tpo_workshops (id, college_code, title, target_skill, branch, scheduled_date, duration, venue, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (wid, clean_code, title.strip(), target_skill.strip(), branch.strip() or "ALL", date_val, duration.strip(), venue.strip(), now),
        )

    return TpoWorkshopItem(
        id=wid,
        college_code=clean_code,
        title=title.strip(),
        target_skill=target_skill.strip(),
        branch=branch.strip() or "ALL",
        scheduled_date=date_val,
        duration=duration.strip(),
        venue=venue.strip(),
        created_at=now,
    )


def list_tpo_workshops(college_code: str) -> List[TpoWorkshopItem]:
    init_db()
    clean_code = college_code.strip().upper()
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, college_code, title, target_skill, branch, scheduled_date, duration, venue, created_at
            FROM tpo_workshops
            WHERE college_code = ?
            ORDER BY created_at DESC
            """,
            (clean_code,),
        ).fetchall()
    return [
        TpoWorkshopItem(
            id=w["id"],
            college_code=w["college_code"],
            title=w["title"],
            target_skill=w["target_skill"],
            branch=w["branch"],
            scheduled_date=w["scheduled_date"],
            duration=w["duration"],
            venue=w["venue"],
            created_at=w["created_at"],
        )
        for w in rows
    ]


def delete_tpo_workshop(workshop_id: str, college_code: str) -> bool:
    init_db()
    clean_code = college_code.strip().upper()
    with get_connection() as conn:
        cur = conn.execute(
            "DELETE FROM tpo_workshops WHERE id = ? AND college_code = ?",
            (workshop_id.strip(), clean_code),
        )
        return cur.rowcount > 0


def update_student_college_link(user_id: str, college_code: Optional[str]) -> Optional[str]:
    """Allow an authenticated student to link or unlink a college_code at any time."""
    init_db()
    clean_code = college_code.strip().upper() if college_code and college_code.strip() else None
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        prof = conn.execute(
            "SELECT * FROM user_profiles WHERE user_id = ?",
            (user_id,),
        ).fetchone()
        if not prof:
            return None
        conn.execute(
            "UPDATE user_profiles SET college_code = ? WHERE user_id = ?",
            (clean_code, user_id),
        )
        stu_id = f"stu_{user_id[:12]}"
        if clean_code:
            p_keys = prof.keys()
            br = prof["branch"] or "CSE"
            crs, dept = infer_course_and_department(
                br,
                prof["course"] if "course" in p_keys else "",
                prof["department"] if "department" in p_keys else "",
            )
            bl = int(prof["backlogs"] or 0) if "backlogs" in p_keys else 0
            conn.execute(
                """
                INSERT INTO students
                (id, branch, target_role, skills, created_at, is_sample, college_code, student_name, email, course, department, backlogs)
                VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    college_code = excluded.college_code,
                    student_name = excluded.student_name,
                    email = excluded.email,
                    course = excluded.course,
                    department = excluded.department,
                    backlogs = excluded.backlogs
                """,
                (
                    stu_id,
                    br,
                    prof["target_role"] or "Web Developer",
                    prof["skills_json"] or "[]",
                    now,
                    clean_code,
                    prof["full_name"] or "",
                    prof["email"] or "",
                    crs,
                    dept,
                    bl,
                ),
            )
            conn.execute(
                "UPDATE applications SET college_code = ? WHERE user_id = ?",
                (clean_code, user_id),
            )
        else:
            conn.execute("DELETE FROM students WHERE id = ?", (stu_id,))
            conn.execute(
                "UPDATE applications SET college_code = NULL WHERE user_id = ?",
                (user_id,),
            )
    return clean_code
