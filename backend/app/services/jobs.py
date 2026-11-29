import asyncio
import hashlib
import re
from typing import Any, Dict, List, Optional, Set, Tuple

from app.cache import get_latest_postings_cache, get_postings_cache, make_query_key, set_postings_cache
from app.models import NormalizedPosting
from app.services.scrapingdog import ScrapingdogClient, ScrapingdogError


def _clean_text(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def _dedupe_key(title: str, company: str) -> str:
    norm_title = re.sub(r"[^a-z0-9]+", " ", title.lower()).strip()
    norm_company = re.sub(r"[^a-z0-9]+", " ", company.lower()).strip()
    return f"{norm_title}|{norm_company}"


def _short_id(raw_id: str, prefix: str) -> str:
    digest = hashlib.sha1(raw_id.encode("utf-8")).hexdigest()[:12]
    return f"{prefix}_{digest}"


def _normalize_google_job(item: Dict[str, Any]) -> Optional[NormalizedPosting]:
    desc = _clean_text(item.get("description") or "")
    if len(desc) < 40:
        return None
    title = _clean_text(item.get("title") or "Untitled Role")
    company = _clean_text(item.get("company_name") or "Unknown Company")
    location = _clean_text(item.get("location") or "")
    apply_options = item.get("apply_options") or []
    apply_link: Optional[str] = None
    if isinstance(apply_options, list) and apply_options:
        first_opt = apply_options[0]
        if isinstance(first_opt, dict):
            apply_link = first_opt.get("link")
    if not apply_link:
        apply_link = item.get("source_link") or item.get("share_link")

    raw_id = str(item.get("job_id") or f"{title}|{company}|{location}")
    detected = item.get("detected_extensions") or {}
    posted = detected.get("posted_at") if isinstance(detected, dict) else None
    return NormalizedPosting(
        job_id=_short_id(raw_id, "gj"),
        title=title,
        company=company,
        location=location,
        description=desc,
        apply_link=apply_link,
        source="google_jobs",
        posted_date=posted,
        experience_hint=None,
    )


async def fetch_postings_for_role(
    role: str,
    city: str = "Jaipur",
    target_count: int = 50,
    force_refresh: bool = False,
) -> Tuple[List[NormalizedPosting], bool]:
    """Fetch up to target_count postings with full descriptions using Path A.

    Uses LinkedIn Jobs Search + Job Overview first, then supplements with Google Jobs
    (India locale) if needed to reach target_count. Results are cached by role|city|date.
    """
    query_key = make_query_key(role, city)
    if not force_refresh:
        cached = get_postings_cache(query_key)
        if isinstance(cached, dict) and isinstance(cached.get("postings"), list):
            return [NormalizedPosting(**p) for p in cached["postings"]], True

    client = ScrapingdogClient()
    postings: List[NormalizedPosting] = []
    seen_keys: Set[str] = set()
    any_cached = False

    try:
        # 1. LinkedIn Jobs Search pages -> collect candidate job_ids
        li_candidates: List[Dict[str, Any]] = []
        seen_li_ids: Set[str] = set()
        for page in range(1, 5):
            if len(li_candidates) >= 35:
                break
            raw, was_cached = await client.search_linkedin_jobs(field=role, city=city, page=page, force_refresh=force_refresh)
            any_cached = any_cached or was_cached
            items = raw if isinstance(raw, list) else (raw.get("jobs", []) if isinstance(raw, dict) else [])
            if not items:
                break
            for item in items:
                jid = str(item.get("job_id") or "").strip()
                if jid and jid not in seen_li_ids:
                    seen_li_ids.add(jid)
                    li_candidates.append(item)

        # 2. LinkedIn Job Overview (Path A) bounded concurrency
        sem = asyncio.Semaphore(5)

        async def _fetch_overview(meta: Dict[str, Any]) -> Optional[NormalizedPosting]:
            nonlocal any_cached
            jid = str(meta.get("job_id"))
            async with sem:
                try:
                    ov_raw, ov_cached = await client.get_job_overview(jid, force_refresh=force_refresh)
                    any_cached = any_cached or ov_cached
                except ScrapingdogError:
                    return None
            ov_list = ov_raw if isinstance(ov_raw, list) else ([ov_raw] if isinstance(ov_raw, dict) else [])
            if not ov_list or not isinstance(ov_list[0], dict):
                return None
            ov = ov_list[0]
            desc = _clean_text(ov.get("job_description") or "")
            if len(desc) < 40:
                return None
            return NormalizedPosting(
                job_id=f"li_{jid}",
                title=_clean_text(ov.get("job_position") or meta.get("job_position") or role),
                company=_clean_text(ov.get("company_name") or meta.get("company_name") or "Unknown Company"),
                location=_clean_text(ov.get("job_location") or meta.get("job_location") or city),
                description=desc,
                apply_link=meta.get("job_link"),
                source="linkedin",
                posted_date=meta.get("job_posting_date") or ov.get("job_posting_time"),
                experience_hint=ov.get("Seniority_level"),
            )

        overview_results = await asyncio.gather(*[_fetch_overview(c) for c in li_candidates[:35]])
        for posting in overview_results:
            if posting is None:
                continue
            dk = _dedupe_key(posting.title, posting.company)
            if dk not in seen_keys:
                seen_keys.add(dk)
                postings.append(posting)

        # 3. Supplement from Google Jobs (India / Jaipur) up to target_count
        next_token: Optional[str] = None
        for _ in range(5):
            if len(postings) >= target_count:
                break
            gj_raw, gj_cached = await client.search_google_jobs(
                query=f"{role} jobs in {city}",
                country="in",
                domain="google.co.in",
                next_page_token=next_token,
                force_refresh=force_refresh,
            )
            any_cached = any_cached or gj_cached
            if not isinstance(gj_raw, dict):
                break
            gj_items = gj_raw.get("jobs_results") or []
            for item in gj_items:
                if len(postings) >= target_count:
                    break
                if not isinstance(item, dict):
                    continue
                posting = _normalize_google_job(item)
                if posting is None:
                    continue
                dk = _dedupe_key(posting.title, posting.company)
                if dk not in seen_keys:
                    seen_keys.add(dk)
                    postings.append(posting)
            pag = gj_raw.get("scrapingdog_pagination") or {}
            next_token = pag.get("next_page_token") if isinstance(pag, dict) else None
            if not next_token:
                break

        # 4. If city-level results are still under target_count, widen Google Jobs to India fresher/intern
        if len(postings) < target_count and city.strip().lower() != "india":
            next_token = None
            for _ in range(3):
                if len(postings) >= target_count:
                    break
                gj_raw, gj_cached = await client.search_google_jobs(
                    query=f"{role} fresher intern jobs India",
                    country="in",
                    domain="google.co.in",
                    next_page_token=next_token,
                    force_refresh=force_refresh,
                )
                any_cached = any_cached or gj_cached
                if not isinstance(gj_raw, dict):
                    break
                for item in gj_raw.get("jobs_results") or []:
                    if len(postings) >= target_count:
                        break
                    if not isinstance(item, dict):
                        continue
                    posting = _normalize_google_job(item)
                    if posting is None:
                        continue
                    dk = _dedupe_key(posting.title, posting.company)
                    if dk not in seen_keys:
                        seen_keys.add(dk)
                        postings.append(posting)
                pag = gj_raw.get("scrapingdog_pagination") or {}
                next_token = pag.get("next_page_token") if isinstance(pag, dict) else None
                if not next_token:
                    break

    except ScrapingdogError:
        if not postings:
            fallback = get_latest_postings_cache(role, city)
            if isinstance(fallback, dict) and isinstance(fallback.get("postings"), list):
                return [NormalizedPosting(**p) for p in fallback["postings"]], True
            raise

    postings = postings[:target_count]
    if postings:
        set_postings_cache(
            query_key,
            {
                "role": role,
                "city": city,
                "count": len(postings),
                "postings": [p.model_dump() for p in postings],
            },
        )
    return postings, False
