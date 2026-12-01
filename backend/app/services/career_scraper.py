import asyncio
from datetime import datetime, timezone
import hashlib
from html import unescape
import json
import re
from typing import Any, Dict, List, Optional, Set, Tuple
from urllib.parse import urljoin, urlparse

from app.models import (
    ApplyOption,
    CareerScanRequest,
    CareerScanResponse,
    DiscoveredIgAccount,
    InstagramProfileSummary,
    NormalizedPosting,
    ScannedOpportunity,
)
from app.services.jobs import _clean_text, _dedupe_key, _format_compact_inr, compute_freshness_meta
from app.services.scrapingdog import ScrapingdogClient, ScrapingdogError
from app.services.skills import extract_skills_deterministic, is_intern_posting, normalize_skill_list


HIRING_CAPTION_WORDS = (
    "hiring",
    "we are hiring",
    "we're hiring",
    "intern",
    "internship",
    "job",
    "jobs",
    "vacancy",
    "opening",
    "openings",
    "apply",
    "stipend",
    "lpa",
    "ctc",
    "fresher",
    "off-campus",
    "off campus",
    "walk-in",
    "recruit",
    "career",
    "developer",
    "engineer",
    "analyst",
)

# Curated active Indian tech & fresher hiring Instagram IDs (empirically verified structured job posts)
DEFAULT_CAREER_IG_HANDLES: List[str] = ["tech_jobs.hub", "career_junction_"]

FLUFF_OR_CLOSED_RE = re.compile(
    r"(hiring\s+closed|happy\s+independence|happy\s+diwali|office\s+humour|office\s+memes|linkedin\s+hacks|funny\s+office|telegram:\s*join\s+group|comment\s+[\"']?(?:jobs?|yes|link|apply)[\"']?\s*(?:and\s+we'?ll\s+dm|i\s+will\s+share|for\s+link)|check\s+the\s+link\s+in\s+bio|tired\s+of\s+sending\s+resumes|top\s+jobs\s+to\s+apply\s+this\s+week|swipe\s*[→-])",
    re.I,
)

IG_PROFILE_BIO_TITLE_RE = re.compile(
    r"(\(@[A-Za-z0-9_.]+\)\s*[-–|]\s*Instagram|^for\s+applying,?\s*check\s+the\s+link|\bfollowers,\s+\d+\s+following\b)",
    re.I,
)

_ROLE_SYNONYMS: Dict[str, Tuple[str, ...]] = {
    "web": ("web", "frontend", "front-end", "full stack", "fullstack", "react", "next.js", "nextjs", "node.js", "nodejs", "javascript", "html", "css", "wordpress", "mern"),
    "frontend": ("frontend", "front-end", "web", "react", "next.js", "nextjs", "angular", "vue", "javascript", "typescript", "html", "css", "ui"),
    "backend": ("backend", "back-end", "node", "python", "django", "fastapi", "java", "spring", "api", "sql", "microservices"),
    "full": ("full stack", "fullstack", "mern", "mean", "web", "frontend", "backend", "react", "node"),
    "developer": ("developer", "engineer", "programmer", "sde", "dev"),
    "engineer": ("engineer", "developer", "sde", "programmer"),
    "python": ("python", "django", "fastapi", "flask"),
    "data": ("data", "analyst", "analytics", "sql", "power bi", "tableau", "python", "excel", "pandas"),
    "analyst": ("analyst", "analytics", "bi", "sql", "excel", "power bi", "tableau"),
    "machine": ("machine learning", "ml", "ai", "deep learning", "nlp", "pytorch", "tensorflow"),
    "devops": ("devops", "cloud", "aws", "docker", "kubernetes", "ci/cd", "terraform", "linux"),
    "cloud": ("cloud", "aws", "azure", "gcp", "devops", "kubernetes", "docker"),
    "android": ("android", "kotlin", "flutter", "react native", "mobile"),
    "qa": ("qa", "testing", "tester", "automation", "selenium", "playwright", "cypress"),
    "ui": ("ui", "ux", "figma", "design", "designer"),
    "cybersecurity": ("cyber", "security", "soc", "infosec", "pentest"),
}


def _role_relevance_score(title: str, description: str, role_hint: str, city_hint: str = "") -> float:
    """Score how relevant a scraped posting is to the target role and city."""
    role_clean = _clean_text(role_hint).lower()
    if not role_clean:
        return 1.0
    title_l = (title or "").lower()
    desc_l = (description or "").lower()
    combined = f"{title_l} {desc_l}"

    score = 0.0
    if role_clean in title_l:
        score += 8.0
    elif role_clean in desc_l:
        score += 4.0

    raw_tokens = [t for t in re.findall(r"[a-z0-9+#.]+", role_clean) if len(t) >= 2 and t not in ("and", "for", "the", "with")]
    expanded_tokens: Set[str] = set(raw_tokens)
    for tok in raw_tokens:
        expanded_tokens.update(_ROLE_SYNONYMS.get(tok, ()))

    for tok in expanded_tokens:
        if len(tok) <= 2 and tok not in ("qa", "ui", "ux", "ml", "ai", "bi"):
            continue
        if re.search(rf"\b{re.escape(tok)}\b", title_l):
            score += 2.5 if tok in raw_tokens else 1.5
        elif re.search(rf"\b{re.escape(tok)}\b", desc_l):
            score += 1.0 if tok in raw_tokens else 0.5

    city_clean = _clean_text(city_hint).lower()
    if city_clean and city_clean not in ("india", "remote", "remote india"):
        if city_clean in combined or "remote" in combined or "work from home" in combined:
            score += 1.0

    # Down-rank generic multi-role listicles unless they actually match role tokens
    if re.search(r"^(?:\d+\s+entry-level|multiple\s+companies|top\s+jobs|comment\s+)", title_l):
        score -= 3.0

    return round(score, 2)


def _strip_html(raw: str) -> str:
    txt = re.sub(r"<script.*?</script>|<style.*?</style>", " ", raw or "", flags=re.S | re.I)
    txt = re.sub(r"<[^>]+>", " ", txt)
    return _clean_text(unescape(txt))


def _short_id(prefix: str, seed: str) -> str:
    return f"{prefix}_{hashlib.sha1(seed.encode('utf-8')).hexdigest()[:12]}"


def _parse_indian_salary_string(raw: str) -> Tuple[Optional[str], Optional[int], Optional[int], Optional[float], Optional[float]]:
    """Parse Naukri '3-5 Lacs PA' or Internshala '₹ 5,000 - 7,000 /month' into canonical INR fields."""
    clean = _clean_text(raw)
    if not clean:
        return None, None, None, None, None
    low = clean.lower()
    if "not disclosed" in low or "unpaid" in low:
        return (clean if "unpaid" in low else None), None, None, None, None

    # Pattern 1: X-Y Lacs PA / LPA
    m_lac = re.findall(r"(\d+(?:\.\d+)?)\s*(?:[-–to]+\s*(\d+(?:\.\d+)?))?\s*(?:lacs?|lakhs?|lpa)\b", low)
    if m_lac and ("pa" in low or "annum" in low or "lpa" in low or "lac" in low or "lakh" in low):
        lo_lpa = float(m_lac[0][0])
        hi_lpa = float(m_lac[0][1]) if m_lac[0][1] else lo_lpa
        if 0.5 <= hi_lpa <= 120:
            fmt = f"₹{lo_lpa:g}L–₹{hi_lpa:g}L/yr" if hi_lpa > lo_lpa else f"₹{lo_lpa:g}L/yr"
            return fmt, None, None, lo_lpa, hi_lpa

    # Pattern 2: Monthly stipend / salary (₹ 5,000 - 7,000 /month or 15k/mo)
    if "month" in low or "/mo" in low or "stipend" in low:
        nums = re.findall(r"(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?", low)
        vals: List[int] = []
        for num_s, k_flag in nums:
            try:
                v = float(num_s.replace(",", ""))
            except ValueError:
                continue
            if k_flag == "k":
                v *= 1000.0
            if 500 <= v <= 300_000:
                vals.append(int(round(v)))
        if vals:
            lo_m, hi_m = min(vals), max(vals)
            fmt = (
                f"{_format_compact_inr(lo_m)}–{_format_compact_inr(hi_m)}/mo"
                if hi_m > lo_m
                else f"{_format_compact_inr(lo_m)}/mo"
            )
            return fmt, lo_m, hi_m, None, None

    return None, None, None, None, None


def _naukri_url(role: str, city: str, remote_only: bool = False) -> str:
    role_slug = re.sub(r"[^a-z0-9]+", "-", role.lower()).strip("-")
    if remote_only or city.strip().lower() in ("india", "remote india", "remote"):
        return f"https://www.naukri.com/remote-{role_slug}-jobs" if remote_only else f"https://www.naukri.com/{role_slug}-jobs"
    city_slug = re.sub(r"[^a-z0-9]+", "-", city.lower()).strip("-")
    return f"https://www.naukri.com/{role_slug}-jobs-in-{city_slug}"


def _internshala_url(role: str, remote_only: bool = False) -> str:
    low = role.lower()
    if "data" in low or "analyst" in low:
        slug = "data-science" if "scien" in low else "analytics"
    elif "python" in low:
        slug = "python-django"
    elif "backend" in low:
        slug = "backend-development"
    elif "full stack" in low or "fullstack" in low:
        slug = "full-stack-development"
    elif "android" in low or "flutter" in low or "mobile" in low:
        slug = "mobile-app-development"
    elif "ui" in low or "ux" in low or "design" in low:
        slug = "ui-ux-design"
    elif "software" in low:
        slug = "software-development"
    else:
        slug = "web-development"

    if remote_only:
        return f"https://internshala.com/internships/work-from-home-{slug}-internships/"
    return f"https://internshala.com/internships/{slug}-internship/"


def parse_naukri_html(html: str, fallback_city: str = "India", limit: int = 12) -> List[NormalizedPosting]:
    """Parse live Naukri job tuples returned by Scrapingdog /scrape?dynamic=true."""
    if not html:
        return []
    blocks = re.split(r'(?=<div[^>]+class="[^"]*cust-job-tuple[^"]*")', html)
    if len(blocks) <= 1:
        blocks = re.split(r'(?=<div[^>]+class="[^"]*srp-jobtuple-wrapper[^"]*")', html)

    out: List[NormalizedPosting] = []
    seen: Set[str] = set()
    for blk in blocks[1:]:
        t_m = re.search(r'<a[^>]+class="[^"]*title[^"]*"[^>]*href="([^"]*)"[^>]*>(.*?)</a>', blk, flags=re.S | re.I)
        if not t_m:
            continue
        title = _strip_html(t_m.group(2))
        href = unescape(t_m.group(1).strip())
        if not title or len(title) < 3:
            continue
        if href.startswith("/"):
            href = urljoin("https://www.naukri.com", href)

        c_m = re.search(r'class="[^"]*comp-name[^"]*"[^>]*>(.*?)</(?:a|span)>', blk, flags=re.S | re.I)
        company = _strip_html(c_m.group(1)) if c_m else "Naukri Employer"

        l_m = re.search(r'class="[^"]*locWdth[^"]*"[^>]*>(.*?)</span>', blk, flags=re.S | re.I)
        location = _strip_html(l_m.group(1)) if l_m else fallback_city

        s_m = re.search(r'class="[^"]*sal-wrap[^"]*"[^>]*>(.*?)</span>\s*</span>', blk, flags=re.S | re.I)
        sal_raw = _strip_html(s_m.group(1)) if s_m else ""
        sal_text, s_min_mo, s_max_mo, s_min_lpa, s_max_lpa = _parse_indian_salary_string(sal_raw)

        e_m = re.search(r'class="[^"]*expwdth[^"]*"[^>]*>(.*?)</span>', blk, flags=re.S | re.I)
        exp_hint = _strip_html(e_m.group(1)) if e_m else None

        p_m = re.search(r'class="[^"]*job-post-day[^"]*"[^>]*>(.*?)</span>', blk, flags=re.S | re.I)
        posted = _strip_html(p_m.group(1)) if p_m else None

        d_m = re.search(r'class="[^"]*job-desc[^"]*"[^>]*>(.*?)</div>', blk, flags=re.S | re.I)
        desc_txt = _strip_html(d_m.group(1)) if d_m else ""
        tags = [_strip_html(x) for x in re.findall(r'<li[^>]+class="[^"]*tag-li[^"]*"[^>]*>(.*?)</li>', blk, flags=re.S | re.I)]
        tag_line = f" Key Skills: {', '.join(t for t in tags if t)}." if tags else ""
        full_desc = _clean_text(f"{title} at {company} ({location}). {desc_txt}{tag_line}")

        dk = _dedupe_key(title, company)
        if dk in seen:
            continue
        seen.add(dk)

        hours_ago, is_new, dl_text, dl_days, is_closing, bucket = compute_freshness_meta(posted, full_desc)
        is_rem = any(w in f"{title} {location} {full_desc[:180]}".lower() for w in ("remote", "work from home", "wfh"))
        emp_type = "Internship" if is_intern_posting(title, full_desc) else "Full-time"

        out.append(
            NormalizedPosting(
                job_id=_short_id("nk", href or f"{title}|{company}"),
                title=title,
                company=company,
                location=location or fallback_city,
                description=full_desc,
                apply_link=href or None,
                source="naukri",
                posted_date=posted,
                experience_hint=exp_hint,
                salary_text=sal_text,
                salary_min_monthly_inr=s_min_mo,
                salary_max_monthly_inr=s_max_mo,
                salary_min_lpa=s_min_lpa,
                salary_max_lpa=s_max_lpa,
                is_remote=is_rem,
                employment_type=emp_type,
                via_platform="Naukri.com",
                apply_options=[ApplyOption(platform="Naukri.com", link=href)] if href else [],
                posted_hours_ago=hours_ago,
                is_new_job=is_new,
                deadline_text=dl_text,
                deadline_days_left=dl_days,
                is_closing_soon=is_closing,
                priority_bucket=bucket,
            )
        )
        if len(out) >= limit:
            break
    return out


def parse_internshala_html(html: str, fallback_city: str = "India", limit: int = 12) -> List[NormalizedPosting]:
    """Parse live Internshala listings returned by Scrapingdog /scrape."""
    if not html:
        return []
    blocks = re.split(r"(?=data-href=['\"]/(?:internship|job)/detail/)", html)
    out: List[NormalizedPosting] = []
    seen: Set[str] = set()

    for blk in blocks[1:]:
        t_m = re.search(r'class="[^"]*job-title-href[^"]*"[^>]*href="([^"]*)"[^>]*>(.*?)</a>', blk, flags=re.S | re.I)
        if not t_m:
            continue
        href_rel = unescape(t_m.group(1).strip())
        href = urljoin("https://internshala.com", href_rel)
        title = _strip_html(t_m.group(2))
        if not title:
            continue

        c_m = re.search(r'class="[^"]*company-name[^"]*"[^>]*>(.*?)</p>', blk, flags=re.S | re.I)
        company = _strip_html(c_m.group(1)) if c_m else "Internshala Employer"

        l_m = re.search(r'class="[^"]*locations[^"]*"[^>]*>(.*?)</div>', blk, flags=re.S | re.I)
        location = _strip_html(l_m.group(1)) if l_m else fallback_city

        s_m = re.search(r"class=['\"][^'\"]*stipend[^'\"]*['\"][^>]*>(.*?)</span>", blk, flags=re.S | re.I)
        stipend_raw = _strip_html(s_m.group(1)) if s_m else ""
        sal_text, s_min_mo, s_max_mo, s_min_lpa, s_max_lpa = _parse_indian_salary_string(stipend_raw)

        p_m = re.search(r'class="[^"]*status-(?:success|info|inactive)[^"]*"[^>]*>(.*?)</div>', blk, flags=re.S | re.I)
        posted = _strip_html(p_m.group(1)) if p_m else None

        is_rem = any(w in f"{title} {location} {href_rel}".lower() for w in ("work from home", "remote", "wfh"))
        emp_type = "Internship" if "/internship/" in href_rel.lower() or "intern" in title.lower() else "Full-time"
        # Include slug words & title to improve skill detection (e.g. web-development, python-django)
        slug_hint = href_rel.split("/")[-1].replace("-", " ")
        full_desc = _clean_text(
            f"{title} {emp_type} at {company} ({location}). Stipend/Pay: {stipend_raw or 'As listed'}. Profile focus: {slug_hint}"
        )

        dk = _dedupe_key(title, company)
        if dk in seen:
            continue
        seen.add(dk)

        hours_ago, is_new, dl_text, dl_days, is_closing, bucket = compute_freshness_meta(posted, full_desc)
        out.append(
            NormalizedPosting(
                job_id=_short_id("insh", href),
                title=title if "intern" in title.lower() else f"{title} Intern",
                company=company,
                location=location or ("Work from home" if is_rem else fallback_city),
                description=full_desc,
                apply_link=href,
                source="internshala",
                posted_date=posted,
                experience_hint="Internship / Fresher",
                salary_text=sal_text,
                salary_min_monthly_inr=s_min_mo,
                salary_max_monthly_inr=s_max_mo,
                salary_min_lpa=s_min_lpa,
                salary_max_lpa=s_max_lpa,
                is_remote=is_rem,
                employment_type=emp_type,
                via_platform="Internshala",
                apply_options=[ApplyOption(platform="Internshala", link=href)],
                posted_hours_ago=hours_ago,
                is_new_job=is_new,
                deadline_text=dl_text,
                deadline_days_left=dl_days,
                is_closing_soon=is_closing,
                priority_bucket=bucket,
            )
        )
        if len(out) >= limit:
            break
    return out


def _domain_company_name(url: str) -> str:
    host = (urlparse(url).hostname or "").lower().replace("www.", "")
    base = host.split(".")[0] if host else "Career Portal"
    return base.replace("-", " ").title()


def parse_generic_career_html(
    html: str,
    target_url: str,
    role_hint: str = "",
    city_hint: str = "India",
    limit: int = 15,
) -> List[NormalizedPosting]:
    """Universal extractor for ANY .com job portal or company career page using JSON-LD + job-link heuristics."""
    if not html:
        return []
    lower_url = target_url.lower()
    if "naukri.com" in lower_url:
        nk = parse_naukri_html(html, fallback_city=city_hint, limit=limit)
        if nk:
            return nk
    if "internshala.com" in lower_url:
        insh = parse_internshala_html(html, fallback_city=city_hint, limit=limit)
        if insh:
            return insh

    default_comp = _domain_company_name(target_url)
    out: List[NormalizedPosting] = []
    seen: Set[str] = set()

    # 1. Schema.org JobPosting JSON-LD (used by modern ATS, Workday, Greenhouse, Unstop, Indeed, career sites)
    ld_blocks = re.findall(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', html, flags=re.S | re.I)
    jsonld_nodes: List[dict] = []
    for raw_ld in ld_blocks:
        try:
            parsed = json.loads(raw_ld.strip())
        except Exception:
            continue
        stack = parsed if isinstance(parsed, list) else [parsed]
        for node in stack:
            if isinstance(node, dict):
                if isinstance(node.get("@graph"), list):
                    jsonld_nodes.extend([g for g in node["@graph"] if isinstance(g, dict)])
                jsonld_nodes.append(node)

    for node in jsonld_nodes:
        t = str(node.get("@type") or "").lower()
        if "jobposting" not in t:
            continue
        title = _clean_text(str(node.get("title") or ""))
        if not title:
            continue
        org = node.get("hiringOrganization")
        company = _clean_text(str(org.get("name") if isinstance(org, dict) else org or default_comp))
        loc_raw = node.get("jobLocation")
        loc_txt = city_hint
        if isinstance(loc_raw, dict):
            addr = loc_raw.get("address") or {}
            if isinstance(addr, dict):
                loc_txt = _clean_text(str(addr.get("addressLocality") or addr.get("addressRegion") or city_hint))
        desc = _strip_html(str(node.get("description") or title))
        apply_u = str(node.get("url") or target_url)
        posted = str(node.get("datePosted") or "")[:10] or None
        hours_ago, is_new, dl_text, dl_days, is_closing, bucket = compute_freshness_meta(posted, desc)
        dk = _dedupe_key(title, company)
        if dk in seen:
            continue
        seen.add(dk)
        out.append(
            NormalizedPosting(
                job_id=_short_id("web", apply_u or f"{title}|{company}"),
                title=title,
                company=company,
                location=loc_txt,
                description=desc[:1500],
                apply_link=apply_u,
                source="web_scrape",
                posted_date=posted,
                is_remote="remote" in f"{title} {loc_txt} {desc[:200]}".lower()
                or str(node.get("jobLocationType") or "").upper() == "TELECOMMUTE",
                employment_type=str(node.get("employmentType") or ("Internship" if is_intern_posting(title, desc) else "Full-time")),
                via_platform=urlparse(target_url).hostname or "Career Site",
                apply_options=[ApplyOption(platform=default_comp, link=apply_u)],
                posted_hours_ago=hours_ago,
                is_new_job=is_new,
                deadline_text=dl_text,
                deadline_days_left=dl_days,
                is_closing_soon=is_closing,
                priority_bucket=bucket,
            )
        )
        if len(out) >= limit:
            return out

    # 2. Universal Job/Career Anchor Heuristic for arbitrary .com career & job portal pages
    job_anchor_re = re.compile(
        r'<a\b([^>]*href=["\']([^"\']+)["\'][^>]*)>(.*?)</a>',
        flags=re.S | re.I,
    )
    career_kw_re = re.compile(
        r"(engineer|developer|intern|analyst|designer|scientist|architect|devops|qa|tester|full[\s-]?stack|frontend|backend|python|react|java|cloud|data|product)",
        flags=re.I,
    )
    href_job_re = re.compile(r"/(job|jobs|career|careers|opening|openings|position|positions|intern|internship|role)/", re.I)

    ats_detail_re = re.compile(
        r"(?:job-?boards\.greenhouse\.io/.+/jobs/\d+|boards\.greenhouse\.io/.+/jobs/\d+|jobs\.lever\.co/[^/]+/[0-9a-f-]{8,}|jobs\.ashbyhq\.com/[^/]+/[0-9a-f-]{8,}|myworkdayjobs\.com/.+/job/|smartrecruiters\.com/.+/\d+)",
        re.I,
    )

    for m in job_anchor_re.finditer(html):
        if len(out) >= limit:
            break
        href = unescape(m.group(2).strip())
        anchor_text = _strip_html(m.group(3))
        if not anchor_text or len(anchor_text) < 4 or len(anchor_text) > 120:
            continue
        if href.startswith("#") or href.lower().startswith("javascript:") or href.lower().startswith("mailto:"):
            continue
        is_ats_detail = bool(ats_detail_re.search(href))
        is_job_href = is_ats_detail or bool(href_job_re.search(href)) or any(
            ats in href.lower() for ats in ("greenhouse.io", "lever.co", "ashbyhq", "workday", "smartrecruiters")
        )
        if not is_job_href and not career_kw_re.search(anchor_text):
            continue
        if any(skip in anchor_text.lower() for skip in ("login", "sign up", "register", "privacy", "terms", "cookie", "home", "about us", "create alert", "view open")):
            continue
        if not is_ats_detail and not (career_kw_re.search(anchor_text) or "hiring" in anchor_text.lower()):
            continue

        full_href = urljoin(target_url, href)
        start = max(0, m.start() - 120)
        end = min(len(html), m.end() + 260)
        snippet = _strip_html(html[start:end])
        sal_text, s_min_mo, s_max_mo, s_min_lpa, s_max_lpa = _parse_indian_salary_string(snippet)
        dk = _dedupe_key(anchor_text, default_comp)
        if dk in seen:
            continue
        seen.add(dk)

        out.append(
            NormalizedPosting(
                job_id=_short_id("web", full_href),
                title=anchor_text,
                company=default_comp,
                location="Remote" if "remote" in snippet.lower() else city_hint,
                description=snippet[:1200],
                apply_link=full_href,
                source="web_scrape",
                salary_text=sal_text,
                salary_min_monthly_inr=s_min_mo,
                salary_max_monthly_inr=s_max_mo,
                salary_min_lpa=s_min_lpa,
                salary_max_lpa=s_max_lpa,
                is_remote="remote" in f"{anchor_text} {snippet}".lower(),
                employment_type="Internship" if is_intern_posting(anchor_text, snippet) else "Career Role",
                via_platform=urlparse(target_url).hostname or default_comp,
                apply_options=[ApplyOption(platform=default_comp, link=full_href)],
            )
        )

    # 3. Last fallback: if it's a single specific job detail / career overview .com page with skills
    if not out:
        page_text = _strip_html(html)[:6000]
        req_sk, _, _ = extract_skills_deterministic(role_hint, page_text, max_required=15)
        if req_sk or len(page_text) > 200:
            title_m = re.search(r"<title[^>]*>(.*?)</title>", html, flags=re.S | re.I)
            page_title = _strip_html(title_m.group(1))[:90] if title_m else f"{default_comp} Careers"
            out.append(
                NormalizedPosting(
                    job_id=_short_id("web", target_url),
                    title=page_title or f"{default_comp} Careers",
                    company=default_comp,
                    location=city_hint,
                    description=page_text[:1500],
                    apply_link=target_url,
                    source="web_scrape",
                    via_platform=urlparse(target_url).hostname or default_comp,
                    apply_options=[ApplyOption(platform=default_comp, link=target_url)],
                )
            )
    return out


def _extract_structured_ig_fields(
    caption: str,
    fallback_company: str,
    fallback_location: str,
) -> Tuple[str, str, str, Optional[str], bool]:
    """Extract (title, company, location, external_apply_url, is_strong_job_post) from IG caption."""
    lines = [_clean_text(ln) for ln in caption.splitlines() if _clean_text(ln)]
    company = fallback_company
    title = ""
    location = fallback_location
    ext_apply: Optional[str] = None

    m_comp = re.search(r"(?:company|organization)\s*[:\-]\s*([^\n|🏢📍💼]+)", caption, re.I)
    if m_comp:
        c_val = _clean_text(m_comp.group(1))
        if 2 <= len(c_val) <= 60:
            company = c_val

    m_role = re.search(r"(?:role|position|job\s*title|opening)\s*[:\-]\s*([^\n|🏢📍💼]+)", caption, re.I)
    if m_role:
        r_val = _clean_text(m_role.group(1))
        if 3 <= len(r_val) <= 85:
            title = r_val

    # Pattern like "LAM Research Hiring | Software Engineer" or "IBM Hiring – Associate System Engineer"
    if not title and lines:
        head = re.sub(r"^[^\w@#]+", "", lines[0]).strip()
        m_pipe = re.match(r"^([A-Za-z0-9 .&]{2,35}?)\s+(?:is\s+)?hiring\s*[|\-–:]+\s*(.+)$", head, re.I)
        if m_pipe:
            company = _clean_text(m_pipe.group(1)) or company
            title = _clean_text(m_pipe.group(2))[:90]
        else:
            title = head[:95]

    m_loc = re.search(r"(?:location|city)\s*[:\-]\s*([^\n|🏢📍💼]+)", caption, re.I)
    if m_loc:
        l_val = _clean_text(m_loc.group(1))
        if 2 <= len(l_val) <= 50:
            location = l_val

    for u in re.findall(r"https?://[^\s,)\"']+", caption):
        if "instagram.com" not in u.lower():
            ext_apply = u
            break

    low = caption.lower()
    has_strong_signal = bool(m_comp or m_role) or any(
        k in low for k in ("we are hiring", "we're hiring", "is hiring", "off-campus drive", "off campus drive", "walk-in drive", "apply link", "share your cv", "direct referral")
    )
    if FLUFF_OR_CLOSED_RE.search(caption):
        has_strong_signal = False
    return (title or f"{company} Tech Opening"), company, location, ext_apply, has_strong_signal


def parse_instagram_career_data(
    profile_raw: Any,
    posts_raw: Any,
    username: str,
    limit: int = 10,
) -> Tuple[Optional[InstagramProfileSummary], List[str], List[NormalizedPosting]]:
    """Extract career bio links & structured hiring/internship posts from Scrapingdog Instagram APIs."""
    clean_user = username.strip().lstrip("@").lower()
    profile_summary: Optional[InstagramProfileSummary] = None
    career_urls: List[str] = []

    if isinstance(profile_raw, dict) and profile_raw.get("username"):
        bio_links_raw = profile_raw.get("bio_links") or []
        ext_urls: List[str] = []
        if isinstance(bio_links_raw, list):
            for b in bio_links_raw:
                if isinstance(b, dict) and isinstance(b.get("url"), str):
                    u = b["url"].strip()
                    if u.startswith("http") and u not in ext_urls:
                        ext_urls.append(u)
        bio_txt = str(profile_raw.get("bio") or "").strip()
        for url_m in re.findall(r"https?://[^\s,)\"']+", bio_txt):
            if url_m not in ext_urls:
                ext_urls.append(url_m)

        career_urls = [
            u for u in ext_urls
            if not any(blk in u.lower() for blk in ("instagram.com", "facebook.com", "wa.me", "youtube.com"))
        ]
        profile_summary = InstagramProfileSummary(
            username=str(profile_raw.get("username") or clean_user),
            full_name=str(profile_raw.get("full_name") or clean_user).strip(),
            bio=bio_txt,
            followers_count=int(profile_raw.get("followers_count") or 0),
            profile_pic_url=str(profile_raw.get("profile_pic_url_hd") or profile_raw.get("profile_pic_url") or "") or None,
            external_urls=ext_urls,
            is_verified=bool(profile_raw.get("is_verified")),
        )

    posts_list: List[dict] = []
    if isinstance(posts_raw, dict) and isinstance(posts_raw.get("posts_data"), list):
        posts_list = [p for p in posts_raw["posts_data"] if isinstance(p, dict)]

    display_profile = profile_summary.full_name if profile_summary and profile_summary.full_name else f"@{clean_user}"
    strong_jobs: List[NormalizedPosting] = []
    soft_jobs: List[NormalizedPosting] = []

    for p in posts_list:
        caption = str(p.get("caption") or "").strip()
        if len(caption) < 25 or FLUFF_OR_CLOSED_RE.search(caption):
            continue
        shortcode = str(p.get("shortcode") or "").strip()
        post_url = f"https://www.instagram.com/p/{shortcode}/" if shortcode else f"https://www.instagram.com/{clean_user}/"

        ts_val = p.get("timestamp")
        posted_str: Optional[str] = None
        if isinstance(ts_val, (int, float)) and ts_val > 1_000_000_000:
            try:
                dt = datetime.fromtimestamp(float(ts_val), tz=timezone.utc)
                posted_str = dt.strftime("%Y-%m-%d")
            except Exception:
                posted_str = None

        loc_raw = p.get("location")
        fallback_loc = (
            str(loc_raw.get("name"))
            if isinstance(loc_raw, dict) and loc_raw.get("name")
            else ("Remote / India" if "remote" in caption.lower() or "work from home" in caption.lower() else "India")
        )

        title, company, location, ext_apply, is_strong = _extract_structured_ig_fields(
            caption, display_profile, fallback_loc
        )
        sal_text, s_min_mo, s_max_mo, s_min_lpa, s_max_lpa = _parse_indian_salary_string(caption)
        hours_ago, is_new, dl_text, dl_days, is_closing, bucket = compute_freshness_meta(posted_str, caption)

        apply_opts: List[ApplyOption] = []
        if ext_apply:
            apply_opts.append(ApplyOption(platform="Direct Apply Link", link=ext_apply))
        apply_opts.append(ApplyOption(platform=f"Instagram @{clean_user}", link=post_url))
        if career_urls:
            apply_opts.append(ApplyOption(platform="Bio Career Page", link=career_urls[0]))

        enriched_desc = _clean_text(f"{caption} (Instagram @{clean_user})")
        item = NormalizedPosting(
            job_id=_short_id("ig", shortcode or post_url + title),
            title=title,
            company=company,
            location=location,
            description=enriched_desc[:1600],
            apply_link=ext_apply or post_url,
            source="instagram",
            posted_date=posted_str,
            salary_text=sal_text,
            salary_min_monthly_inr=s_min_mo,
            salary_max_monthly_inr=s_max_mo,
            salary_min_lpa=s_min_lpa,
            salary_max_lpa=s_max_lpa,
            is_remote="remote" in f"{title} {location} {caption[:250]}".lower() or "work from home" in caption.lower(),
            employment_type="Internship" if is_intern_posting(title, caption) else "Full-time / Hiring",
            via_platform=f"Instagram @{clean_user}",
            thumbnail=str(p.get("thumbnail") or p.get("display_url") or "") or None,
            apply_options=apply_opts,
            posted_hours_ago=hours_ago,
            is_new_job=is_new,
            deadline_text=dl_text,
            deadline_days_left=dl_days,
            is_closing_soon=is_closing,
            priority_bucket=bucket,
        )

        if is_strong:
            strong_jobs.append(item)
        elif any(w in caption.lower() for w in HIRING_CAPTION_WORDS):
            soft_jobs.append(item)

    selected = (strong_jobs + soft_jobs)[:limit]
    return profile_summary, career_urls, selected


async def discover_instagram_hiring_sources(
    query: str,
    city_hint: str = "India",
    client: Optional[ScrapingdogClient] = None,
    force_refresh: bool = False,
) -> Tuple[List[DiscoveredIgAccount], List[NormalizedPosting], bool]:
    """Dynamically search Instagram IDs (@handles) & live hiring posts via Scrapingdog /google + /instagram/posts."""
    sd = client or ScrapingdogClient(timeout=22.0)
    clean_q = _clean_text(query) or "software developer"
    city_part = "" if city_hint.lower() in ("india", "remote india") else f" {city_hint}"

    q_accounts = f'site:instagram.com ("offcampus" OR "hiring alerts" OR "tech jobs" OR "freshers jobs") {clean_q} india'
    q_posts = f'site:instagram.com ("we are hiring" OR "is hiring" OR "internship") {clean_q}{city_part} india'

    res_acc, res_posts = await asyncio.gather(
        sd.search_google(q_accounts, country="in", domain="google.co.in", force_refresh=force_refresh),
        sd.search_google(q_posts, country="in", domain="google.co.in", force_refresh=force_refresh),
        return_exceptions=True,
    )

    accounts: List[DiscoveredIgAccount] = []
    seen_handles: Set[str] = set()
    post_items: List[NormalizedPosting] = []
    seen_posts: Set[str] = set()
    any_cached = False

    def _clean_ig_link(raw_link: str, displayed_link: str) -> str:
        if "instagram.com/" in raw_link and "google.com/url" not in raw_link:
            return raw_link
        m_reel = re.search(r"reel\s*›\s*([A-Za-z0-9_-]{8,15})\b", displayed_link or "", re.I)
        if m_reel:
            return f"https://www.instagram.com/reel/{m_reel.group(1)}/"
        m_sc = re.search(r"›\s*([A-Za-z0-9_-]{8,15})\b", displayed_link or "")
        if m_sc and m_sc.group(1).lower() not in ("reel", "reels", "post", "posts"):
            return f"https://www.instagram.com/p/{m_sc.group(1)}/"
        return ""

    for res in (res_acc, res_posts):
        if isinstance(res, Exception) or not isinstance(res, tuple):
            continue
        payload, was_cached = res
        any_cached = any_cached or bool(was_cached)
        if not isinstance(payload, dict):
            continue
        for item in payload.get("organic_results") or []:
            if not isinstance(item, dict):
                continue
            title = _clean_text(str(item.get("title") or ""))
            snip = _clean_text(str(item.get("snippet") or ""))
            raw_link = str(item.get("link") or "")
            disp_link = str(item.get("displayed_link") or "")
            combined = f"{title} {snip}"

            # 1. Extract Instagram account @handles!
            for h in re.findall(r"@([A-Za-z0-9_.]{3,30})", combined):
                hl = h.lower().rstrip(".")
                if hl in ("gmail.com", "yahoo.com") or hl.endswith(".com"):
                    continue
                if hl not in seen_handles:
                    seen_handles.add(hl)
                    accounts.append(
                        DiscoveredIgAccount(
                            username=hl,
                            title=title[:80],
                            snippet=snip[:180],
                            profile_url=f"https://www.instagram.com/{hl}/",
                        )
                    )
            m_prof = re.search(r"instagram\.com/([A-Za-z0-9_.]+)/?(?:\?|$)", raw_link)
            if m_prof:
                seg = m_prof.group(1).lower()
                if seg not in ("p", "reel", "reels", "explore", "stories", "tv", "accounts") and seg not in seen_handles:
                    seen_handles.add(seg)
                    accounts.append(
                        DiscoveredIgAccount(
                            username=seg,
                            title=title[:80],
                            snippet=snip[:180],
                            profile_url=f"https://www.instagram.com/{seg}/",
                        )
                    )

            # 2. Extract genuine Instagram hiring posts returned directly in Google results!
            if (
                any(w in combined.lower() for w in ("hiring", "intern", "internship", "fresher", "off-campus", "role:", "apply"))
                and not FLUFF_OR_CLOSED_RE.search(combined)
                and not IG_PROFILE_BIO_TITLE_RE.search(title)
            ):
                clean_url = _clean_ig_link(raw_link, disp_link)
                ext_u = None
                for u in re.findall(r"https?://[^\s,)\"']+", snip):
                    if "instagram.com" not in u.lower() and "google.com" not in u.lower():
                        ext_u = u
                        break
                resolved_link = ext_u or clean_url
                if not resolved_link:
                    continue
                t_clean, comp_clean, loc_clean, _, _ = _extract_structured_ig_fields(
                    f"{title}\n{snip}", "Instagram Hiring", city_hint
                )
                dk = _dedupe_key(t_clean, comp_clean)
                if dk not in seen_posts and "about.instagram" not in resolved_link.lower():
                    seen_posts.add(dk)
                    sal_text, s_min_mo, s_max_mo, s_min_lpa, s_max_lpa = _parse_indian_salary_string(snip)
                    date_str = str(item.get("date") or "") or None
                    hours_ago, is_new, dl_text, dl_days, is_closing, bucket = compute_freshness_meta(date_str, snip)
                    post_items.append(
                        NormalizedPosting(
                            job_id=_short_id("igsearch", resolved_link + t_clean),
                            title=t_clean,
                            company=comp_clean,
                            location=loc_clean,
                            description=f"{title}. {snip}",
                            apply_link=resolved_link,
                            source="instagram",
                            posted_date=date_str,
                            salary_text=sal_text,
                            salary_min_monthly_inr=s_min_mo,
                            salary_max_monthly_inr=s_max_mo,
                            salary_min_lpa=s_min_lpa,
                            salary_max_lpa=s_max_lpa,
                            is_remote="remote" in combined.lower() or "work from home" in combined.lower(),
                            employment_type="Internship" if is_intern_posting(t_clean, snip) else "Instagram Job Post",
                            via_platform="Instagram Search",
                            apply_options=(
                                ([ApplyOption(platform="Instagram Post", link=clean_url)] if clean_url else [])
                                + ([ApplyOption(platform="Apply Link", link=ext_u)] if ext_u else [])
                            ),
                            posted_hours_ago=hours_ago,
                            is_new_job=is_new,
                            deadline_text=dl_text,
                            deadline_days_left=dl_days,
                            is_closing_soon=is_closing,
                            priority_bucket=bucket,
                        )
                    )

    # 3. Also pull live recent posts from up to 2 top discovered hiring IDs (never fake!)
    handles_to_fetch = [a.username for a in accounts[:2]]
    if handles_to_fetch:
        ig_fetches = await asyncio.gather(
            *[sd.get_instagram_posts(h, force_refresh=force_refresh) for h in handles_to_fetch],
            return_exceptions=True,
        )
        for h, res_ig in zip(handles_to_fetch, ig_fetches):
            if isinstance(res_ig, Exception) or not isinstance(res_ig, tuple):
                continue
            raw_p, ig_cached = res_ig
            any_cached = any_cached or bool(ig_cached)
            _, _, parsed_p = parse_instagram_career_data(None, raw_p, username=h, limit=6)
            for p_item in parsed_p:
                dk = _dedupe_key(p_item.title, p_item.company)
                if dk not in seen_posts:
                    seen_posts.add(dk)
                    post_items.append(p_item)

    post_items.sort(
        key=lambda p: (-_role_relevance_score(p.title, p.description, query, city_hint), p.title.lower())
    )
    return accounts[:8], post_items[:15], any_cached


async def fetch_scraped_portal_postings(
    role: str,
    city: str = "Jaipur",
    remote_only: bool = False,
    limit_total: int = 14,
    force_refresh: bool = False,
) -> Tuple[List[NormalizedPosting], bool]:
    """Fetch additional real jobs & internships via Scrapingdog /scrape (Naukri, Internshala) + /instagram/posts."""
    client = ScrapingdogClient(timeout=20.0)
    nk_url = _naukri_url(role, city, remote_only=remote_only)
    in_url = _internshala_url(role, remote_only=remote_only)

    async def _get_naukri() -> Tuple[List[NormalizedPosting], bool]:
        try:
            raw, cached = await client.scrape_webpage(
                nk_url, dynamic=True, wait=3500, force_refresh=force_refresh
            )
            html = raw.get("html", "") if isinstance(raw, dict) else str(raw or "")
            return parse_naukri_html(html, fallback_city=city, limit=8), cached
        except ScrapingdogError:
            return [], False

    async def _get_internshala() -> Tuple[List[NormalizedPosting], bool]:
        try:
            raw, cached = await client.scrape_webpage(
                in_url, dynamic=False, force_refresh=force_refresh
            )
            html = raw.get("html", "") if isinstance(raw, dict) else str(raw or "")
            return parse_internshala_html(html, fallback_city=city, limit=8), cached
        except ScrapingdogError:
            return [], False

    async def _get_instagram_career_feed(handle: str) -> Tuple[List[NormalizedPosting], bool]:
        try:
            raw, cached = await client.get_instagram_posts(handle, force_refresh=force_refresh)
            _, _, items = parse_instagram_career_data(None, raw, username=handle, limit=4)
            # Keep only items that actually mention jobs/internships/hiring for main job analysis feed
            hiring_only = [
                it for it in items
                if any(w in it.description.lower() for w in ("hiring", "intern", "internship", "job", "apply", "vacancy", "opening", "stipend", "lpa"))
            ]
            return hiring_only[:2], cached
        except ScrapingdogError:
            return [], False

    async def _get_instagram_discovered() -> Tuple[List[NormalizedPosting], bool]:
        try:
            _, items, ig_cached = await discover_instagram_hiring_sources(
                query=role,
                city_hint=city,
                client=client,
                force_refresh=force_refresh,
            )
            return items[:3], ig_cached
        except Exception:
            return [], False

    res = await asyncio.gather(
        _get_naukri(),
        _get_internshala(),
        _get_instagram_career_feed(DEFAULT_CAREER_IG_HANDLES[0]),
        _get_instagram_career_feed(DEFAULT_CAREER_IG_HANDLES[1]),
        _get_instagram_discovered(),
        return_exceptions=True,
    )

    merged: List[NormalizedPosting] = []
    seen: Set[str] = set()
    any_cached = False
    buckets: List[List[NormalizedPosting]] = []
    for r in res:
        if isinstance(r, Exception) or not isinstance(r, tuple):
            continue
        items, was_cached = r
        any_cached = any_cached or bool(was_cached)
        if items:
            buckets.append(list(items))

    cap = max(limit_total, 18)
    idx = 0
    while len(merged) < cap and any(idx < len(b) for b in buckets):
        for b in buckets:
            if idx < len(b):
                p = b[idx]
                dk = _dedupe_key(p.title, p.company)
                if dk not in seen:
                    seen.add(dk)
                    merged.append(p)
                    if len(merged) >= cap:
                        break
        idx += 1
    return merged[:cap], any_cached


def _extract_ats_hub_link(html: str, base_url: str) -> Optional[str]:
    """Find a linked Greenhouse/Lever/Ashby/Workday/Search openings URL from a marketing career page."""
    if not html:
        return None
    for m in re.finditer(r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', html, flags=re.S | re.I):
        href = unescape(m.group(1).strip())
        txt = _strip_html(m.group(2)).lower()
        low = href.lower()
        if any(ats in low for ats in ("boards.greenhouse.io/", "job-boards.greenhouse.io/", "jobs.lever.co/", "jobs.ashbyhq.com/", "myworkdayjobs.com/")):
            return urljoin(base_url, href)
        if any(k in txt for k in ("open positions", "open roles", "view jobs", "see openings", "search jobs")) and href.startswith(("http", "/")):
            cand = urljoin(base_url, href)
            if cand.rstrip("/") != base_url.rstrip("/"):
                return cand
    return None


async def _fallback_company_career_search(
    company_or_url: str,
    role_hint: str,
    city_hint: str,
    client: ScrapingdogClient,
    force_refresh: bool = False,
) -> Tuple[List[NormalizedPosting], bool]:
    """Use Scrapingdog /google to find evergreen open roles on a company's career/ATS site."""
    clean = company_or_url.strip()
    if clean.startswith(("http://", "https://")) or "." in clean:
        comp = _domain_company_name(clean if clean.startswith("http") else f"https://{clean}")
    else:
        comp = clean
    query = f'("{comp}" careers OR site:boards.greenhouse.io OR site:jobs.lever.co OR site:jobs.ashbyhq.com) "{comp}" ({role_hint} OR engineer OR developer OR intern)'
    try:
        payload, cached = await client.search_google(query, country="in", domain="google.co.in", force_refresh=force_refresh)
    except ScrapingdogError:
        return [], False

    out: List[NormalizedPosting] = []
    seen: Set[str] = set()
    if isinstance(payload, dict):
        for item in payload.get("organic_results") or []:
            if not isinstance(item, dict):
                continue
            title = _clean_text(str(item.get("title") or ""))
            snip = _clean_text(str(item.get("snippet") or ""))
            link = str(item.get("link") or "")
            if not title or not link.startswith("http") or "google.com/url" in link:
                continue
            dk = _dedupe_key(title, comp)
            if dk in seen:
                continue
            seen.add(dk)
            sal_text, s_min_mo, s_max_mo, s_min_lpa, s_max_lpa = _parse_indian_salary_string(snip)
            out.append(
                NormalizedPosting(
                    job_id=_short_id("atsg", link + title),
                    title=title[:110],
                    company=comp,
                    location="Remote" if "remote" in f"{title} {snip}".lower() else city_hint,
                    description=f"{title}. {snip}",
                    apply_link=link,
                    source="web_scrape",
                    salary_text=sal_text,
                    salary_min_monthly_inr=s_min_mo,
                    salary_max_monthly_inr=s_max_mo,
                    salary_min_lpa=s_min_lpa,
                    salary_max_lpa=s_max_lpa,
                    is_remote="remote" in f"{title} {snip}".lower(),
                    employment_type="Internship" if is_intern_posting(title, snip) else "Evergreen Career Role",
                    via_platform=urlparse(link).hostname or f"{comp} Careers",
                    apply_options=[ApplyOption(platform=f"{comp} Careers", link=link)],
                )
            )
            if len(out) >= 10:
                break
    return out, cached


async def scan_custom_career_source(req: CareerScanRequest) -> CareerScanResponse:
    """Interactive Career Scanner for ANY Instagram career handle OR any .com job/company career URL."""
    client = ScrapingdogClient(timeout=28.0)
    norm_student = normalize_skill_list(req.skills)
    student_set = {s.lower() for s in norm_student}
    raw_target = req.target.strip()
    any_cached = False

    def _to_scanned(p: NormalizedPosting) -> ScannedOpportunity:
        req_sk, nice_sk, _ = extract_skills_deterministic(p.title, p.description, max_required=12)
        combined = normalize_skill_list(req_sk + nice_sk)
        matched = [s for s in combined if s.lower() in student_set]
        missing = [s for s in combined if s.lower() not in student_set]
        pct = round((len(matched) / len(combined)) * 100.0, 1) if combined else 0.0
        return ScannedOpportunity(
            job_id=p.job_id,
            title=p.title,
            company=p.company,
            location=p.location,
            source=p.via_platform or p.source,
            salary_text=p.salary_text,
            posted_date=p.posted_date,
            is_remote=p.is_remote,
            apply_link=p.apply_link,
            extracted_skills=combined,
            matched_skills=matched,
            missing_skills=missing[:6],
            match_percent=pct,
            snippet=p.description[:260],
        )

    if req.mode == "auto":
        portal_res, ig_res = await asyncio.gather(
            fetch_scraped_portal_postings(
                role=req.role_hint,
                city=req.city_hint,
                remote_only=False,
                limit_total=20,
                force_refresh=req.force_refresh,
            ),
            discover_instagram_hiring_sources(
                query=req.role_hint,
                city_hint=req.city_hint,
                client=client,
                force_refresh=req.force_refresh,
            ),
            return_exceptions=True,
        )
        merged_auto: List[NormalizedPosting] = []
        seen_auto: Set[str] = set()
        accounts: List[DiscoveredIgAccount] = []
        if not isinstance(portal_res, Exception) and isinstance(portal_res, tuple):
            p_items, p_cached = portal_res
            any_cached = any_cached or bool(p_cached)
            for p in p_items:
                dk = _dedupe_key(p.title, p.company)
                if dk not in seen_auto:
                    seen_auto.add(dk)
                    merged_auto.append(p)
        if not isinstance(ig_res, Exception) and isinstance(ig_res, tuple):
            accounts, ig_items, i_cached = ig_res
            any_cached = any_cached or bool(i_cached)
            for p in ig_items:
                dk = _dedupe_key(p.title, p.company)
                if dk not in seen_auto:
                    seen_auto.add(dk)
                    merged_auto.append(p)

        scored_entries = [
            (
                p,
                _to_scanned(p),
                _role_relevance_score(p.title, p.description, req.role_hint, req.city_hint),
            )
            for p in merged_auto
        ]
        relevant_entries = [
            e for e in scored_entries if e[2] > 0 or e[0].source in ("naukri", "internshala")
        ]
        if len(relevant_entries) < 6:
            relevant_entries = scored_entries

        # Keep balanced representation across Naukri, Internshala, and Instagram sorted by relevance & skill match
        by_src: Dict[str, List[Tuple[NormalizedPosting, ScannedOpportunity, float]]] = {
            "naukri": [],
            "internshala": [],
            "instagram": [],
        }
        for e in relevant_entries:
            key = e[0].source if e[0].source in by_src else "instagram"
            by_src[key].append(e)

        selected_entries: List[Tuple[NormalizedPosting, ScannedOpportunity, float]] = []
        for key in ("naukri", "internshala", "instagram"):
            by_src[key].sort(key=lambda e: (-e[2], -e[1].match_percent, -len(e[1].matched_skills), e[1].title.lower()))
            selected_entries.extend(by_src[key][:8])

        selected_entries.sort(
            key=lambda e: (-e[2], -e[1].match_percent, -len(e[1].matched_skills), e[1].title.lower())
        )
        opps = [e[1] for e in selected_entries[:24]]
        discovered_set: List[str] = []
        for o in opps:
            discovered_set.extend(o.extracted_skills)

        return CareerScanResponse(
            mode="auto",
            target=f"{req.role_hint} ({req.city_hint})",
            source_label=f"Naukri.com + Internshala.com + Instagram ({req.role_hint})",
            is_cached=any_cached,
            discovered_accounts=accounts,
            discovered_skills=normalize_skill_list(discovered_set)[:20],
            opportunities=opps,
            note=(
                f"Auto-matched {len(opps)} live .com & Instagram opportunities for {req.role_hint} ({req.city_hint}), ranked by role relevance & skill match."
            ),
        )

    if req.mode == "instagram_search":
        accounts, post_items, s_cached = await discover_instagram_hiring_sources(
            query=raw_target,
            city_hint=req.city_hint,
            client=client,
            force_refresh=req.force_refresh,
        )
        opps = [_to_scanned(p) for p in post_items]
        discovered_set: List[str] = []
        for o in opps:
            discovered_set.extend(o.extracted_skills)

        return CareerScanResponse(
            mode="instagram_search",
            target=raw_target,
            source_label=f"Instagram ID & Job Search: {raw_target}",
            is_cached=s_cached,
            discovered_accounts=accounts,
            discovered_skills=normalize_skill_list(discovered_set)[:20],
            opportunities=opps,
            note=(
                f"Discovered {len(accounts)} Instagram hiring ID(s) & {len(opps)} live hiring posts for '{raw_target}'."
            ),
        )

    if req.mode == "instagram":
        # Support either '@handle', 'handle', or 'https://www.instagram.com/handle/'
        handle = raw_target
        if "instagram.com" in handle.lower():
            path_parts = [pt for pt in urlparse(handle).path.split("/") if pt]
            handle = path_parts[0] if path_parts else handle
        handle = handle.lstrip("@").strip().lower()

        prof_res, posts_res = await asyncio.gather(
            client.get_instagram_profile(handle, force_refresh=req.force_refresh),
            client.get_instagram_posts(handle, force_refresh=req.force_refresh),
            return_exceptions=True,
        )
        prof_raw = prof_res[0] if isinstance(prof_res, tuple) else None
        posts_raw = posts_res[0] if isinstance(posts_res, tuple) else None
        any_cached = (isinstance(prof_res, tuple) and prof_res[1]) or (isinstance(posts_res, tuple) and posts_res[1])

        profile_summary, career_urls, ig_postings = parse_instagram_career_data(
            prof_raw, posts_raw, username=handle, limit=10
        )

        # If the Instagram bio links to a company .com career portal, scrape that linked career page too!
        web_postings: List[NormalizedPosting] = []
        if career_urls:
            try:
                w_raw, w_cached = await client.scrape_webpage(
                    career_urls[0],
                    dynamic=False,
                    force_refresh=req.force_refresh,
                )
                any_cached = any_cached or w_cached
                w_html = w_raw.get("html", "") if isinstance(w_raw, dict) else str(w_raw or "")
                web_postings = parse_generic_career_html(
                    w_html,
                    career_urls[0],
                    role_hint=req.role_hint,
                    city_hint=req.city_hint,
                    limit=8,
                )
            except ScrapingdogError:
                web_postings = []

        all_postings = web_postings + ig_postings
        opps = [_to_scanned(p) for p in all_postings]
        discovered_set: List[str] = []
        for o in opps:
            discovered_set.extend(o.extracted_skills)
        if profile_summary and profile_summary.bio:
            b_req, _, _ = extract_skills_deterministic(req.role_hint, profile_summary.bio, max_required=10)
            discovered_set.extend(b_req)

        note = (
            f"Scanned Instagram @{handle} via Scrapingdog /instagram/profile + /instagram/posts"
            + (f" + linked career site ({career_urls[0]})" if career_urls else "")
            + "."
        )
        return CareerScanResponse(
            mode="instagram",
            target=f"@{handle}",
            source_label=f"Instagram @{handle}",
            is_cached=any_cached,
            instagram_profile=profile_summary,
            linked_career_urls=career_urls,
            discovered_skills=normalize_skill_list(discovered_set)[:20],
            opportunities=opps,
            note=note,
        )

    # Mode == "web_url" (.com job portal, ATS, or evergreen company career page via Scrapingdog /scrape + ATS hop)
    is_plain_company_name = (
        "." not in raw_target
        and not raw_target.startswith(("http://", "https://"))
        and " " not in raw_target.strip()
    ) or ("." not in raw_target and not raw_target.startswith("http"))

    if is_plain_company_name:
        fallback_ops, fb_cached = await _fallback_company_career_search(
            raw_target, req.role_hint, req.city_hint, client, force_refresh=req.force_refresh
        )
        opps = [_to_scanned(p) for p in fallback_ops]
        discovered_set: List[str] = []
        for o in opps:
            discovered_set.extend(o.extracted_skills)
        return CareerScanResponse(
            mode="web_url",
            target=raw_target,
            source_label=f"{raw_target.title()} Evergreen Careers",
            is_cached=fb_cached,
            discovered_skills=normalize_skill_list(discovered_set)[:20],
            opportunities=opps,
            note=f"Located {len(opps)} evergreen career openings for '{raw_target}' via Scrapingdog /google + ATS index.",
        )

    target_url = raw_target if raw_target.startswith(("http://", "https://")) else f"https://{raw_target}"
    use_dynamic = req.dynamic_render or "naukri.com" in target_url.lower() or "unstop.com" in target_url.lower()
    if any(ats in target_url.lower() for ats in ("greenhouse.io", "jobs.lever.co", "internshala.com", "remoteok.com")):
        use_dynamic = False

    parsed: List[NormalizedPosting] = []
    cached = False
    hopped_url: Optional[str] = None
    try:
        raw, cached = await client.scrape_webpage(
            target_url,
            dynamic=use_dynamic,
            wait=3500 if use_dynamic else None,
            force_refresh=req.force_refresh,
        )
        html = raw.get("html", "") if isinstance(raw, dict) else str(raw or "")
        parsed = parse_generic_career_html(
            html,
            target_url,
            role_hint=req.role_hint,
            city_hint=req.city_hint,
            limit=15,
        )
        # If landing page had <= 2 jobs and links to Greenhouse/Lever/Workday ATS, automatically hop 1 step!
        if len(parsed) <= 2:
            ats_link = _extract_ats_hub_link(html, target_url)
            if ats_link:
                hopped_url = ats_link
                try:
                    raw2, c2 = await client.scrape_webpage(ats_link, dynamic=False, force_refresh=req.force_refresh)
                    cached = cached or c2
                    html2 = raw2.get("html", "") if isinstance(raw2, dict) else str(raw2 or "")
                    hop_parsed = parse_generic_career_html(
                        html2, ats_link, role_hint=req.role_hint, city_hint=req.city_hint, limit=15
                    )
                    if len(hop_parsed) > len(parsed):
                        parsed = hop_parsed
                except ScrapingdogError:
                    pass
    except ScrapingdogError:
        parsed = []

    # Final fallback if company SPA blocked/timed out: Google Career/ATS search for that company
    if not parsed:
        fb_parsed, fb_cached = await _fallback_company_career_search(
            target_url, req.role_hint, req.city_hint, client, force_refresh=req.force_refresh
        )
        if fb_parsed:
            parsed = fb_parsed
            cached = cached or fb_cached

    opps = [_to_scanned(p) for p in parsed]
    discovered_set = []
    for o in opps:
        discovered_set.extend(o.extracted_skills)

    host_label = urlparse(hopped_url or target_url).hostname or target_url
    return CareerScanResponse(
        mode="web_url",
        target=hopped_url or target_url,
        source_label=host_label,
        is_cached=cached,
        linked_career_urls=[hopped_url or target_url],
        discovered_skills=normalize_skill_list(discovered_set)[:20],
        opportunities=opps,
        note=(
            f"Scraped {len(opps)} listings/insights from {host_label}"
            + (f" (auto-followed ATS from {urlparse(target_url).hostname})" if hopped_url else "")
            + "."
        ),
    )
