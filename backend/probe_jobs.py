"""Phase 0 probe: fetch 5 jobs for 'Web Developer' in Jaipur and inspect returned fields."""

import asyncio
import json
import sys
from pathlib import Path
from typing import Any, Dict, List

# Allow running directly as `python probe_jobs.py` from /backend
sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.cache import make_query_key, set_postings_cache  # noqa: E402
from app.config import settings  # noqa: E402
from app.services.scrapingdog import ScrapingdogClient, ScrapingdogError  # noqa: E402


def summarize_items(items: List[Dict[str, Any]], label: str, limit: int = 5) -> None:
    print(f"\n=== {label} (showing up to {limit} of {len(items)}) ===")
    if not items:
        print("  [empty list]")
        return

    all_keys = sorted({k for item in items[:limit] if isinstance(item, dict) for k in item.keys()})
    print(f"  Keys present across first {min(limit, len(items))} items:")
    for key in all_keys:
        print(f"    - {key}")

    for idx, item in enumerate(items[:limit], start=1):
        title = item.get("job_position") or item.get("title") or "(no title)"
        company = item.get("company_name") or "(no company)"
        loc = item.get("job_location") or item.get("location") or "(no location)"
        job_id = item.get("job_id") or "(no job_id)"
        desc = item.get("job_description") or item.get("description") or ""
        desc_len = len(desc) if isinstance(desc, str) else 0
        print(f"\n  [{idx}] {title} | {company} | {loc} | job_id={job_id} | desc_len={desc_len}")
        if desc_len > 0:
            preview = " ".join(desc.split())[:180]
            print(f"      desc_preview: {preview}...")


async def run_probe() -> int:
    if not settings.scrapingdog_api_key.strip():
        print("ERROR: SCRAPINGDOG_API_KEY is empty in .env")
        print("Add your key to c:\\scrapingdog\\.env and re-run: python backend/probe_jobs.py")
        return 1

    client = ScrapingdogClient()
    role = "Web Developer"
    city = "Jaipur"

    # 1. LinkedIn Jobs Search (/jobs)
    try:
        li_raw, li_cached = await client.search_linkedin_jobs(field=role, city=city, page=1)
        print(f"LinkedIn Jobs Search (/jobs) -> cached={li_cached}, type={type(li_raw).__name__}")
    except ScrapingdogError as exc:
        print(f"LinkedIn Jobs Search failed: {exc}")
        li_raw = []

    li_items: List[Dict[str, Any]] = []
    if isinstance(li_raw, list):
        li_items = li_raw[:5]
    elif isinstance(li_raw, dict):
        print(f"  LinkedIn dict keys: {list(li_raw.keys())}")
        for candidate in ("jobs", "results", "data"):
            if isinstance(li_raw.get(candidate), list):
                li_items = li_raw[candidate][:5]
                break

    summarize_items(li_items, "LinkedIn Jobs Search (/jobs)", limit=5)

    # Save 5-job probe snapshot to postings_cache
    set_postings_cache(make_query_key(role, city), {"linkedin_probe": li_items})

    # 2. If LinkedIn returned a job_id, test Job Overview (/jobs?job_id=...)
    overview_has_desc = False
    first_job_id = next((item.get("job_id") for item in li_items if item.get("job_id")), None)
    if first_job_id:
        try:
            ov_raw, ov_cached = await client.get_job_overview(str(first_job_id))
            print(f"\nJob Overview (/jobs?job_id={first_job_id}) -> cached={ov_cached}, type={type(ov_raw).__name__}")
            ov_items = ov_raw if isinstance(ov_raw, list) else ([ov_raw] if isinstance(ov_raw, dict) else [])
            summarize_items(ov_items, "Job Overview", limit=1)
            if ov_items and isinstance(ov_items[0], dict):
                ov_desc = ov_items[0].get("job_description") or ov_items[0].get("description") or ""
                overview_has_desc = isinstance(ov_desc, str) and len(ov_desc.strip()) > 40
        except ScrapingdogError as exc:
            print(f"\nJob Overview failed: {exc}")
    else:
        print("\nNo job_id found in LinkedIn Jobs Search response; skipping Job Overview call.")

    # 3. Also test Google Jobs (/google_jobs) for Jaipur so we can compare fields
    google_has_desc = False
    try:
        gj_raw, gj_cached = await client.search_google_jobs(
            query=f"{role} jobs in {city}",
            country="in",
            domain="google.co.in",
        )
        print(f"\nGoogle Jobs (/google_jobs) -> cached={gj_cached}, type={type(gj_raw).__name__}")
        gj_items: List[Dict[str, Any]] = []
        if isinstance(gj_raw, dict):
            print(f"  Google Jobs top-level keys: {list(gj_raw.keys())}")
            for candidate in ("jobs_results", "jobs", "results"):
                if isinstance(gj_raw.get(candidate), list):
                    gj_items = gj_raw[candidate][:5]
                    break
        elif isinstance(gj_raw, list):
            gj_items = gj_raw[:5]

        summarize_items(gj_items, "Google Jobs (/google_jobs)", limit=5)
        google_has_desc = any(
            isinstance(item.get("description") or item.get("job_description"), str)
            and len((item.get("description") or item.get("job_description")).strip()) > 40
            for item in gj_items
        )
    except ScrapingdogError as exc:
        print(f"\nGoogle Jobs probe failed: {exc}")

    # 4. Data path decision summary
    li_search_has_desc = any(
        isinstance(item.get("job_description") or item.get("description"), str)
        and len((item.get("job_description") or item.get("description")).strip()) > 40
        for item in li_items
    )
    print("\n=== DATA PATH ASSESSMENT ===")
    print(f"  LinkedIn Search includes descriptions : {li_search_has_desc}")
    print(f"  Job Overview includes descriptions    : {overview_has_desc}")
    print(f"  Google Jobs includes descriptions     : {google_has_desc}")
    if li_search_has_desc or overview_has_desc or google_has_desc:
        print("  Recommended Path: Path A (full descriptions available directly via Scrapingdog Jobs APIs)")
    else:
        print("  Recommended Path: Path B (scrape apply-link pages) or Path C (title-based skill mapping)")
    print("Raw cached responses saved under backend/cache/http/ and backend/data/skillgap.db.")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(run_probe()))
