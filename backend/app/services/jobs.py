import asyncio
from datetime import date, datetime, timedelta
import hashlib
import re
from typing import Any, Dict, List, Literal, Optional, Set, Tuple

from app.cache import get_latest_postings_cache, get_postings_cache, make_query_key, set_postings_cache
from app.models import ApplyOption, NormalizedPosting, PriorityBucket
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


def _parse_inr_token(num_str: str, suffix: str) -> Optional[float]:
    try:
        val = float(num_str.replace(",", ""))
    except ValueError:
        return None
    s = (suffix or "").lower()
    if s.startswith("l"):
        return val * 100_000.0
    if s == "k":
        return val * 1_000.0
    return val


def _format_compact_inr(amount_inr: float) -> str:
    if amount_inr >= 100_000.0:
        lakh = amount_inr / 100_000.0
        return f"₹{lakh:.1f}L".replace(".0L", "L")
    k = amount_inr / 1_000.0
    if k >= 1:
        return f"₹{k:.1f}K".replace(".0K", "K")
    return f"₹{int(round(amount_inr))}"


def _parse_salary_from_extensions(
    extensions: List[str],
    detected: Dict[str, Any],
) -> Tuple[Optional[str], Optional[int], Optional[int], Optional[float], Optional[float]]:
    """Extract clean INR salary/stipend range from Google Jobs extensions."""
    candidates: List[str] = [str(x) for x in extensions if isinstance(x, str)]
    for k, v in detected.items():
        if isinstance(v, str) and ("₹" in v or "a month" in v.lower() or "a year" in v.lower()):
            candidates.append(v)

    for raw in candidates:
        low = raw.lower()
        if "₹" not in raw and "rs" not in low:
            continue
        is_month = "month" in low
        is_year = "year" in low or "annum" in low or "pa" in low
        if not (is_month or is_year):
            continue

        matches = re.findall(r"₹\s*([0-9]+(?:,[0-9]+)*(?:\.[0-9]+)?)\s*([kl](?:akh|acs?)?)?", raw, flags=re.I)
        if not matches:
            continue

        amounts = [amt for amt in (_parse_inr_token(n, suf) for n, suf in matches) if amt is not None]
        if not amounts:
            continue

        lo = min(amounts)
        hi = max(amounts)

        if is_month:
            # Filter obvious Google scraper decimal glitches (e.g. ₹1.68 a month)
            if hi < 500 or lo < 500:
                continue
            lo_i, hi_i = int(round(lo)), int(round(hi))
            text = (
                f"{_format_compact_inr(lo)}–{_format_compact_inr(hi)}/mo"
                if hi_i > lo_i
                else f"{_format_compact_inr(lo)}/mo"
            )
            return text, lo_i, hi_i, None, None

        # Annual package in INR -> convert to LPA
        if hi < 30_000:
            continue
        lo_lpa = round(lo / 100_000.0, 2)
        hi_lpa = round(hi / 100_000.0, 2)
        text = (
            f"{_format_compact_inr(lo)}–{_format_compact_inr(hi)}/yr"
            if hi_lpa > lo_lpa
            else f"{_format_compact_inr(lo)}/yr"
        )
        return text, None, None, lo_lpa, hi_lpa

    return None, None, None, None, None


def _parse_extensions_meta(
    item: Dict[str, Any],
) -> Tuple[Optional[str], bool, Optional[str], Optional[str], Optional[int], Optional[int], Optional[float], Optional[float]]:
    raw_exts = item.get("extensions") or []
    extensions = [str(x).strip() for x in raw_exts if isinstance(x, (str, int, float))] if isinstance(raw_exts, list) else []
    detected = item.get("detected_extensions") or {}
    if not isinstance(detected, dict):
        detected = {}

    posted: Optional[str] = detected.get("posted_at") if isinstance(detected.get("posted_at"), str) else None
    is_remote = bool(detected.get("work_from_home"))
    employment_type: Optional[str] = None

    location_lower = str(item.get("location") or "").lower()
    if "anywhere" in location_lower or "remote" in location_lower or "work from home" in location_lower:
        is_remote = True

    for ext in extensions:
        low = ext.lower()
        if not posted and ("ago" in low or "today" in low or "yesterday" in low):
            posted = ext
        if "work from home" in low or low == "remote":
            is_remote = True
        if any(tok in low for tok in ("internship", "full–time", "full-time", "part-time", "part–time", "contractor")):
            clean_emp = ext.replace("–", "-").replace(" and ", " & ").strip()
            if employment_type is None or "internship" in clean_emp.lower():
                employment_type = clean_emp

    salary_text, s_min_mo, s_max_mo, s_min_lpa, s_max_lpa = _parse_salary_from_extensions(extensions, detected)
    return posted, is_remote, employment_type, salary_text, s_min_mo, s_max_mo, s_min_lpa, s_max_lpa


def _extract_apply_options(item: Dict[str, Any]) -> Tuple[Optional[str], List[ApplyOption]]:
    """Extract clean apply options (never exposing google_goto_link api_key URLs) and prefer direct links."""
    raw_opts = item.get("apply_options") or []
    direct_opts: List[ApplyOption] = []
    fallback_opts: List[ApplyOption] = []
    seen_platforms: Set[str] = set()

    if isinstance(raw_opts, list):
        for opt in raw_opts:
            if not isinstance(opt, dict):
                continue
            link = str(opt.get("link") or "").strip()
            if not link or "api.scrapingdog.com" in link or "api_key=" in link:
                continue
            platform = _clean_text(str(opt.get("title") or "Portal"))[:40]
            pkey = platform.lower()
            if pkey in seen_platforms:
                continue
            seen_platforms.add(pkey)
            entry = ApplyOption(platform=platform, link=link)
            if "google.com/goto" not in link.lower():
                direct_opts.append(entry)
            else:
                fallback_opts.append(entry)

    ordered = (direct_opts + fallback_opts)[:4]
    primary_link: Optional[str] = ordered[0].link if ordered else None
    if not primary_link:
        src_link = item.get("source_link") or item.get("share_link")
        if isinstance(src_link, str) and "api_key=" not in src_link:
            primary_link = src_link
    return primary_link, ordered


_MONTH_MAP: Dict[str, int] = {
    "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
    "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6,
    "jul": 7, "july": 7, "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10, "nov": 11, "november": 11, "dec": 12, "december": 12,
}


def _parse_posted_hours_ago(posted_date: Optional[str]) -> Optional[int]:
    if not posted_date:
        return None
    s = posted_date.strip().lower()
    if any(tok in s for tok in ("just now", "today", "few minutes", "hour ago")):
        return 2
    if "yesterday" in s:
        return 24
    m_hr = re.search(r"(\d+)\s*\+?\s*(?:hour|hr)s?\s*ago", s)
    if m_hr:
        return max(1, int(m_hr.group(1)))
    m_day = re.search(r"(\d+)\s*\+?\s*days?\s*ago", s)
    if m_day:
        return int(m_day.group(1)) * 24
    m_wk = re.search(r"(\d+)\s*\+?\s*weeks?\s*ago", s)
    if m_wk:
        return int(m_wk.group(1)) * 7 * 24
    m_mo = re.search(r"(\d+)\s*\+?\s*months?\s*ago", s)
    if m_mo:
        return int(m_mo.group(1)) * 30 * 24
    m_iso = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", s)
    if m_iso:
        try:
            d = date(int(m_iso.group(1)), int(m_iso.group(2)), int(m_iso.group(3)))
            diff_days = (date.today() - d).days
            if 0 <= diff_days <= 365:
                return max(1, diff_days * 24)
        except ValueError:
            pass
    return None


def _extract_explicit_deadline(desc: str) -> Tuple[Optional[str], Optional[int]]:
    """Extract an explicitly stated application deadline date from job description text."""
    if not desc:
        return None, None
    today = date.today()
    snippet_pat = re.compile(
        r"(?:last date(?: to apply)?|application deadline|apply before|apply by|closes on|closing date|deadline)"
        r"\s*(?:is|:|-|–)?\s*([^\n.;]{3,40})",
        flags=re.I,
    )
    for m in snippet_pat.finditer(desc):
        phrase = m.group(1).strip()
        # 1. "within N days"
        m_rel = re.search(r"within\s+(\d{1,2})\s+days?", phrase, flags=re.I)
        if m_rel:
            days = int(m_rel.group(1))
            if 0 <= days <= 45:
                dl = today + timedelta(days=days)
                suffix = "Today" if days == 0 else ("Tomorrow" if days == 1 else f"{days}d left")
                return f"Closes {dl.strftime('%d %b')} ({suffix})", days

        # 2. ISO YYYY-MM-DD
        m_iso = re.search(r"\b(\d{4})-(\d{2})-(\d{2})\b", phrase)
        if m_iso:
            try:
                dl = date(int(m_iso.group(1)), int(m_iso.group(2)), int(m_iso.group(3)))
                days = (dl - today).days
                if 0 <= days <= 45:
                    suffix = "Today" if days == 0 else ("Tomorrow" if days == 1 else (f"{days}d left" if days <= 14 else ""))
                    return (f"Closes {dl.strftime('%d %b')} ({suffix})" if suffix else f"Closes {dl.strftime('%d %b')}"), days
            except ValueError:
                pass

        # 3. DD/MM/YYYY or DD-MM-YYYY
        m_dmy = re.search(r"\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b", phrase)
        if m_dmy:
            try:
                dl = date(int(m_dmy.group(3)), int(m_dmy.group(2)), int(m_dmy.group(1)))
                days = (dl - today).days
                if 0 <= days <= 45:
                    suffix = "Today" if days == 0 else ("Tomorrow" if days == 1 else (f"{days}d left" if days <= 14 else ""))
                    return (f"Closes {dl.strftime('%d %b')} ({suffix})" if suffix else f"Closes {dl.strftime('%d %b')}"), days
            except ValueError:
                pass

        # 4. "15 Dec" / "15 December 2026" / "Dec 15, 2026"
        m_dm = re.search(r"\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})(?:,?\s+(20\d{2}))?\b", phrase)
        m_md = re.search(r"\b([A-Za-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b", phrase)
        day_val = month_val = year_val = None
        if m_dm and m_dm.group(2).lower() in _MONTH_MAP:
            day_val = int(m_dm.group(1))
            month_val = _MONTH_MAP[m_dm.group(2).lower()]
            year_val = int(m_dm.group(3)) if m_dm.group(3) else today.year
        elif m_md and m_md.group(1).lower() in _MONTH_MAP:
            month_val = _MONTH_MAP[m_md.group(1).lower()]
            day_val = int(m_md.group(2))
            year_val = int(m_md.group(3)) if m_md.group(3) else today.year

        if day_val and month_val and year_val:
            try:
                dl = date(year_val, month_val, day_val)
                if (dl - today).days < -180:
                    dl = date(year_val + 1, month_val, day_val)
                days = (dl - today).days
                if 0 <= days <= 45:
                    suffix = "Today" if days == 0 else ("Tomorrow" if days == 1 else (f"{days}d left" if days <= 14 else ""))
                    return (f"Closes {dl.strftime('%d %b')} ({suffix})" if suffix else f"Closes {dl.strftime('%d %b')}"), days
            except ValueError:
                pass

    return None, None


def compute_freshness_meta(
    posted_date: Optional[str],
    description: str,
) -> Tuple[Optional[int], bool, Optional[str], Optional[int], bool, PriorityBucket]:
    """Compute posted_hours_ago, is_new_job, explicit deadline, and priority_bucket."""
    hours = _parse_posted_hours_ago(posted_date)
    is_new = hours is not None and hours <= 72
    dl_text, dl_days = _extract_explicit_deadline(description)
    is_closing = dl_days is not None and 0 <= dl_days <= 7

    bucket: PriorityBucket
    if is_new:
        bucket = "new"
    elif is_closing:
        bucket = "closing_soon"
    else:
        bucket = "other"
    return hours, is_new, dl_text, dl_days, is_closing, bucket


def _normalize_google_job(item: Dict[str, Any]) -> Optional[NormalizedPosting]:
    desc = _clean_text(item.get("description") or "")
    if len(desc) < 40:
        return None
    title = _clean_text(item.get("title") or "Untitled Role")
    company = _clean_text(item.get("company_name") or "Unknown Company")
    location = _clean_text(item.get("location") or "")
    apply_link, apply_options = _extract_apply_options(item)

    posted, is_remote, employment_type, salary_text, s_min_mo, s_max_mo, s_min_lpa, s_max_lpa = _parse_extensions_meta(item)
    via_raw = _clean_text(str(item.get("via") or ""))
    via_platform = re.sub(r"^via\s+", "", via_raw, flags=re.I).strip() or None
    thumb_raw = str(item.get("thumbnail") or "").strip()
    thumbnail = thumb_raw if thumb_raw.startswith("http") else None

    raw_id = str(item.get("job_id") or f"{title}|{company}|{location}")
    hours_ago, is_new, dl_text, dl_days, is_closing, bucket = compute_freshness_meta(posted, desc)
    return NormalizedPosting(
        job_id=_short_id(raw_id, "gj"),
        title=title,
        company=company,
        location=location,
        description=desc,
        apply_link=apply_link,
        source="google_jobs",
        posted_date=posted,
        experience_hint=employment_type,
        salary_text=salary_text,
        salary_min_monthly_inr=s_min_mo,
        salary_max_monthly_inr=s_max_mo,
        salary_min_lpa=s_min_lpa,
        salary_max_lpa=s_max_lpa,
        is_remote=is_remote,
        employment_type=employment_type,
        via_platform=via_platform,
        thumbnail=thumbnail,
        apply_options=apply_options,
        posted_hours_ago=hours_ago,
        is_new_job=is_new,
        deadline_text=dl_text,
        deadline_days_left=dl_days,
        is_closing_soon=is_closing,
        priority_bucket=bucket,
    )


def _is_remote_text(title: str, location: str, desc: str = "") -> bool:
    combined = f"{title} {location} {desc[:400]}".lower()
    return any(tok in combined for tok in ("work from home", "remote", "wfh", "anywhere"))


def _make_remote_aware_query_key(role: str, city: str, remote_only: bool) -> str:
    base = make_query_key(role, city)
    return f"{base}|remote" if remote_only else base


async def _fetch_google_jobs_batch(
    client: ScrapingdogClient,
    query: str,
    max_pages: int,
    cap_total: int,
    postings: List[NormalizedPosting],
    seen_keys: Set[str],
    ltype: Optional[str] = None,
    lrad: Optional[str] = None,
    chips: Optional[str] = None,
    force_refresh: bool = False,
) -> bool:
    """Fetch paginated Google Jobs results into postings list and return any_cached."""
    any_cached = False
    next_token: Optional[str] = None
    for _ in range(max_pages):
        if len(postings) >= cap_total:
            break
        gj_raw, gj_cached = await client.search_google_jobs(
            query=query,
            country="in",
            domain="google.co.in",
            next_page_token=next_token,
            ltype=ltype,
            lrad=lrad,
            chips=chips,
            force_refresh=force_refresh,
        )
        any_cached = any_cached or gj_cached
        if not isinstance(gj_raw, dict):
            break
        for item in gj_raw.get("jobs_results") or []:
            if len(postings) >= cap_total:
                break
            if not isinstance(item, dict):
                continue
            posting = _normalize_google_job(item)
            if posting is None:
                continue
            if ltype == "work_from_home" and not posting.is_remote:
                posting.is_remote = True
            dk = _dedupe_key(posting.title, posting.company)
            if dk not in seen_keys:
                seen_keys.add(dk)
                postings.append(posting)
        pag = gj_raw.get("scrapingdog_pagination") or {}
        next_token = pag.get("next_page_token") if isinstance(pag, dict) else None
        if not next_token:
            break
    return any_cached


_REFRESHING_KEYS: Set[str] = set()


async def _background_refresh_postings(
    role: str,
    city: str,
    target_count: int,
    remote_only: bool,
    query_key: str,
) -> None:
    if query_key in _REFRESHING_KEYS:
        return
    _REFRESHING_KEYS.add(query_key)
    try:
        await fetch_postings_for_role(
            role=role,
            city=city,
            target_count=target_count,
            force_refresh=True,
            remote_only=remote_only,
        )
    except Exception:
        pass
    finally:
        _REFRESHING_KEYS.discard(query_key)


async def fetch_postings_for_role(
    role: str,
    city: str = "Jaipur",
    target_count: int = 50,
    force_refresh: bool = False,
    remote_only: bool = False,
) -> Tuple[List[NormalizedPosting], bool]:
    """Fetch up to target_count postings combining Scrapingdog Google Jobs + LinkedIn Jobs.

    Prioritizes Scrapingdog Google Jobs (/google_jobs) for multi-portal coverage,
    INR salary/stipend bands, work-from-home detection, and direct apply options,
    complemented by LinkedIn Jobs (/jobs) depth.
    """
    query_key = _make_remote_aware_query_key(role, city, remote_only)
    if not force_refresh:
        cached = get_postings_cache(query_key)
        if isinstance(cached, dict) and isinstance(cached.get("postings"), list):
            return [NormalizedPosting(**p) for p in cached["postings"]], True

        # Stale-While-Revalidate: serve most recent snapshot immediately and refresh in background
        if not remote_only:
            stale = get_latest_postings_cache(role, city)
            if isinstance(stale, dict) and isinstance(stale.get("postings"), list) and stale["postings"]:
                asyncio.create_task(
                    _background_refresh_postings(
                        role=role,
                        city=city,
                        target_count=target_count,
                        remote_only=remote_only,
                        query_key=query_key,
                    )
                )
                return [NormalizedPosting(**p) for p in stale["postings"]], True

    client = ScrapingdogClient()
    postings: List[NormalizedPosting] = []
    seen_keys: Set[str] = set()
    any_cached = False

    try:
        if remote_only:
            # 1. Google Jobs Remote / Work-from-home queries (avoid broken upstream ltype param)
            c1 = await _fetch_google_jobs_batch(
                client=client,
                query=f"Remote {role} jobs India",
                max_pages=2,
                cap_total=min(target_count, 20),
                postings=postings,
                seen_keys=seen_keys,
                force_refresh=force_refresh,
            )
            any_cached = any_cached or c1
            if len(postings) < min(20, target_count) and city.strip().lower() != "india":
                c2 = await _fetch_google_jobs_batch(
                    client=client,
                    query=f"Work from home {role} jobs {city}",
                    max_pages=1,
                    cap_total=min(target_count, 20),
                    postings=postings,
                    seen_keys=seen_keys,
                    force_refresh=force_refresh,
                )
                any_cached = any_cached or c2

            from app.services.career_scraper import fetch_scraped_portal_postings

            scraped_rem, rem_sc_cached = await fetch_scraped_portal_postings(
                role=role,
                city=city,
                remote_only=True,
                limit_total=6,
                force_refresh=force_refresh,
            )
            any_cached = any_cached or rem_sc_cached
            for sp in scraped_rem:
                sp.is_remote = True
                dk = _dedupe_key(sp.title, sp.company)
                if dk not in seen_keys:
                    seen_keys.add(dk)
                    postings.append(sp)

            for p in postings:
                if _is_remote_text(p.title, p.location, p.description):
                    p.is_remote = True

            # Merge any already-cached remote postings for the same role/city
            base_cached = get_latest_postings_cache(role, city)
            if isinstance(base_cached, dict) and isinstance(base_cached.get("postings"), list):
                for raw_p in base_cached["postings"]:
                    if len(postings) >= target_count:
                        break
                    p = NormalizedPosting(**raw_p)
                    if p.is_remote or _is_remote_text(p.title, p.location, p.description):
                        p.is_remote = True
                        dk = _dedupe_key(p.title, p.company)
                        if dk not in seen_keys:
                            seen_keys.add(dk)
                            postings.append(p)
        else:
            # 1. Google Jobs co-lead (up to ~48% of target across 3 fast pages)
            gj_cap = min(target_count, max(18, int(target_count * 0.48)))
            try:
                c_gj = await _fetch_google_jobs_batch(
                    client=client,
                    query=f"{role} jobs in {city}",
                    max_pages=3,
                    cap_total=gj_cap,
                    postings=postings,
                    seen_keys=seen_keys,
                    force_refresh=force_refresh,
                )
                any_cached = any_cached or c_gj
            except ScrapingdogError:
                pass

            # 2. LinkedIn Jobs Search + Job Overview to reach target_count (reserve slots for scraped portals)
            li_needed = max(0, target_count - 12 - len(postings))
            if li_needed > 0:
                try:
                    li_candidates: List[Dict[str, Any]] = []
                    seen_li_ids: Set[str] = set()
                    li_candidate_cap = min(30, li_needed + 5)
                    for page in range(1, 4):
                        if len(li_candidates) >= li_candidate_cap:
                            break
                        raw, was_cached = await client.search_linkedin_jobs(
                            field=role, city=city, page=page, force_refresh=force_refresh
                        )
                        any_cached = any_cached or was_cached
                        items = raw if isinstance(raw, list) else (raw.get("jobs", []) if isinstance(raw, dict) else [])
                        if not items:
                            break
                        for item in items:
                            jid = str(item.get("job_id") or "").strip()
                            if jid and jid not in seen_li_ids:
                                seen_li_ids.add(jid)
                                li_candidates.append(item)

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
                        pos_title = _clean_text(ov.get("job_position") or meta.get("job_position") or role)
                        pos_loc = _clean_text(ov.get("job_location") or meta.get("job_location") or city)
                        emp_type = "Internship" if "intern" in pos_title.lower() else (
                            ov.get("Employment_type") or None
                        )
                        li_posted = meta.get("job_posting_date") or ov.get("job_posting_time")
                        hours_ago, is_new, dl_text, dl_days, is_closing, bucket = compute_freshness_meta(li_posted, desc)
                        return NormalizedPosting(
                            job_id=f"li_{jid}",
                            title=pos_title,
                            company=_clean_text(ov.get("company_name") or meta.get("company_name") or "Unknown Company"),
                            location=pos_loc,
                            description=desc,
                            apply_link=meta.get("job_link"),
                            source="linkedin",
                            posted_date=li_posted,
                            experience_hint=ov.get("Seniority_level"),
                            is_remote=_is_remote_text(pos_title, pos_loc),
                            employment_type=emp_type,
                            via_platform="LinkedIn",
                            posted_hours_ago=hours_ago,
                            is_new_job=is_new,
                            deadline_text=dl_text,
                            deadline_days_left=dl_days,
                            is_closing_soon=is_closing,
                            priority_bucket=bucket,
                        )

                    overview_results = await asyncio.gather(*[_fetch_overview(c) for c in li_candidates[:li_candidate_cap]])
                    for posting in overview_results:
                        if len(postings) >= target_count - 12:
                            break
                        if posting is None:
                            continue
                        dk = _dedupe_key(posting.title, posting.company)
                        if dk not in seen_keys:
                            seen_keys.add(dk)
                            postings.append(posting)
                except ScrapingdogError:
                    pass

            # 3. Enrich with Naukri.com, Internshala.com (/scrape) & Instagram Career Feeds (/instagram/posts)
            try:
                from app.services.career_scraper import fetch_scraped_portal_postings

                scraped_items, scraped_cached = await fetch_scraped_portal_postings(
                    role=role,
                    city=city,
                    remote_only=False,
                    limit_total=12,
                    force_refresh=force_refresh,
                )
                any_cached = any_cached or scraped_cached
                for sp in scraped_items:
                    dk = _dedupe_key(sp.title, sp.company)
                    if dk not in seen_keys:
                        seen_keys.add(dk)
                        postings.append(sp)
            except Exception:
                pass

            # 4. If still under target_count, widen Google Jobs to India fresher/intern
            if len(postings) < target_count and city.strip().lower() != "india":
                try:
                    c_india = await _fetch_google_jobs_batch(
                        client=client,
                        query=f"{role} fresher intern jobs India",
                        max_pages=3,
                        cap_total=target_count,
                        postings=postings,
                        seen_keys=seen_keys,
                        force_refresh=force_refresh,
                    )
                    any_cached = any_cached or c_india
                except ScrapingdogError:
                    pass

    except ScrapingdogError:
        if not postings:
            fallback = get_latest_postings_cache(role, city)
            if isinstance(fallback, dict) and isinstance(fallback.get("postings"), list):
                loaded = [NormalizedPosting(**p) for p in fallback["postings"]]
                if remote_only:
                    filtered: List[NormalizedPosting] = []
                    for p in loaded:
                        if p.is_remote or _is_remote_text(p.title, p.location, p.description):
                            p.is_remote = True
                            filtered.append(p)
                    loaded = filtered
                return loaded, True
            raise

    postings = postings[:target_count]
    if postings:
        set_postings_cache(
            query_key,
            {
                "schema_version": 2,
                "role": role,
                "city": city,
                "remote_only": remote_only,
                "count": len(postings),
                "postings": [p.model_dump() for p in postings],
            },
        )
    return postings, False
