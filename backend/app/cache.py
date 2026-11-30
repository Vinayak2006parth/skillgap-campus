import hashlib
import json
import sqlite3
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.config import settings


def get_connection() -> sqlite3.Connection:
    """Open a SQLite connection with row access by column name."""
    conn = sqlite3.connect(str(settings.db_path))
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Initialize SQLite tables for caching and anonymous student analytics."""
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS postings_cache (
                query_key TEXT PRIMARY KEY,
                raw_json TEXT NOT NULL,
                fetched_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS skills_cache (
                posting_id TEXT PRIMARY KEY,
                required TEXT NOT NULL,
                nice_to_have TEXT NOT NULL,
                level TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS students (
                id TEXT PRIMARY KEY,
                branch TEXT NOT NULL,
                target_role TEXT NOT NULL,
                skills TEXT NOT NULL,
                created_at TEXT NOT NULL,
                is_sample INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS results (
                student_id TEXT PRIMARY KEY,
                match_score REAL NOT NULL,
                missing_skills TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS http_cache (
                cache_key TEXT PRIMARY KEY,
                endpoint TEXT NOT NULL,
                raw_json TEXT NOT NULL,
                fetched_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS user_profiles (
                user_id TEXT PRIMARY KEY,
                email TEXT NOT NULL,
                full_name TEXT NOT NULL DEFAULT '',
                role TEXT NOT NULL DEFAULT 'student',
                college_code TEXT DEFAULT NULL,
                college_name TEXT DEFAULT NULL,
                target_role TEXT DEFAULT 'Web Developer',
                city TEXT DEFAULT 'Jaipur',
                branch TEXT DEFAULT 'CSE',
                skills_json TEXT NOT NULL DEFAULT '[]',
                desktop_alerts INTEGER NOT NULL DEFAULT 0,
                last_active_at TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS applications (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                job_id TEXT NOT NULL,
                title TEXT NOT NULL,
                company TEXT NOT NULL,
                location TEXT NOT NULL DEFAULT '',
                apply_link TEXT DEFAULT NULL,
                salary_text TEXT DEFAULT NULL,
                match_percent REAL NOT NULL DEFAULT 0.0,
                pitch_text TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'applied',
                college_code TEXT DEFAULT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS tpo_colleges (
                college_code TEXT PRIMARY KEY,
                college_name TEXT NOT NULL,
                tpo_email TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS tpo_workshops (
                id TEXT PRIMARY KEY,
                college_code TEXT NOT NULL,
                title TEXT NOT NULL,
                target_skill TEXT NOT NULL,
                branch TEXT NOT NULL DEFAULT 'ALL',
                scheduled_date TEXT NOT NULL DEFAULT '',
                duration TEXT NOT NULL DEFAULT '2-Day Weekend Lab (12 hrs)',
                venue TEXT NOT NULL DEFAULT 'Main Auditorium / Online Meet',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS auto_apply_queue (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                job_id TEXT NOT NULL,
                title TEXT NOT NULL,
                company TEXT NOT NULL,
                location TEXT NOT NULL DEFAULT '',
                apply_link TEXT DEFAULT NULL,
                salary_text TEXT DEFAULT NULL,
                source TEXT NOT NULL DEFAULT 'google_jobs',
                match_percent REAL NOT NULL DEFAULT 0.0,
                matched_skills_json TEXT NOT NULL DEFAULT '[]',
                missing_skills_json TEXT NOT NULL DEFAULT '[]',
                prefilled_form_json TEXT NOT NULL DEFAULT '{}',
                pitch_text TEXT NOT NULL DEFAULT '',
                llm_mode TEXT NOT NULL DEFAULT 'smart_template',
                status TEXT NOT NULL DEFAULT 'pending_approval',
                dispatch_note TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE(user_id, job_id)
            );
            """
        )
        # Lightweight migration for existing databases adding optional college_code, student_name, email, department, course, backlogs on students
        cols = [r[1] for r in conn.execute("PRAGMA table_info(students)").fetchall()]
        for col_name, col_def in (
            ("college_code", "TEXT DEFAULT NULL"),
            ("student_name", "TEXT DEFAULT NULL"),
            ("email", "TEXT DEFAULT NULL"),
            ("department", "TEXT DEFAULT ''"),
            ("course", "TEXT DEFAULT 'B.Tech'"),
            ("backlogs", "INTEGER NOT NULL DEFAULT 0"),
        ):
            if col_name not in cols:
                conn.execute(f"ALTER TABLE students ADD COLUMN {col_name} {col_def}")

        prof_cols = [r[1] for r in conn.execute("PRAGMA table_info(user_profiles)").fetchall()]
        for col_name, col_def in (
            ("spreadsheet_id", "TEXT DEFAULT NULL"),
            ("spreadsheet_url", "TEXT DEFAULT NULL"),
            ("sheet_webhook_url", "TEXT DEFAULT NULL"),
            ("last_sheet_sync", "TEXT DEFAULT NULL"),
            ("phone", "TEXT DEFAULT ''"),
            ("linkedin_url", "TEXT DEFAULT ''"),
            ("github_url", "TEXT DEFAULT ''"),
            ("portfolio_url", "TEXT DEFAULT ''"),
            ("cgpa", "TEXT DEFAULT ''"),
            ("grad_year", "TEXT DEFAULT ''"),
            ("resume_summary", "TEXT DEFAULT ''"),
            ("auto_watch_enabled", "INTEGER NOT NULL DEFAULT 0"),
            ("last_watch_run", "TEXT DEFAULT NULL"),
            ("department", "TEXT DEFAULT ''"),
            ("course", "TEXT DEFAULT 'B.Tech'"),
            ("backlogs", "INTEGER NOT NULL DEFAULT 0"),
        ):
            if col_name not in prof_cols:
                conn.execute(f"ALTER TABLE user_profiles ADD COLUMN {col_name} {col_def}")

        app_cols = [r[1] for r in conn.execute("PRAGMA table_info(applications)").fetchall()]
        for col_name, col_def in (
            ("posted_date", "TEXT DEFAULT NULL"),
            ("job_type", "TEXT DEFAULT 'Full-Time'"),
        ):
            if col_name not in app_cols:
                conn.execute(f"ALTER TABLE applications ADD COLUMN {col_name} {col_def}")

        aq_cols = [r[1] for r in conn.execute("PRAGMA table_info(auto_apply_queue)").fetchall()]
        for col_name, col_def in (
            ("posted_date", "TEXT DEFAULT NULL"),
            ("job_type", "TEXT DEFAULT 'Full-Time'"),
        ):
            if col_name not in aq_cols:
                conn.execute(f"ALTER TABLE auto_apply_queue ADD COLUMN {col_name} {col_def}")

        tpo_cols = [r[1] for r in conn.execute("PRAGMA table_info(tpo_colleges)").fetchall()]
        for col_name, col_def in (
            ("spreadsheet_id", "TEXT DEFAULT NULL"),
            ("spreadsheet_url", "TEXT DEFAULT NULL"),
            ("sheet_webhook_url", "TEXT DEFAULT NULL"),
            ("last_sheet_sync", "TEXT DEFAULT NULL"),
        ):
            if col_name not in tpo_cols:
                conn.execute(f"ALTER TABLE tpo_colleges ADD COLUMN {col_name} {col_def}")


def make_query_key(role: str, city: str, day: Optional[str] = None) -> str:
    """Build canonical cache key formatted as role|city|YYYY-MM-DD."""
    day_str = day or date.today().isoformat()
    return f"{role.strip().lower()}|{city.strip().lower()}|{day_str}"


def _safe_filename(key: str) -> str:
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()[:16]
    slug = "".join(c if c.isalnum() or c in "-_" else "_" for c in key)[:60]
    return f"{slug}_{digest}.json"


def _disk_path(namespace: str, key: str) -> Path:
    folder = settings.cache_dir / namespace
    folder.mkdir(parents=True, exist_ok=True)
    return folder / _safe_filename(key)


def get_postings_cache(query_key: str) -> Optional[Any]:
    """Read cached postings by exact role|city|date key (DB first, disk fallback)."""
    init_db()
    with get_connection() as conn:
        row = conn.execute(
            "SELECT raw_json FROM postings_cache WHERE query_key = ?",
            (query_key,),
        ).fetchone()
        if row:
            return json.loads(row["raw_json"])

    disk_file = _disk_path("postings", query_key)
    if disk_file.exists():
        return json.loads(disk_file.read_text(encoding="utf-8"))
    return None


def get_latest_postings_cache(role: str, city: str) -> Optional[Any]:
    """Fallback to the most recent cached postings for role|city across dates."""
    init_db()
    prefix = f"{role.strip().lower()}|{city.strip().lower()}|%"
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT raw_json FROM postings_cache
            WHERE query_key LIKE ?
            ORDER BY fetched_at DESC
            LIMIT 1
            """,
            (prefix,),
        ).fetchone()
        if row:
            return json.loads(row["raw_json"])
    return None


def set_postings_cache(query_key: str, payload: Any) -> None:
    """Persist postings JSON to both SQLite and disk cache."""
    init_db()
    now = datetime.now(timezone.utc).isoformat()
    serialized = json.dumps(payload, ensure_ascii=False)
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO postings_cache (query_key, raw_json, fetched_at)
            VALUES (?, ?, ?)
            ON CONFLICT(query_key) DO UPDATE SET
                raw_json = excluded.raw_json,
                fetched_at = excluded.fetched_at
            """,
            (query_key, serialized, now),
        )
    _disk_path("postings", query_key).write_text(serialized, encoding="utf-8")


def get_http_cache(cache_key: str) -> Optional[Any]:
    """Read raw Scrapingdog or LLM response from SQLite/disk cache."""
    init_db()
    with get_connection() as conn:
        row = conn.execute(
            "SELECT raw_json FROM http_cache WHERE cache_key = ?",
            (cache_key,),
        ).fetchone()
        if row:
            return json.loads(row["raw_json"])

    disk_file = _disk_path("http", cache_key)
    if disk_file.exists():
        return json.loads(disk_file.read_text(encoding="utf-8"))
    return None


def set_http_cache(cache_key: str, endpoint: str, payload: Any) -> None:
    """Persist raw Scrapingdog or LLM response to SQLite and disk cache."""
    init_db()
    now = datetime.now(timezone.utc).isoformat()
    serialized = json.dumps(payload, ensure_ascii=False)
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO http_cache (cache_key, endpoint, raw_json, fetched_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(cache_key) DO UPDATE SET
                endpoint = excluded.endpoint,
                raw_json = excluded.raw_json,
                fetched_at = excluded.fetched_at
            """,
            (cache_key, endpoint, serialized, now),
        )
    _disk_path("http", cache_key).write_text(serialized, encoding="utf-8")


def get_skills_cache_bulk(posting_ids: List[str]) -> Dict[str, Dict[str, Any]]:
    """Return cached extracted skills keyed by posting_id."""
    if not posting_ids:
        return {}
    init_db()
    placeholders = ",".join("?" for _ in posting_ids)
    with get_connection() as conn:
        rows = conn.execute(
            f"SELECT posting_id, required, nice_to_have, level FROM skills_cache WHERE posting_id IN ({placeholders})",
            tuple(posting_ids),
        ).fetchall()
    return {
        row["posting_id"]: {
            "job_id": row["posting_id"],
            "required_skills": json.loads(row["required"]),
            "nice_to_have": json.loads(row["nice_to_have"]),
            "experience_level": row["level"],
        }
        for row in rows
    }


def set_skills_cache(posting_id: str, required: List[str], nice_to_have: List[str], level: str) -> None:
    """Persist extracted skills for a posting in SQLite."""
    init_db()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO skills_cache (posting_id, required, nice_to_have, level)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(posting_id) DO UPDATE SET
                required = excluded.required,
                nice_to_have = excluded.nice_to_have,
                level = excluded.level
            """,
            (
                posting_id,
                json.dumps(required, ensure_ascii=False),
                json.dumps(nice_to_have, ensure_ascii=False),
                level,
            ),
        )
