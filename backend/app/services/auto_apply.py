import asyncio
from datetime import datetime, timezone
import json
import re
import uuid
from typing import Any, Dict, List, Optional, Tuple
import httpx

from app.cache import get_connection, get_latest_postings_cache, get_postings_cache, init_db, make_query_key
from app.config import settings
from app.models import (
    ApplyRequest,
    ApproveAutoApplyRequest,
    ApproveAutoApplyResponse,
    AutoApplyQueueItem,
    AutomationStatusResponse,
    AutomationVaultRequest,
    NormalizedPosting,
    PrefilledFormPacket,
    SheetSyncRequest,
    UserProfileResponse,
)
from app.services.auth_alerts import _compute_days_inactive, infer_job_type, record_guided_application
from app.services.campus import infer_course_and_department
from app.services.jobs import fetch_postings_for_role
from app.services.llm import extract_skills_for_postings
from app.services.recommend import find_matching_jobs_for_postings
from app.services.scoring import compute_post_skill_unlocks, compute_skill_demand
from app.services.sheets import auto_sync_student_sheet_if_connected, auto_sync_tpo_sheet_for_college, sync_sheets_for_user
from app.services.skills import normalize_skill_list


def _row_to_user_profile(row: Any) -> UserProfileResponse:
    keys = row.keys()
    days_inactive = _compute_days_inactive(row["last_active_at"])
    return UserProfileResponse(
        user_id=row["user_id"],
        email=row["email"],
        full_name=row["full_name"] or "",
        role=row["role"] if row["role"] == "tpo" else "student",
        college_code=row["college_code"],
        college_name=row["college_name"],
        target_role=row["target_role"] or "Web Developer",
        city=row["city"] or "Jaipur",
        branch=row["branch"] or "CSE",
        skills=normalize_skill_list(json.loads(row["skills_json"] or "[]")),
        desktop_alerts=bool(row["desktop_alerts"]),
        phone=(row["phone"] or "") if "phone" in keys else "",
        linkedin_url=(row["linkedin_url"] or "") if "linkedin_url" in keys else "",
        github_url=(row["github_url"] or "") if "github_url" in keys else "",
        portfolio_url=(row["portfolio_url"] or "") if "portfolio_url" in keys else "",
        cgpa=(row["cgpa"] or "") if "cgpa" in keys else "",
        grad_year=(row["grad_year"] or "") if "grad_year" in keys else "",
        resume_summary=(row["resume_summary"] or "") if "resume_summary" in keys else "",
        auto_watch_enabled=bool(row["auto_watch_enabled"]) if "auto_watch_enabled" in keys else False,
        last_watch_run=row["last_watch_run"] if "last_watch_run" in keys else None,
        course=(row["course"] or "B.Tech") if "course" in keys else "B.Tech",
        department=(row["department"] or "") if "department" in keys else "",
        backlogs=int(row["backlogs"] or 0) if "backlogs" in keys else 0,
        days_inactive=days_inactive,
        is_inactive=days_inactive >= 3,
        auth_mode="local",
        created_at=row["created_at"],
    )


def save_automation_vault(req: AutomationVaultRequest) -> Optional[UserProfileResponse]:
    """Persist student's one-time form + resume data and enable auto-watch notifications."""
    init_db()
    now = datetime.now(timezone.utc).isoformat()
    norm_skills = normalize_skill_list(req.skills)
    resolved_course, resolved_dept = infer_course_and_department(
        req.branch,
        req.course,
        req.department,
    )
    clean_backlogs = max(0, int(req.backlogs or 0))

    with get_connection() as conn:
        row = conn.execute("SELECT * FROM user_profiles WHERE user_id = ?", (req.user_id,)).fetchone()
        if not row:
            # Create profile smoothly if user triggered vault directly
            clean_email = (req.email or f"{req.user_id}@skillgap.campus").strip().lower()
            clean_name = (req.full_name or clean_email.split("@")[0].title()).strip()
            conn.execute(
                """
                INSERT INTO user_profiles
                (user_id, email, full_name, role, target_role, city, branch, skills_json,
                 desktop_alerts, phone, linkedin_url, github_url, portfolio_url, cgpa, grad_year,
                 resume_summary, auto_watch_enabled, course, department, backlogs, last_active_at, created_at)
                VALUES (?, ?, ?, 'student', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    req.user_id,
                    clean_email,
                    clean_name,
                    req.target_role,
                    req.city,
                    req.branch,
                    json.dumps(norm_skills, ensure_ascii=False),
                    1 if req.desktop_alerts else 0,
                    req.phone.strip(),
                    req.linkedin_url.strip(),
                    req.github_url.strip(),
                    req.portfolio_url.strip(),
                    req.cgpa.strip(),
                    req.grad_year.strip(),
                    req.resume_summary.strip()[:1200],
                    1 if req.auto_watch_enabled else 0,
                    resolved_course,
                    resolved_dept,
                    clean_backlogs,
                    now,
                    now,
                ),
            )
        else:
            final_skills = norm_skills if norm_skills else json.loads(row["skills_json"] or "[]")
            conn.execute(
                """
                UPDATE user_profiles
                SET full_name = ?,
                    email = COALESCE(NULLIF(?, ''), email),
                    target_role = ?,
                    city = ?,
                    branch = ?,
                    skills_json = ?,
                    desktop_alerts = ?,
                    phone = ?,
                    linkedin_url = ?,
                    github_url = ?,
                    portfolio_url = ?,
                    cgpa = ?,
                    grad_year = ?,
                    resume_summary = ?,
                    auto_watch_enabled = ?,
                    course = ?,
                    department = ?,
                    backlogs = ?,
                    last_active_at = ?
                WHERE user_id = ?
                """,
                (
                    (req.full_name.strip() or row["full_name"]),
                    req.email.strip().lower(),
                    req.target_role,
                    req.city,
                    req.branch,
                    json.dumps(final_skills, ensure_ascii=False),
                    1 if req.desktop_alerts else 0,
                    req.phone.strip(),
                    req.linkedin_url.strip(),
                    req.github_url.strip(),
                    req.portfolio_url.strip(),
                    req.cgpa.strip(),
                    req.grad_year.strip(),
                    (req.resume_summary.strip() or (row["resume_summary"] or ""))[:1200],
                    1 if req.auto_watch_enabled else 0,
                    resolved_course,
                    resolved_dept,
                    clean_backlogs,
                    now,
                    req.user_id,
                ),
            )

            # Sync affiliated student roster skills cleanly ONLY if college_code is set
            if row["college_code"] and row["role"] == "student":
                stu_id = f"stu_{req.user_id[:12]}"
                conn.execute(
                    """
                    UPDATE students
                    SET branch = ?, target_role = ?, skills = ?, student_name = ?, email = ?,
                        course = ?, department = ?, backlogs = ?
                    WHERE id = ?
                    """,
                    (
                        req.branch,
                        req.target_role,
                        json.dumps(final_skills, ensure_ascii=False),
                        (req.full_name.strip() or row["full_name"]),
                        (req.email.strip().lower() or row["email"]),
                        resolved_course,
                        resolved_dept,
                        clean_backlogs,
                        stu_id,
                    ),
                )

        updated = conn.execute("SELECT * FROM user_profiles WHERE user_id = ?", (req.user_id,)).fetchone()
    return _row_to_user_profile(updated) if updated else None


async def _llm_fill_answers(
    profile: UserProfileResponse,
    title: str,
    company: str,
    location: str,
    matched_skills: List[str],
    missing_skills: List[str],
    match_percent: float,
) -> Tuple[str, str, str, str]:
    """Use OpenAI / Gemini when configured (else smart template) to fill Why Fit, Project Highlight, Cover Letter."""
    matched_str = ", ".join(matched_skills[:6]) or ", ".join(profile.skills[:5]) or "core software engineering"
    resume_ctx = profile.resume_summary[:400] if profile.resume_summary else f"{profile.branch} engineering candidate"

    prompt = (
        "You are filling an internship/job application form on behalf of a candidate. "
        "Return strict JSON with keys: why_fit_answer, project_highlight_answer, cover_letter.\n"
        f"Candidate: {profile.full_name}, Branch: {profile.branch}, CGPA: {profile.cgpa or 'N/A'}, "
        f"Skills: {profile.skills[:10]}, Resume summary: {resume_ctx}.\n"
        f"Job: {title} at {company} ({location}), Match: {match_percent}%, Matched Skills: {matched_str}, Missing: {missing_skills[:2]}.\n"
        "Keep each answer concise (2-3 sentences), specific, and truthful (never invent employers/experience)."
    )

    # 1. Try OpenAI gpt-4o-mini if configured
    if settings.openai_api_key.strip():
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                r = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.openai_api_key.strip()}", "Content-Type": "application/json"},
                    json={
                        "model": "gpt-4o-mini",
                        "temperature": 0.25,
                        "response_format": {"type": "json_object"},
                        "messages": [{"role": "user", "content": prompt}],
                    },
                )
                if r.status_code == 200:
                    raw_txt = (r.json().get("choices") or [{}])[0].get("message", {}).get("content", "")
                    obj = json.loads(raw_txt)
                    if obj.get("why_fit_answer") and obj.get("cover_letter"):
                        return (
                            str(obj["why_fit_answer"]).strip(),
                            str(obj.get("project_highlight_answer") or f"Built projects using {matched_str}.").strip(),
                            str(obj["cover_letter"]).strip(),
                            "openai",
                        )
        except Exception:
            pass

    # 2. Try Gemini if configured
    if settings.gemini_api_key.strip():
        try:
            model = settings.gemini_model.strip() or "gemini-2.5-flash"
            async with httpx.AsyncClient(timeout=12.0) as client:
                r = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                    params={"key": settings.gemini_api_key.strip()},
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": 0.25, "responseMimeType": "application/json"},
                    },
                )
                if r.status_code == 200:
                    cands = r.json().get("candidates") or []
                    parts = (cands[0].get("content") or {}).get("parts") or [] if cands else []
                    raw_txt = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
                    obj = json.loads(raw_txt)
                    if obj.get("why_fit_answer") and obj.get("cover_letter"):
                        return (
                            str(obj["why_fit_answer"]).strip(),
                            str(obj.get("project_highlight_answer") or f"Built projects using {matched_str}.").strip(),
                            str(obj["cover_letter"]).strip(),
                            "gemini",
                        )
        except Exception:
            pass

    # 3. Deterministic Resume-Grounded Pre-Fill Engine
    name = profile.full_name or profile.email.split("@")[0].title()
    why_fit = (
        f"I match {match_percent:.0f}% of the required stack for {title} at {company}, with practical experience in {matched_str}. "
        f"As a {profile.branch} student" + (f" (CGPA {profile.cgpa})" if profile.cgpa else "") + ", I can contribute from day one."
    )
    proj_hl = (
        f"Applied {matched_str} in hands-on academic & personal builds"
        + (f" ({profile.github_url})" if profile.github_url else "")
        + (f". Resume highlights: {profile.resume_summary[:180]}..." if profile.resume_summary else ".")
    )
    gap_note = f" I am also actively building depth in {', '.join(missing_skills[:2])}." if missing_skills else ""
    cover = (
        f"Dear {company} Hiring Team,\n\n"
        f"I am excited to apply for the {title} role ({location or profile.city}). My core strengths in {matched_str} "
        f"align strongly ({match_percent:.0f}% skill match) with your requirements.{gap_note}\n\n"
        f"{'GitHub: ' + profile.github_url + ' | ' if profile.github_url else ''}"
        f"{'LinkedIn: ' + profile.linkedin_url if profile.linkedin_url else ''}\n"
        f"Best regards,\n{name}\n{profile.email}{(' · ' + profile.phone) if profile.phone else ''}"
    ).strip()
    return why_fit, proj_hl, cover, "smart_template"


def _row_to_queue_item(r: Any) -> AutoApplyQueueItem:
    pf = PrefilledFormPacket(**json.loads(r["prefilled_form_json"]))
    r_keys = r.keys()
    return AutoApplyQueueItem(
        id=r["id"],
        user_id=r["user_id"],
        job_id=r["job_id"],
        title=r["title"],
        company=r["company"],
        location=r["location"] or "",
        apply_link=r["apply_link"],
        salary_text=r["salary_text"],
        source=r["source"] or "google_jobs",
        posted_date=(r["posted_date"] if "posted_date" in r_keys and r["posted_date"] else r["created_at"][:10]),
        job_type=(r["job_type"] if "job_type" in r_keys and r["job_type"] else infer_job_type(r["title"])),
        match_percent=float(r["match_percent"]),
        matched_skills=json.loads(r["matched_skills_json"] or "[]"),
        missing_skills=json.loads(r["missing_skills_json"] or "[]"),
        prefilled_form=pf,
        pitch_text=r["pitch_text"] or "",
        llm_mode=r["llm_mode"] if r["llm_mode"] in ("openai", "gemini", "smart_template") else "smart_template",
        status=r["status"] if r["status"] in ("pending_approval", "submitted", "dismissed") else "pending_approval",
        dispatch_note=r["dispatch_note"] or "",
        created_at=r["created_at"],
        updated_at=r["updated_at"],
    )


async def run_automation_watch_for_user(
    user_id: str,
    role_override: Optional[str] = None,
    city_override: Optional[str] = None,
    skills_override: Optional[List[str]] = None,
    force_refresh: bool = False,
) -> AutomationStatusResponse:
    """Scan relevant live jobs for user, LLM pre-fill ready forms, and surface upskill & inactivity alerts."""
    init_db()
    with get_connection() as conn:
        prof_row = conn.execute("SELECT * FROM user_profiles WHERE user_id = ?", (user_id,)).fetchone()
    if not prof_row:
        return AutomationStatusResponse(
            user_id=user_id,
            scan_note="Sign in and save your Resume Vault once to enable Auto-Apply & Alerts.",
        )

    profile = _row_to_user_profile(prof_row)
    role = (role_override or profile.target_role or "Web Developer").strip()
    city = (city_override or profile.city or "Jaipur").strip()
    skills = normalize_skill_list(skills_override) if skills_override else profile.skills

    # Load cached live postings or fetch live if forced / missing
    postings: List[NormalizedPosting] = []
    cached = get_postings_cache(make_query_key(role, city)) or get_latest_postings_cache(role, city)
    if not force_refresh and isinstance(cached, dict) and isinstance(cached.get("postings"), list) and cached["postings"]:
        postings = [NormalizedPosting(**p) for p in cached["postings"]]
    else:
        try:
            postings, _ = await fetch_postings_for_role(role=role, city=city, target_count=45, force_refresh=force_refresh)
        except Exception:
            if isinstance(cached, dict) and isinstance(cached.get("postings"), list):
                postings = [NormalizedPosting(**p) for p in cached["postings"]]

    new_queued = 0
    upskill_opps = []
    upskill_targets: List[str] = []

    if postings and skills:
        extractions, _, _ = await extract_skills_for_postings(postings)
        demand = compute_skill_demand(postings, extractions)
        matches = find_matching_jobs_for_postings(postings, extractions, skills, limit=15)
        upskill_targets, _, upskill_opps = compute_post_skill_unlocks(
            postings, extractions, demand, skills, limit=4
        )

        # Skip jobs already applied to OR already queued
        with get_connection() as conn:
            applied_ids = {r["job_id"] for r in conn.execute("SELECT job_id FROM applications WHERE user_id = ?", (user_id,)).fetchall()}
            queued_ids = {r["job_id"] for r in conn.execute("SELECT job_id FROM auto_apply_queue WHERE user_id = ?", (user_id,)).fetchall()}

        # Pre-fill forms via LLM for strong relevant matches (>= 65% match, or top 2 best if >= 50%)
        eligible_candidates = [m for m in matches if m.job_id not in applied_ids and m.job_id not in queued_ids and m.job_match_percent >= 65.0]
        if not eligible_candidates:
            eligible_candidates = [m for m in matches if m.job_id not in applied_ids and m.job_id not in queued_ids and m.job_match_percent >= 50.0][:2]

        now = datetime.now(timezone.utc).isoformat()
        batch = eligible_candidates[:3]
        if batch:
            llm_results = await asyncio.gather(
                *[
                    _llm_fill_answers(
                        profile=profile,
                        title=m.title,
                        company=m.company,
                        location=m.location or city,
                        matched_skills=m.matched_skills,
                        missing_skills=m.missing_skills,
                        match_percent=m.job_match_percent,
                    )
                    for m in batch
                ]
            )
            for m, (why_fit, proj_hl, cover, llm_mode) in zip(batch, llm_results):
                packet = PrefilledFormPacket(
                    candidate_name=profile.full_name or profile.email.split("@")[0].title(),
                    email=profile.email,
                    phone=profile.phone,
                    location=profile.city,
                    college_and_branch=f"{profile.college_name or profile.college_code or 'Independent'} · {profile.branch}",
                    cgpa=profile.cgpa,
                    graduation_year=profile.grad_year,
                    linkedin_url=profile.linkedin_url,
                    github_url=profile.github_url,
                    portfolio_url=profile.portfolio_url,
                    skills_summary=", ".join(profile.skills[:12]),
                    why_fit_answer=why_fit,
                    project_highlight_answer=proj_hl,
                    cover_letter=cover,
                )
                qid = f"aq_{uuid.uuid4().hex[:10]}"
                q_posted = (m.posted_date or "").strip() or now[:10]
                q_jtype = infer_job_type(m.title, m.employment_type)
                with get_connection() as conn:
                    conn.execute(
                        """
                        INSERT OR IGNORE INTO auto_apply_queue
                        (id, user_id, job_id, title, company, location, apply_link, salary_text, source,
                         posted_date, job_type, match_percent, matched_skills_json, missing_skills_json, prefilled_form_json,
                         pitch_text, llm_mode, status, dispatch_note, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_approval', '', ?, ?)
                        """,
                        (
                            qid,
                            user_id,
                            m.job_id,
                            m.title,
                            m.company,
                            m.location or city,
                            m.apply_link,
                            m.salary_text,
                            m.source,
                            q_posted,
                            q_jtype,
                            m.job_match_percent,
                            json.dumps(m.matched_skills, ensure_ascii=False),
                            json.dumps(m.missing_skills, ensure_ascii=False),
                            packet.model_dump_json(),
                            cover,
                            llm_mode,
                            now,
                            now,
                        ),
                    )
                    new_queued += 1

    if new_queued > 0:
        asyncio.create_task(
            auto_sync_student_sheet_if_connected(
                user_id=user_id,
                role=role,
                city=city,
                skills=skills,
                unlock_opportunities=upskill_opps,
            )
        )

    now_watch = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute("UPDATE user_profiles SET last_watch_run = ? WHERE user_id = ?", (now_watch, user_id))
        q_rows = conn.execute(
            """
            SELECT * FROM auto_apply_queue
            WHERE user_id = ? AND status != 'dismissed'
            ORDER BY CASE WHEN status = 'pending_approval' THEN 0 ELSE 1 END, match_percent DESC, created_at DESC
            LIMIT 20
            """,
            (user_id,),
        ).fetchall()

    queued_items = [_row_to_queue_item(r) for r in q_rows]
    pending_cnt = sum(1 for q in queued_items if q.status == "pending_approval")
    submitted_cnt = sum(1 for q in queued_items if q.status == "submitted")

    inactivity_msg: Optional[str] = None
    if profile.days_inactive >= 3:
        inactivity_msg = (
            f"You haven't checked in for {profile.days_inactive} days! "
            + (
                f"Learn {', '.join(upskill_targets[:2])} to unlock {len(upskill_opps)} high-match roles."
                if upskill_targets
                else f"{pending_cnt} relevant job(s) are pre-filled and waiting for your OK."
            )
        )
    elif upskill_targets and upskill_opps:
        inactivity_msg = (
            f"Learn {', '.join(upskill_targets[:2])} to become {upskill_opps[0].after_learning_match_percent:.0f}% eligible for {len(upskill_opps)} additional roles!"
        )

    vault_ready = bool(profile.full_name and profile.email and (profile.skills or profile.resume_summary))
    note = (
        f"Prepared {new_queued} new pre-filled application(s)."
        if new_queued
        else (
            f"{pending_cnt} pre-filled job(s) awaiting your OK / Allow."
            if pending_cnt
            else "No new ≥50% matching jobs queued yet—update your Resume Vault or check upskill suggestions."
        )
    )

    return AutomationStatusResponse(
        user_id=user_id,
        auto_watch_enabled=profile.auto_watch_enabled,
        desktop_alerts=profile.desktop_alerts,
        vault_ready=vault_ready,
        last_watch_run=now_watch,
        pending_count=pending_cnt,
        submitted_count=submitted_cnt,
        queued_jobs=queued_items,
        upskill_recommendations=upskill_opps,
        upskill_skills_to_learn=upskill_targets[:3],
        days_inactive=profile.days_inactive,
        inactivity_message=inactivity_msg,
        scan_note=note,
    )


async def approve_or_dismiss_queued_application(req: ApproveAutoApplyRequest) -> Optional[ApproveAutoApplyResponse]:
    """Handle OK / Allow confirmation: log application, auto-send recruiter email if possible, & auto-sync Sheet."""
    init_db()
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        q_row = conn.execute(
            "SELECT * FROM auto_apply_queue WHERE id = ? AND user_id = ?",
            (req.queue_id, req.user_id),
        ).fetchone()
        prof_row = conn.execute("SELECT * FROM user_profiles WHERE user_id = ?", (req.user_id,)).fetchone()
    if not q_row:
        return None

    item = _row_to_queue_item(q_row)
    profile = _row_to_user_profile(prof_row) if prof_row else None
    if req.action == "dismiss":
        with get_connection() as conn:
            conn.execute(
                "UPDATE auto_apply_queue SET status = 'dismissed', updated_at = ? WHERE id = ?",
                (now, req.queue_id),
            )
        if prof_row and "sheet_webhook_url" in prof_row.keys() and prof_row["sheet_webhook_url"]:
            asyncio.create_task(auto_sync_student_sheet_if_connected(req.user_id))
        return ApproveAutoApplyResponse(
            status="dismissed",
            queue_id=req.queue_id,
            dispatch_mode="dismissed",
            dispatch_note="Removed from pending approval queue.",
        )

    final_pitch = (req.edited_pitch or item.pitch_text or item.prefilled_form.cover_letter).strip()

    # 1. Record application in applications tracker (respecting college_code isolation)
    app_rec = record_guided_application(
        ApplyRequest(
            user_id=req.user_id,
            student_name=item.prefilled_form.candidate_name,
            branch=profile.branch if profile else "CSE",
            college_code=profile.college_code if profile else None,
            job_id=item.job_id,
            title=item.title,
            company=item.company,
            location=item.location,
            apply_link=item.apply_link,
            salary_text=item.salary_text,
            match_percent=item.match_percent,
            matched_skills=item.matched_skills,
            missing_skills=item.missing_skills,
            posted_date=item.posted_date,
            job_type=item.job_type,
        )
    )

    # 2. If job description / apply link contains a recruiter email AND RESEND_API_KEY is configured, send directly!
    email_sent = False
    recruiter_email: Optional[str] = None
    m_mail = re.search(r"mailto:([^\s?&\"'>]+)", item.apply_link or "", re.I)
    if m_mail:
        recruiter_email = m_mail.group(1)

    if recruiter_email and settings.resend_api_key.strip():
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                r_mail = await client.post(
                    "https://api.resend.com/emails",
                    headers={"Authorization": f"Bearer {settings.resend_api_key.strip()}", "Content-Type": "application/json"},
                    json={
                        "from": "SkillGap Campus <onboarding@resend.dev>",
                        "to": [recruiter_email],
                        "reply_to": item.prefilled_form.email,
                        "subject": f"Application: {item.title} — {item.prefilled_form.candidate_name}",
                        "text": final_pitch,
                    },
                )
                if r_mail.status_code in (200, 201):
                    email_sent = True
        except Exception:
            email_sent = False

    # 3. Auto-sync user's Google Sheet & affiliated college TPO Sheet if connected!
    sheet_synced = False
    if prof_row and "sheet_webhook_url" in prof_row.keys() and prof_row["sheet_webhook_url"]:
        try:
            s_res = await sync_sheets_for_user(
                SheetSyncRequest(
                    user_id=req.user_id,
                    user_role=profile.role if profile else "student",
                    college_code=profile.college_code if profile else None,
                    role=profile.target_role if profile else "Web Developer",
                    city=profile.city if profile else "Jaipur",
                    branch=profile.branch if profile else "CSE",
                    skills=profile.skills if profile else [],
                    match_score=item.match_percent,
                    covered_skills=item.matched_skills,
                    missing_skills=item.missing_skills,
                    webhook_url=prof_row["sheet_webhook_url"],
                )
            )
            sheet_synced = s_res.status == "synced"
        except Exception:
            sheet_synced = False

    if profile and profile.college_code:
        asyncio.create_task(
            auto_sync_tpo_sheet_for_college(
                college_code=profile.college_code,
                role=profile.target_role,
                city=profile.city,
            )
        )

    dispatch_mode = "email_and_tracker" if email_sent else "tracker_and_prefill_portal"
    dispatch_note = (
        f"Auto-emailed recruiter ({recruiter_email}), logged to Tracker"
        if email_sent
        else "AI pre-filled form packet copied & logged to your Tracker"
    )
    if sheet_synced:
        dispatch_note += " + Google Sheet auto-updated!"

    with get_connection() as conn:
        conn.execute(
            """
            UPDATE auto_apply_queue
            SET status = 'submitted', pitch_text = ?, dispatch_note = ?, updated_at = ?
            WHERE id = ?
            """,
            (final_pitch, dispatch_mode, now, req.queue_id),
        )

    pf = item.prefilled_form
    clipboard_text = (
        f"=== SkillGap Pre-Filled Application ({item.title} @ {item.company}) ===\n"
        f"Full Name: {pf.candidate_name}\n"
        f"Email: {pf.email}\n"
        f"Phone: {pf.phone or '—'}\n"
        f"Location: {pf.location}\n"
        f"College / Branch: {pf.college_and_branch}\n"
        f"CGPA / Grad Year: {pf.cgpa or '—'} / {pf.graduation_year or '—'}\n"
        f"LinkedIn: {pf.linkedin_url or '—'}\n"
        f"GitHub: {pf.github_url or '—'}\n"
        f"Portfolio: {pf.portfolio_url or '—'}\n"
        f"Top Skills: {pf.skills_summary}\n"
        f"Availability: {pf.availability}\n\n"
        f"Why I'm a Strong Fit:\n{pf.why_fit_answer}\n\n"
        f"Project & Resume Highlight:\n{pf.project_highlight_answer}\n\n"
        f"Cover Note / Recruiter Pitch:\n{final_pitch}"
    )

    return ApproveAutoApplyResponse(
        status="submitted",
        queue_id=req.queue_id,
        dispatch_mode=dispatch_mode,  # type: ignore[arg-type]
        dispatch_note=dispatch_note,
        clipboard_packet_text=clipboard_text,
        apply_link=item.apply_link,
        google_sheet_synced=sheet_synced,
        application=app_rec,
    )


async def background_auto_watch_loop() -> None:
    """Periodic background watcher checking new jobs for opted-in users (every 15 minutes)."""
    while True:
        await asyncio.sleep(900)
        try:
            with get_connection() as conn:
                rows = conn.execute(
                    "SELECT user_id FROM user_profiles WHERE auto_watch_enabled = 1 AND role = 'student' LIMIT 25"
                ).fetchall()
            for r in rows:
                try:
                    await run_automation_watch_for_user(r["user_id"], force_refresh=False)
                except Exception:
                    continue
        except asyncio.CancelledError:
            break
        except Exception:
            continue
