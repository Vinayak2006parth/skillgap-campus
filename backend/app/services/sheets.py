from datetime import datetime, timezone
import json
from typing import Any, Dict, List, Optional
import httpx

from app.cache import get_connection, get_latest_postings_cache, get_postings_cache, init_db, make_query_key
from app.config import settings
from app.models import (
    SheetPreviewRequest,
    SheetPreviewResponse,
    SheetSyncRequest,
    SheetSyncResponse,
    SheetTabPayload,
)
from app.services.auth_alerts import infer_job_type, list_user_applications


def _approval_label(status_val: str) -> str:
    low = (status_val or "").strip().lower()
    if low in ("applied", "submitted", "approved"):
        return "Approved"
    if low == "pending_approval":
        return "Pending Approval"
    if low == "dismissed":
        return "Not Approved (Dismissed)"
    return status_val.title() if status_val else "Pending Approval"


def build_sheet_tabs(req: SheetPreviewRequest) -> List[SheetTabPayload]:
    """Assemble clean all-column tabs for student personal tracker (and TPO campus if role=='tpo')."""
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    apps = list_user_applications(req.user_id)

    with get_connection() as conn:
        queue_rows = conn.execute(
            "SELECT * FROM auto_apply_queue WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50",
            (req.user_id,),
        ).fetchall()

    summary_tab = SheetTabPayload(
        tab_name="Skill Gap Summary",
        headers=[
            "Target Role",
            "City",
            "Branch",
            "Current Match %",
            "Post-Roadmap Match %",
            "Covered Skills",
            "Top Missing Skills",
            "Market Median Pay",
            "College Code",
            "Last Updated",
        ],
        rows=[
            [
                req.role,
                req.city,
                req.branch,
                f"{req.match_score}%",
                f"{req.post_skill_match_score}%" if req.post_skill_match_score is not None else "—",
                ", ".join(req.covered_skills) or "—",
                ", ".join(req.missing_skills) or "All top skills covered",
                req.median_pay or "—",
                req.college_code or "Personal (Private)",
                now_str,
            ]
        ],
    )

    tracker_rows: List[List[str]] = []
    seen_job_ids = set()
    for a in apps:
        seen_job_ids.add(a.job_id)
        tracker_rows.append(
            [
                a.id,
                a.posted_date or a.created_at[:10],
                _approval_label(a.status),
                a.company,
                a.location or req.city,
                a.job_type or infer_job_type(a.title),
                a.title,
                a.salary_text or "—",
                f"{a.match_percent}%",
                "—",
                a.apply_link or "",
                a.college_code or "Personal Only",
                a.created_at[:10],
            ]
        )

    for qr in queue_rows:
        jid = qr["job_id"]
        if jid in seen_job_ids:
            continue
        seen_job_ids.add(jid)
        q_keys = qr.keys()
        q_posted = (qr["posted_date"] if "posted_date" in q_keys and qr["posted_date"] else (qr["created_at"] or "")[:10])
        q_jtype = (qr["job_type"] if "job_type" in q_keys and qr["job_type"] else infer_job_type(qr["title"]))
        q_missing = json.loads(qr["missing_skills_json"] or "[]")
        tracker_rows.append(
            [
                qr["id"],
                q_posted,
                _approval_label(qr["status"]),
                qr["company"],
                qr["location"] or req.city,
                q_jtype,
                qr["title"],
                qr["salary_text"] or "—",
                f"{qr['match_percent']}%",
                ", ".join(q_missing) or "All core skills covered",
                qr["apply_link"] or "",
                req.college_code or "Personal Only",
                (qr["updated_at"] or "")[:10],
            ]
        )

    for opp in req.unlock_opportunities[:10]:
        if opp.job_id in seen_job_ids:
            continue
        seen_job_ids.add(opp.job_id)
        tracker_rows.append(
            [
                opp.job_id,
                opp.posted_date or now_str[:10],
                "Not Applied Yet (Recommended)",
                opp.company,
                opp.location or req.city,
                infer_job_type(opp.title),
                opp.title,
                opp.salary_text or "—",
                f"{opp.current_match_percent}% -> {opp.after_learning_match_percent}%",
                ", ".join(opp.skills_needed_to_unlock),
                opp.apply_link or "",
                req.college_code or "Personal Only",
                now_str[:10],
            ]
        )

    # If user opened StudentForm Google Sheet before running analysis, populate from cached market postings
    if not tracker_rows:
        cached = get_postings_cache(make_query_key(req.role, req.city)) or get_latest_postings_cache(req.role, req.city)
        if isinstance(cached, dict) and isinstance(cached.get("postings"), list):
            for p in cached["postings"][:12]:
                jid = str(p.get("job_id") or "")
                if not jid or jid in seen_job_ids:
                    continue
                seen_job_ids.add(jid)
                title = str(p.get("title") or req.role)
                tracker_rows.append(
                    [
                        jid,
                        str(p.get("posted_date") or now_str[:10]),
                        "Not Applied Yet (Live Market)",
                        str(p.get("company") or "Hiring Company"),
                        str(p.get("location") or req.city),
                        infer_job_type(title, p.get("employment_type")),
                        title,
                        str(p.get("salary_text") or "—"),
                        "—",
                        "—",
                        str(p.get("apply_link") or ""),
                        req.college_code or "Personal Only",
                        now_str[:10],
                    ]
                )

    tracker_tab = SheetTabPayload(
        tab_name="Job & Application Tracker",
        headers=[
            "App ID",
            "Overall Post Date",
            "Approval Status",
            "Company",
            "Location",
            "Job Type",
            "Job Title",
            "Stipend / CTC",
            "Match %",
            "Skills Needed",
            "Apply Link",
            "Visibility Scope",
            "Updated At",
        ],
        rows=tracker_rows,
    )

    roadmap_rows: List[List[str]] = []
    for wk in req.roadmap_weeks:
        roadmap_rows.append(
            [
                f"Week {wk.week}",
                wk.focus_skill,
                wk.summary,
                " | ".join(wk.tasks),
                " | ".join(f"{r.title} ({r.url})" for r in wk.resources),
            ]
        )

    roadmap_tab = SheetTabPayload(
        tab_name="30-Day Roadmap",
        headers=["Week", "Focus Skill", "Summary", "Tasks", "Verified Free Resources"],
        rows=roadmap_rows,
    )

    tabs = [summary_tab, tracker_tab, roadmap_tab]

    # Add Campus TPO Cohort tabs ONLY when signed in as TPO (never leaks normal users)
    if req.user_role == "tpo" and req.college_code:
        from app.services.campus import _load_affiliated_roster

        clean_code = req.college_code.strip().upper()
        roster = _load_affiliated_roster(clean_code)
        with get_connection() as conn:
            app_rows = conn.execute(
                """
                SELECT id, user_id, title, company, location, match_percent, status, posted_date, job_type, created_at, apply_link
                FROM applications
                WHERE college_code = ?
                ORDER BY created_at DESC
                """,
                (clean_code,),
            ).fetchall()

        name_by_uid: Dict[str, str] = {}
        branch_by_uid: Dict[str, str] = {}
        app_counts: Dict[str, int] = {}
        for ar in app_rows:
            app_counts[ar["user_id"]] = app_counts.get(ar["user_id"], 0) + 1
        for stu in roster:
            for k in stu["lookup_keys"]:
                name_by_uid[k] = stu["name"]
                branch_by_uid[k] = stu["branch"]

        tpo_roster_rows: List[List[str]] = []
        for stu in roster:
            cnt = sum(app_counts.get(k, 0) for k in stu["lookup_keys"])
            tpo_roster_rows.append(
                [
                    stu["name"],
                    stu["email"] or "—",
                    stu.get("course", "B.Tech"),
                    stu.get("department", ""),
                    stu["branch"],
                    str(stu.get("backlogs", 0)),
                    ", ".join(stu["skills"]) or "—",
                    stu["target_role"],
                    str(cnt),
                    (stu["created_at"] or "")[:10],
                ]
            )

        tabs.append(
            SheetTabPayload(
                tab_name="Campus TPO Roster",
                headers=[
                    "Student Name",
                    "Email",
                    "Course",
                    "Department",
                    "Branch",
                    "No. of Backlogs",
                    "Skills",
                    "Target Role",
                    "Applications Count",
                    "Added Date",
                ],
                rows=tpo_roster_rows,
            )
        )

        tpo_app_rows: List[List[str]] = []
        for ar in app_rows:
            ar_keys = ar.keys()
            tpo_app_rows.append(
                [
                    ar["id"],
                    name_by_uid.get(ar["user_id"], ar["user_id"]),
                    branch_by_uid.get(ar["user_id"], "CSE"),
                    ar["company"],
                    ar["title"],
                    ar["location"] or req.city,
                    ar["job_type"] if "job_type" in ar_keys and ar["job_type"] else infer_job_type(ar["title"]),
                    ar["posted_date"] if "posted_date" in ar_keys and ar["posted_date"] else ar["created_at"][:10],
                    _approval_label(ar["status"]),
                    f"{ar['match_percent']}%",
                    ar["apply_link"] or "",
                ]
            )

        tabs.append(
            SheetTabPayload(
                tab_name="Campus Job Approvals",
                headers=[
                    "App ID",
                    "Student",
                    "Branch",
                    "Company",
                    "Job Title",
                    "Location",
                    "Job Type",
                    "Overall Post Date",
                    "Approval Status",
                    "Match %",
                    "Apply Link",
                ],
                rows=tpo_app_rows,
            )
        )

    return tabs


def get_sheet_preview(req: SheetPreviewRequest) -> SheetPreviewResponse:
    init_db()
    tabs = build_sheet_tabs(req)
    clean_code = req.college_code.strip().upper() if req.college_code else None
    sp_id = sp_url = webhook = last_sync = None

    with get_connection() as conn:
        if req.user_role == "tpo" and clean_code:
            row = conn.execute(
                "SELECT spreadsheet_id, spreadsheet_url, sheet_webhook_url, last_sheet_sync FROM tpo_colleges WHERE college_code = ?",
                (clean_code,),
            ).fetchone()
        else:
            row = conn.execute(
                "SELECT spreadsheet_id, spreadsheet_url, sheet_webhook_url, last_sheet_sync FROM user_profiles WHERE user_id = ?",
                (req.user_id,),
            ).fetchone()
        if row:
            sp_id = row["spreadsheet_id"]
            sp_url = row["spreadsheet_url"]
            webhook = row["sheet_webhook_url"]
            last_sync = row["last_sheet_sync"]

    scope_label = (
        f"Campus TPO Master Sheet ({clean_code})"
        if req.user_role == "tpo" and clean_code
        else (
            f"Personal Tracker Sheet + Syncs to {clean_code}"
            if clean_code
            else "Personal Tracker Sheet (100% Private)"
        )
    )
    return SheetPreviewResponse(
        scope_label=scope_label,
        college_code=clean_code,
        spreadsheet_id=sp_id,
        spreadsheet_url=sp_url,
        sheet_webhook_url=webhook,
        last_sheet_sync=last_sync,
        google_client_id=(settings.google_client_id or "").strip() or None,
        tabs=tabs,
    )


def _extract_google_api_error(resp: httpx.Response) -> str:
    try:
        data = resp.json()
        if isinstance(data, dict):
            err = data.get("error")
            if isinstance(err, dict) and err.get("message"):
                return str(err["message"])
    except Exception:
        pass
    return (resp.text or f"HTTP {resp.status_code}")[:200]


async def _sync_via_google_sheets_api(
    access_token: str,
    existing_spreadsheet_id: Optional[str],
    title: str,
    tabs: List[SheetTabPayload],
) -> Dict[str, str]:
    """Create (if needed), ensure missing tabs exist, clear stale rows, and update via Google Sheets API v4."""
    headers = {"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"}
    sp_id = existing_spreadsheet_id
    sp_url = ""

    async with httpx.AsyncClient(timeout=25.0) as client:
        existing_tab_titles = set()
        if sp_id:
            meta_resp = await client.get(
                f"https://sheets.googleapis.com/v4/spreadsheets/{sp_id}",
                params={"fields": "spreadsheetUrl,sheets.properties.title"},
                headers=headers,
            )
            if meta_resp.status_code == 404:
                sp_id = None
            elif not meta_resp.is_success:
                raise RuntimeError(f"Google Sheets API ({meta_resp.status_code}): {_extract_google_api_error(meta_resp)}")
            else:
                mdata = meta_resp.json()
                sp_url = mdata.get("spreadsheetUrl") or f"https://docs.google.com/spreadsheets/d/{sp_id}/edit"
                for sh in mdata.get("sheets") or []:
                    t_title = (sh.get("properties") or {}).get("title")
                    if t_title:
                        existing_tab_titles.add(t_title)

        if not sp_id:
            create_body = {
                "properties": {"title": title},
                "sheets": [{"properties": {"title": t.tab_name}} for t in tabs],
            }
            c_resp = await client.post(
                "https://sheets.googleapis.com/v4/spreadsheets",
                headers=headers,
                json=create_body,
            )
            if not c_resp.is_success:
                raise RuntimeError(f"Google Sheets API ({c_resp.status_code}): {_extract_google_api_error(c_resp)}")
            cdata = c_resp.json()
            sp_id = cdata["spreadsheetId"]
            sp_url = cdata.get("spreadsheetUrl") or f"https://docs.google.com/spreadsheets/d/{sp_id}/edit"
            existing_tab_titles = {t.tab_name for t in tabs}

        # Add any newly introduced tabs (e.g., Campus Job Approvals) before writing values
        missing_tabs = [t.tab_name for t in tabs if t.tab_name not in existing_tab_titles]
        if missing_tabs:
            add_resp = await client.post(
                f"https://sheets.googleapis.com/v4/spreadsheets/{sp_id}:batchUpdate",
                headers=headers,
                json={"requests": [{"addSheet": {"properties": {"title": name}}} for name in missing_tabs]},
            )
            if not add_resp.is_success:
                raise RuntimeError(f"Google Sheets API ({add_resp.status_code}): {_extract_google_api_error(add_resp)}")

        # Clear stale rows on target tabs before writing fresh data
        clear_resp = await client.post(
            f"https://sheets.googleapis.com/v4/spreadsheets/{sp_id}/values:batchClear",
            headers=headers,
            json={"ranges": [f"'{t.tab_name}'!A1:Z500" for t in tabs]},
        )
        if not clear_resp.is_success:
            raise RuntimeError(f"Google Sheets API ({clear_resp.status_code}): {_extract_google_api_error(clear_resp)}")

        data_entries = [
            {
                "range": f"'{t.tab_name}'!A1",
                "majorDimension": "ROWS",
                "values": [t.headers] + t.rows,
            }
            for t in tabs
        ]
        u_resp = await client.post(
            f"https://sheets.googleapis.com/v4/spreadsheets/{sp_id}/values:batchUpdate",
            headers=headers,
            json={"valueInputOption": "USER_ENTERED", "data": data_entries},
        )
        if not u_resp.is_success:
            raise RuntimeError(f"Google Sheets API ({u_resp.status_code}): {_extract_google_api_error(u_resp)}")

    return {"spreadsheet_id": sp_id, "spreadsheet_url": sp_url}


async def sync_sheets_for_user(req: SheetSyncRequest) -> SheetSyncResponse:
    """Create or auto-update Google Sheets via Google OAuth token or Apps Script Webhook."""
    init_db()
    tabs = build_sheet_tabs(req)
    now_iso = datetime.now(timezone.utc).isoformat()
    clean_code = req.college_code.strip().upper() if req.college_code else None
    default_title = req.sheet_title or (
        f"SkillGap Campus TPO — {clean_code}"
        if req.user_role == "tpo" and clean_code
        else f"SkillGap Career Tracker — {req.role}"
    )

    existing_id: Optional[str] = None
    existing_url: Optional[str] = None
    saved_webhook: Optional[str] = req.webhook_url.strip() if req.webhook_url and req.webhook_url.strip() else None

    with get_connection() as conn:
        if req.user_role == "tpo" and clean_code:
            row = conn.execute(
                "SELECT spreadsheet_id, spreadsheet_url, sheet_webhook_url FROM tpo_colleges WHERE college_code = ?",
                (clean_code,),
            ).fetchone()
        else:
            row = conn.execute(
                "SELECT spreadsheet_id, spreadsheet_url, sheet_webhook_url FROM user_profiles WHERE user_id = ?",
                (req.user_id,),
            ).fetchone()
        if row:
            existing_id = row["spreadsheet_id"]
            existing_url = row["spreadsheet_url"]
            if not saved_webhook:
                saved_webhook = row["sheet_webhook_url"]

    # 1. Official Google Sheets API v4 (when user signed in with Google Drive/Sheets token)
    if req.google_access_token and req.google_access_token.strip():
        try:
            res = await _sync_via_google_sheets_api(
                access_token=req.google_access_token.strip(),
                existing_spreadsheet_id=existing_id,
                title=default_title,
                tabs=tabs,
            )
            sp_id = res["spreadsheet_id"]
            sp_url = res["spreadsheet_url"]
            with get_connection() as conn:
                if req.user_role == "tpo" and clean_code:
                    conn.execute(
                        "UPDATE tpo_colleges SET spreadsheet_id = ?, spreadsheet_url = ?, last_sheet_sync = ? WHERE college_code = ?",
                        (sp_id, sp_url, now_iso, clean_code),
                    )
                else:
                    conn.execute(
                        "UPDATE user_profiles SET spreadsheet_id = ?, spreadsheet_url = ?, last_sheet_sync = ? WHERE user_id = ?",
                        (sp_id, sp_url, now_iso, req.user_id),
                    )
            return SheetSyncResponse(
                status="synced",
                mode="google_sheets_api",
                message="Google Sheet created & all columns updated successfully.",
                spreadsheet_id=sp_id,
                spreadsheet_url=sp_url,
                tpo_synced=bool(clean_code),
                updated_tabs=[t.tab_name for t in tabs],
                synced_at=now_iso,
            )
        except Exception as exc:
            return SheetSyncResponse(
                status="needs_connection",
                mode="local_only",
                message=f"Google Sheets API call failed ({str(exc)[:120]}). Check OAuth token scope or use Apps Script webhook.",
                spreadsheet_id=existing_id,
                spreadsheet_url=existing_url,
                updated_tabs=[],
                synced_at=now_iso,
            )

    # 2. Zero-OAuth Google Apps Script Webhook (auto-updates any personal or TPO Google Sheet)
    if saved_webhook:
        if "script.google.com" in saved_webhook and saved_webhook.rstrip("/").endswith("/dev"):
            return SheetSyncResponse(
                status="needs_connection",
                mode="local_only",
                message="You pasted the /dev test URL. In Google Apps Script, click Deploy -> New deployment -> Web app and copy the /exec URL.",
                updated_tabs=[],
                synced_at=now_iso,
            )
        try:
            async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
                w_resp = await client.post(
                    saved_webhook,
                    json={
                        "title": default_title,
                        "college_code": clean_code,
                        "tabs": [t.model_dump() for t in tabs],
                    },
                )
                w_resp.raise_for_status()
                final_url = str(w_resp.url)
                ctype = (w_resp.headers.get("content-type") or "").lower()
                if "accounts.google.com" in final_url or ("text/html" in ctype and "script.google" in saved_webhook):
                    return SheetSyncResponse(
                        status="needs_connection",
                        mode="local_only",
                        message="Google Apps Script returned a Sign-In HTML page instead of JSON. In Apps Script -> Deploy -> Manage deployments, set 'Who has access' to 'Anyone' (Execute as: Me) and retry.",
                        updated_tabs=[],
                        synced_at=now_iso,
                    )
                w_url = existing_url
                w_json = None
                try:
                    w_json = w_resp.json()
                except Exception:
                    w_json = None
                if not isinstance(w_json, dict) or not (w_json.get("ok") or w_json.get("spreadsheetUrl")):
                    return SheetSyncResponse(
                        status="needs_connection",
                        mode="local_only",
                        message="Apps Script did not return {ok: true}. Ensure you pasted the exact doPost() snippet and deployed as Web App with access='Anyone'.",
                        updated_tabs=[],
                        synced_at=now_iso,
                    )
                if w_json.get("spreadsheetUrl"):
                    w_url = str(w_json["spreadsheetUrl"])
            with get_connection() as conn:
                if req.user_role == "tpo" and clean_code:
                    conn.execute(
                        "UPDATE tpo_colleges SET sheet_webhook_url = ?, spreadsheet_url = ?, last_sheet_sync = ? WHERE college_code = ?",
                        (saved_webhook, w_url, now_iso, clean_code),
                    )
                else:
                    conn.execute(
                        "UPDATE user_profiles SET sheet_webhook_url = ?, spreadsheet_url = ?, last_sheet_sync = ? WHERE user_id = ?",
                        (saved_webhook, w_url, now_iso, req.user_id),
                    )
            return SheetSyncResponse(
                status="synced",
                mode="apps_script_webhook",
                message="Synced all columns to your connected Google Sheet via Apps Script webhook.",
                spreadsheet_id=existing_id,
                spreadsheet_url=w_url,
                tpo_synced=bool(clean_code),
                updated_tabs=[t.tab_name for t in tabs],
                synced_at=now_iso,
            )
        except Exception as exc:
            return SheetSyncResponse(
                status="needs_connection",
                mode="local_only",
                message=f"Webhook sync failed ({str(exc)[:100]}). Verify your Google Apps Script deployment URL.",
                updated_tabs=[],
                synced_at=now_iso,
            )

    return SheetSyncResponse(
        status="needs_connection",
        mode="local_only",
        message="All columns prepared locally. Connect Google OAuth or paste a Google Apps Script Webhook URL to auto-sync live.",
        spreadsheet_id=existing_id,
        spreadsheet_url=existing_url,
        updated_tabs=[t.tab_name for t in tabs],
        synced_at=now_iso,
    )


async def auto_sync_student_sheet_if_connected(
    user_id: Optional[str],
    role: Optional[str] = None,
    city: Optional[str] = None,
    branch: Optional[str] = None,
    skills: Optional[List[str]] = None,
    match_score: float = 0.0,
    post_skill_match_score: Optional[float] = None,
    covered_skills: Optional[List[str]] = None,
    missing_skills: Optional[List[str]] = None,
    median_pay: Optional[str] = None,
    unlock_opportunities: Optional[List[Any]] = None,
    roadmap_weeks: Optional[List[Any]] = None,
) -> bool:
    """Silently push latest student sheet updates whenever a StudentForm/Auto-Apply webhook is linked."""
    if not user_id:
        return False
    init_db()
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM user_profiles WHERE user_id = ?",
            (user_id,),
        ).fetchone()
    if not row or not row["sheet_webhook_url"]:
        return False

    try:
        prof_skills = json.loads(row["skills_json"] or "[]")
        res = await sync_sheets_for_user(
            SheetSyncRequest(
                user_id=user_id,
                user_role=row["role"] if row["role"] == "tpo" else "student",
                college_code=row["college_code"],
                role=role or row["target_role"] or "Web Developer",
                city=city or row["city"] or "Jaipur",
                branch=branch or row["branch"] or "CSE",
                skills=skills if skills is not None else prof_skills,
                match_score=match_score,
                post_skill_match_score=post_skill_match_score,
                covered_skills=covered_skills or [],
                missing_skills=missing_skills or [],
                median_pay=median_pay,
                unlock_opportunities=unlock_opportunities or [],
                roadmap_weeks=roadmap_weeks or [],
                webhook_url=row["sheet_webhook_url"],
            )
        )
        return res.status == "synced"
    except Exception:
        return False


async def auto_sync_tpo_sheet_for_college(
    college_code: Optional[str],
    role: str = "Web Developer",
    city: str = "Jaipur",
) -> bool:
    """Silently push latest TPO campus roster + backlogs + courses + approvals whenever a TPO webhook is linked."""
    if not college_code or not college_code.strip():
        return False
    init_db()
    clean_code = college_code.strip().upper()
    with get_connection() as conn:
        col = conn.execute(
            "SELECT college_code, tpo_email, sheet_webhook_url FROM tpo_colleges WHERE college_code = ?",
            (clean_code,),
        ).fetchone()
        if not col or not col["sheet_webhook_url"]:
            return False
        tpo_prof = conn.execute(
            "SELECT user_id FROM user_profiles WHERE role = 'tpo' AND college_code = ? LIMIT 1",
            (clean_code,),
        ).fetchone()

    tpo_uid = tpo_prof["user_id"] if tpo_prof else f"tpo_{clean_code.lower()}"
    try:
        res = await sync_sheets_for_user(
            SheetSyncRequest(
                user_id=tpo_uid,
                user_role="tpo",
                college_code=clean_code,
                role=role,
                city=city,
                branch="ALL",
                webhook_url=col["sheet_webhook_url"],
            )
        )
        return res.status == "synced"
    except Exception:
        return False
