from datetime import datetime, timezone
import hashlib
import json
import uuid
from typing import Any, Dict, List, Optional, Tuple
import httpx

from app.cache import get_connection, init_db
from app.config import settings
from app.models import (
    ApplicationRecord,
    ApplyRequest,
    SmartAlertItem,
    SmartAlertsRequest,
    SmartAlertsResponse,
    TpoRegisterResponse,
    UserProfileResponse,
)
from app.services.skills import normalize_skill_list


async def verify_supabase_token(access_token: str) -> Optional[Dict[str, Any]]:
    """Validate a Supabase Auth JWT against Supabase /auth/v1/user if configured."""
    url = (settings.supabase_url or "").strip().rstrip("/")
    key = (settings.supabase_anon_key or settings.supabase_key or "").strip()
    if not url or not key or not access_token.strip():
        return None
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{url}/auth/v1/user",
                headers={"apikey": key, "Authorization": f"Bearer {access_token.strip()}"},
            )
            if resp.status_code == 200:
                data = resp.json()
                if isinstance(data, dict) and data.get("id"):
                    return data
    except Exception:
        return None
    return None


def _compute_days_inactive(prev_iso: Optional[str]) -> int:
    if not prev_iso:
        return 0
    try:
        prev = datetime.fromisoformat(prev_iso.replace("Z", "+00:00"))
        delta = datetime.now(timezone.utc) - prev
        return max(0, delta.days)
    except Exception:
        return 0


def _stable_user_id(email: str, role: str) -> str:
    digest = hashlib.sha1(f"{role}:{email.strip().lower()}".encode("utf-8")).hexdigest()[:16]
    return f"usr_{digest}"


def upsert_user_profile(
    user_id: Optional[str],
    email: str,
    full_name: str,
    role: str,
    college_code: Optional[str],
    college_name: Optional[str],
    target_role: str,
    city: str,
    branch: str,
    skills: List[str],
    desktop_alerts: Optional[bool] = None,
    auth_mode: str = "local",
) -> UserProfileResponse:
    """Create or update a student/TPO profile cleanly while keeping normal users unaffiliated."""
    init_db()
    clean_email = email.strip().lower()
    resolved_role = "tpo" if role == "tpo" else "student"
    uid = (user_id or "").strip() or _stable_user_id(clean_email, resolved_role)
    clean_code = college_code.strip().upper() if college_code and college_code.strip() else None
    clean_cname = college_name.strip() if college_name and college_name.strip() else None
    norm_skills = normalize_skill_list(skills)
    now = datetime.now(timezone.utc).isoformat()

    with get_connection() as conn:
        existing = conn.execute(
            "SELECT * FROM user_profiles WHERE user_id = ?",
            (uid,),
        ).fetchone()
        days_inactive = _compute_days_inactive(existing["last_active_at"]) if existing else 0
        alerts_flag = (
            (1 if desktop_alerts else 0)
            if desktop_alerts is not None
            else (int(existing["desktop_alerts"]) if existing else 0)
        )
        final_name = full_name.strip() or (existing["full_name"] if existing else clean_email.split("@")[0].title())
        final_skills = norm_skills if norm_skills else (json.loads(existing["skills_json"]) if existing else [])

        if resolved_role == "tpo" and clean_code:
            conn.execute(
                """
                INSERT INTO tpo_colleges (college_code, college_name, tpo_email, created_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(college_code) DO UPDATE SET
                    college_name = excluded.college_name,
                    tpo_email = excluded.tpo_email
                """,
                (clean_code, clean_cname or f"Campus ({clean_code})", clean_email, now),
            )

        if existing:
            conn.execute(
                """
                UPDATE user_profiles
                SET email = ?, full_name = ?, role = ?, college_code = ?, college_name = ?,
                    target_role = ?, city = ?, branch = ?, skills_json = ?,
                    desktop_alerts = ?, last_active_at = ?
                WHERE user_id = ?
                """,
                (
                    clean_email,
                    final_name,
                    resolved_role,
                    clean_code,
                    clean_cname,
                    target_role,
                    city,
                    branch,
                    json.dumps(final_skills, ensure_ascii=False),
                    alerts_flag,
                    now,
                    uid,
                ),
            )
            created_at = existing["created_at"]
        else:
            conn.execute(
                """
                INSERT INTO user_profiles
                (user_id, email, full_name, role, college_code, college_name, target_role, city, branch,
                 skills_json, desktop_alerts, last_active_at, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    uid,
                    clean_email,
                    final_name,
                    resolved_role,
                    clean_code,
                    clean_cname,
                    target_role,
                    city,
                    branch,
                    json.dumps(final_skills, ensure_ascii=False),
                    alerts_flag,
                    now,
                    now,
                ),
            )
            created_at = now

        # Also sync affiliated student skill snapshot to students table ONLY when college_code is set
        if resolved_role == "student" and clean_code and final_skills:
            stu_id = f"stu_{uid[:12]}"
            conn.execute(
                """
                INSERT INTO students (id, branch, target_role, skills, created_at, is_sample, college_code)
                VALUES (?, ?, ?, ?, ?, 0, ?)
                ON CONFLICT(id) DO UPDATE SET
                    branch = excluded.branch,
                    target_role = excluded.target_role,
                    skills = excluded.skills,
                    college_code = excluded.college_code
                """,
                (stu_id, branch, target_role, json.dumps(final_skills, ensure_ascii=False), now, clean_code),
            )

    return UserProfileResponse(
        user_id=uid,
        email=clean_email,
        full_name=final_name,
        role=resolved_role,  # type: ignore[arg-type]
        college_code=clean_code,
        college_name=clean_cname,
        target_role=target_role,
        city=city,
        branch=branch,
        skills=final_skills,
        desktop_alerts=bool(alerts_flag),
        days_inactive=days_inactive,
        is_inactive=days_inactive >= 3,
        auth_mode=auth_mode,  # type: ignore[arg-type]
        created_at=created_at,
    )


def register_tpo_college(college_code: str, college_name: str, tpo_email: str) -> TpoRegisterResponse:
    init_db()
    clean_code = college_code.strip().upper()
    clean_name = college_name.strip() or f"Campus ({clean_code})"
    clean_email = tpo_email.strip().lower()
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO tpo_colleges (college_code, college_name, tpo_email, created_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(college_code) DO UPDATE SET
                college_name = excluded.college_name,
                tpo_email = excluded.tpo_email
            """,
            (clean_code, clean_name, clean_email, now),
        )
        cnt_row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM students WHERE is_sample = 0 AND college_code = ?",
            (clean_code,),
        ).fetchone()
    return TpoRegisterResponse(
        college_code=clean_code,
        college_name=clean_name,
        tpo_email=clean_email,
        affiliated_students=int(cnt_row["cnt"]) if cnt_row else 0,
    )


def _generate_tailored_pitch(req: ApplyRequest) -> str:
    matched = ", ".join(req.matched_skills[:5]) if req.matched_skills else "core web and software engineering fundamentals"
    name = req.student_name.strip() or "Candidate"
    branch_part = f" ({req.branch} student)" if req.branch else ""
    gap_note = (
        f" I am also actively building hands-on depth in {', '.join(req.missing_skills[:2])}."
        if req.missing_skills
        else ""
    )
    return (
        f"Hi {req.company} Hiring Team,\n\n"
        f"I am applying for the {req.title} opportunity ({req.location or 'India'}). "
        f"As a {name}{branch_part}, my hands-on stack matches {req.match_percent:.0f}% of your listed skills—"
        f"specifically {matched}.{gap_note}\n\n"
        f"I would love to contribute from day one and share my project links. Thank you for considering my application!"
    )


def record_guided_application(req: ApplyRequest) -> ApplicationRecord:
    """Create a tailored pitch and log a student's confirmed application."""
    init_db()
    app_id = f"app_{uuid.uuid4().hex[:12]}"
    now = datetime.now(timezone.utc).isoformat()
    pitch = _generate_tailored_pitch(req)
    clean_code: Optional[str] = None

    with get_connection() as conn:
        prof = conn.execute(
            "SELECT college_code FROM user_profiles WHERE user_id = ?",
            (req.user_id,),
        ).fetchone()
        if prof and prof["college_code"]:
            clean_code = prof["college_code"]
        elif req.college_code and req.college_code.strip():
            clean_code = req.college_code.strip().upper()

        conn.execute(
            """
            INSERT INTO applications
            (id, user_id, job_id, title, company, location, apply_link, salary_text,
             match_percent, pitch_text, status, college_code, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                app_id,
                req.user_id,
                req.job_id,
                req.title,
                req.company,
                req.location,
                req.apply_link,
                req.salary_text,
                req.match_percent,
                pitch,
                "applied",
                clean_code,
                now,
            ),
        )

    return ApplicationRecord(
        id=app_id,
        user_id=req.user_id,
        job_id=req.job_id,
        title=req.title,
        company=req.company,
        location=req.location,
        apply_link=req.apply_link,
        salary_text=req.salary_text,
        match_percent=req.match_percent,
        pitch_text=pitch,
        status="applied",
        college_code=clean_code,
        created_at=now,
    )


def list_user_applications(user_id: str) -> List[ApplicationRecord]:
    init_db()
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM applications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50",
            (user_id,),
        ).fetchall()
    return [
        ApplicationRecord(
            id=r["id"],
            user_id=r["user_id"],
            job_id=r["job_id"],
            title=r["title"],
            company=r["company"],
            location=r["location"],
            apply_link=r["apply_link"],
            salary_text=r["salary_text"],
            match_percent=float(r["match_percent"]),
            pitch_text=r["pitch_text"],
            status=r["status"],
            college_code=r["college_code"],
            created_at=r["created_at"],
        )
        for r in rows
    ]


def evaluate_smart_alerts(
    req: SmartAlertsRequest,
    eligible_jobs: List[Dict[str, Any]],
    trending_missing: List[str],
) -> SmartAlertsResponse:
    """Evaluate 3-branch Smart Alerts: Eligible (Confirm & Apply), Skill Reminder, and Inactivity."""
    alerts: List[SmartAlertItem] = []

    # Branch 1: Eligible jobs (>= 70% match)
    if eligible_jobs:
        top = eligible_jobs[0]
        alerts.append(
            SmartAlertItem(
                id=f"elig_{top['job_id']}",
                branch="eligible",
                title=f"You qualify for {len(eligible_jobs)} live role(s)!",
                message=(
                    f"{top['title']} at {top['company']} matches {top['match_percent']}% of your skills. "
                    f"Click OK to confirm and apply with a tailored pitch."
                ),
                cta_label="OK, Confirm & Apply",
                job_id=top["job_id"],
                job_title=top["title"],
                company=top["company"],
                location=top.get("location") or req.city,
                apply_link=top.get("apply_link"),
                salary_text=top.get("salary_text"),
                match_percent=top["match_percent"],
                matched_skills=top.get("matched_skills", []),
                missing_skills=top.get("missing_skills", []),
            )
        )

    # Branch 2: Not eligible yet -> Remind to learn trending market skills
    if req.match_score < 70.0 and trending_missing:
        top_gaps = trending_missing[:3]
        alerts.append(
            SmartAlertItem(
                id="skill_rem_top",
                branch="skill_reminder",
                title="Learn trending skills to unlock 70%+ jobs",
                message=(
                    f"Your current readiness for {req.role} is {req.match_score}%. "
                    f"Learn {', '.join(top_gaps)} next—those are the highest-demand skills employers ask for."
                ),
                cta_label="Learn in 30-Day Plan",
                recommended_skills=top_gaps,
            )
        )

    # Branch 3: Inactive reminder
    days_inactive = req.days_inactive
    if req.user_id:
        with get_connection() as conn:
            row = conn.execute(
                "SELECT last_active_at FROM user_profiles WHERE user_id = ?",
                (req.user_id,),
            ).fetchone()
            if row:
                days_inactive = max(days_inactive, _compute_days_inactive(row["last_active_at"]))

    if req.simulate_inactive or days_inactive >= 3 or (not req.skills):
        alerts.append(
            SmartAlertItem(
                id="inactivity_nudge",
                branch="inactivity",
                title="Learned something new recently?",
                message=(
                    "Update your profile with newly learned skills to boost your match score, "
                    "or continue your 30-day learning program & curated video lessons."
                ),
                cta_label="Add New Skills",
                recommended_skills=trending_missing[:3],
            )
        )

    return SmartAlertsResponse(
        eligible_count=len(eligible_jobs),
        alerts=alerts,
    )
