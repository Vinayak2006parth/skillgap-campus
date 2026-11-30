import base64
import re
from typing import Any, Dict, List, Optional, Tuple
from rapidfuzz import fuzz

from app.models import (
    LinkedInProfileSummary,
    LinkedInVerifyRequest,
    LinkedInVerifyResponse,
    VerificationCheckItem,
    VerificationStatus,
)
from app.services.scrapingdog import ScrapingdogClient, ScrapingdogError
from app.services.skills import (
    extract_skills_deterministic,
    extract_text_from_document_bytes,
    normalize_skill_list,
)

LINKEDIN_URL_RE = re.compile(
    r"^https?://(?:[a-z]{2,3}\.)?linkedin\.com/in/([A-Za-z0-9\-_%]+)(?:[/?#].*)?$",
    re.IGNORECASE,
)

DEGREE_LINE_RE = re.compile(
    r"\b(b\.?tech|b\.?e\.?|m\.?tech|m\.?e\.?|bca|mca|b\.?sc|m\.?sc|bachelor|master|ph\.?d|diploma|university|college|institute|iit|nit)\b",
    re.IGNORECASE,
)
CERT_LINE_RE = re.compile(
    r"\b(certif|credential|coursera|udemy|nptel|aws certified|google cloud|microsoft certified|oracle|meta|ibm|hacker ?rank)\b",
    re.IGNORECASE,
)
PROJECT_LINE_RE = re.compile(
    r"\b(project|built|developed|architected|implemented|application|platform|portal|system|dashboard)\b",
    re.IGNORECASE,
)
EXP_LINE_RE = re.compile(
    r"\b(intern|developer|engineer|analyst|manager|associate|consultant|lead|trainee|software|solutions|technologies|pvt|ltd|inc|llc)\b",
    re.IGNORECASE,
)

DISCLAIMER_TEXT = (
    "LinkedIn profile matching checks consistency between your uploaded resume and retrieved LinkedIn "
    "profile data. Appearing on LinkedIn does not independently verify a skill, job, or certificate."
)


def parse_linkedin_slug(raw_url: str) -> Optional[str]:
    """Validate LinkedIn /in/<slug> profile URL and return the slug."""
    cleaned = (raw_url or "").strip()
    if not cleaned:
        return None
    if not re.match(r"^https?://", cleaned, re.IGNORECASE):
        cleaned = f"https://{cleaned}"
    match = LINKEDIN_URL_RE.match(cleaned)
    if not match:
        return None
    slug = match.group(1).strip("/")
    return slug or None


def _as_text_list(items: Any, keys: Tuple[str, ...]) -> List[str]:
    out: List[str] = []
    if not isinstance(items, list):
        return out
    for item in items:
        if isinstance(item, str) and item.strip():
            out.append(item.strip())
        elif isinstance(item, dict):
            parts = [str(item.get(k)).strip() for k in keys if item.get(k)]
            joined = " · ".join(p for p in parts if p)
            if joined:
                out.append(joined)
    return out


def _extract_profile_from_scrapingdog(
    payload: Any, profile_url: str
) -> Optional[LinkedInProfileSummary]:
    record: Optional[Dict[str, Any]] = None
    if isinstance(payload, list) and payload and isinstance(payload[0], dict):
        record = payload[0]
    elif isinstance(payload, dict):
        record = payload

    if not record:
        return None

    # Detect API error payloads without actual profile fields
    if record.get("error") or (record.get("message") and not any(
        record.get(k) for k in ("fullName", "name", "first_name", "experience", "education", "skills")
    )):
        return None

    name = str(
        record.get("fullName")
        or record.get("name")
        or " ".join(
            p for p in [str(record.get("first_name") or "").strip(), str(record.get("last_name") or "").strip()] if p
        )
        or ""
    ).strip() or None

    headline = str(record.get("headline") or record.get("sub_title") or "").strip() or None
    about = str(record.get("about") or record.get("summary") or "").strip()

    raw_skills = record.get("skills")
    skills_list: List[str] = []
    if isinstance(raw_skills, list):
        for s in raw_skills:
            if isinstance(s, str) and s.strip():
                skills_list.append(s.strip())
            elif isinstance(s, dict) and s.get("name"):
                skills_list.append(str(s["name"]).strip())

    experience = _as_text_list(
        record.get("experience") or record.get("experiences"),
        ("position", "title", "company_name", "company", "duration"),
    )
    education = _as_text_list(
        record.get("education"),
        ("college_name", "school", "degree", "field_of_study", "duration"),
    )
    certifications = _as_text_list(
        record.get("certification") or record.get("certifications"),
        ("certification", "name", "company_name", "authority"),
    )
    projects = _as_text_list(
        record.get("projects"),
        ("title", "name", "description"),
    )

    # Also extract canonical technical skills from headline, about, experience, projects
    combined_profile_text = "\n".join(
        [name or "", headline or "", about, *experience, *projects, *skills_list]
    )
    req_s, nice_s, _ = extract_skills_deterministic("", combined_profile_text, max_required=50)
    canonical_skills = normalize_skill_list(skills_list + req_s + nice_s)

    if not any([name, headline, canonical_skills, experience, education, certifications, projects]):
        return None

    return LinkedInProfileSummary(
        name=name,
        headline=headline,
        profile_url=profile_url,
        skills=canonical_skills,
        experience=experience,
        education=education,
        certifications=certifications,
        projects=projects,
    )


def _extract_profile_from_text(text: str, profile_url: str) -> Optional[LinkedInProfileSummary]:
    cleaned_lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines()]
    lines = [line for line in cleaned_lines if len(line) >= 2]
    if not lines:
        return None

    name = lines[0][:80] if len(lines[0].split()) <= 6 else None
    headline = lines[1][:140] if len(lines) > 1 and len(lines[1]) < 140 else None

    req_s, nice_s, _ = extract_skills_deterministic("", text, max_required=50)
    canonical_skills = normalize_skill_list(req_s + nice_s)

    education = [line for line in lines if DEGREE_LINE_RE.search(line)][:10]
    certifications = [line for line in lines if CERT_LINE_RE.search(line)][:10]
    projects = [line for line in lines if PROJECT_LINE_RE.search(line)][:10]
    experience = [
        line
        for line in lines
        if EXP_LINE_RE.search(line) and line not in education and line not in certifications
    ][:12]

    if not any([name, canonical_skills, experience, education, certifications, projects]):
        return None

    return LinkedInProfileSummary(
        name=name,
        headline=headline,
        profile_url=profile_url,
        skills=canonical_skills,
        experience=experience,
        education=education,
        certifications=certifications,
        projects=projects,
    )


def _fuzzy_match_items(
    source_items: List[str],
    target_items: List[str],
    target_full_text: str,
    threshold: int = 72,
) -> Tuple[List[str], List[str]]:
    matched: List[str] = []
    unmatched: List[str] = []
    lower_full = target_full_text.lower()

    for item in source_items:
        item_clean = item.strip()
        if not item_clean:
            continue
        item_lower = item_clean.lower()
        if item_lower in lower_full:
            matched.append(item_clean)
            continue

        # Check fuzzy token_set_ratio against target items or meaningful chunks
        best_score = 0
        for t in target_items:
            score = fuzz.token_set_ratio(item_lower, t.lower())
            if score > best_score:
                best_score = score
        if best_score >= threshold:
            matched.append(item_clean)
        else:
            unmatched.append(item_clean)

    return matched, unmatched


def _score_category(
    category: str,
    resume_items: List[str],
    linkedin_items: List[str],
    linkedin_full_text: str,
    resume_full_text: str,
) -> VerificationCheckItem:
    if not resume_items and not linkedin_items:
        return VerificationCheckItem(
            category=category,  # type: ignore[arg-type]
            status="Not Found",
            matched_items=[],
            review_items=[],
            evidence=f"No {category.lower()} entries detected in either the resume or the LinkedIn profile.",
        )

    if resume_items and not linkedin_items:
        return VerificationCheckItem(
            category=category,  # type: ignore[arg-type]
            status="Not Found",
            matched_items=[],
            review_items=resume_items[:6],
            evidence=f"Found {len(resume_items)} {category.lower()} item(s) in resume, but none were exposed in the retrieved LinkedIn profile.",
        )

    if not resume_items and linkedin_items:
        return VerificationCheckItem(
            category=category,  # type: ignore[arg-type]
            status="Partial Match",
            matched_items=[],
            review_items=linkedin_items[:6],
            evidence=f"LinkedIn lists {len(linkedin_items)} {category.lower()} item(s) that were not detected in the uploaded resume text.",
        )

    matched, unmatched = _fuzzy_match_items(
        resume_items, linkedin_items, linkedin_full_text
    )
    # Also check reverse direction for any LinkedIn items missing from resume
    _, li_only = _fuzzy_match_items(
        linkedin_items, resume_items, resume_full_text
    )
    review_items = list(dict.fromkeys(unmatched + li_only))[:8]

    ratio = len(matched) / max(1, len(resume_items))
    if matched and ratio >= 0.7 and not unmatched:
        status: VerificationStatus = "Verified Match"
        evidence = f"Matched {len(matched)} of {len(resume_items)} resume {category.lower()} item(s) against LinkedIn profile data."
    elif matched:
        status = "Partial Match"
        evidence = (
            f"Matched {len(matched)} of {len(resume_items)} resume {category.lower()} item(s); "
            f"{len(review_items)} item(s) differ or appear on only one side."
        )
    else:
        status = "Mismatch"
        evidence = (
            f"Resume {category.lower()} ({len(resume_items)} item(s)) did not match "
            f"the {len(linkedin_items)} item(s) retrieved from LinkedIn."
        )

    return VerificationCheckItem(
        category=category,  # type: ignore[arg-type]
        status=status,
        matched_items=matched[:8],
        review_items=review_items,
        evidence=evidence,
    )


async def verify_resume_against_linkedin(
    req: LinkedInVerifyRequest,
) -> LinkedInVerifyResponse:
    slug = parse_linkedin_slug(req.linkedin_url)
    if not slug:
        raise ValueError(
            "Please enter a valid LinkedIn profile URL (e.g. https://www.linkedin.com/in/your-username)."
        )

    normalized_url = f"https://www.linkedin.com/in/{slug}"
    profile: Optional[LinkedInProfileSummary] = None
    source: str = "unavailable"

    # 1. Fallback PDF upload if provided
    if req.linkedin_pdf_base64:
        try:
            raw_pdf = base64.b64decode(req.linkedin_pdf_base64, validate=True)
            pdf_text = extract_text_from_document_bytes(
                req.linkedin_pdf_filename or "linkedin.pdf", raw_pdf
            )
            profile = _extract_profile_from_text(pdf_text, normalized_url)
            if profile:
                source = "linkedin_pdf_fallback"
        except Exception:
            profile = None

    # 2. Fallback pasted profile text if provided
    if not profile and req.linkedin_fallback_text.strip():
        profile = _extract_profile_from_text(req.linkedin_fallback_text, normalized_url)
        if profile:
            source = "linkedin_text_fallback"

    # 3. Primary: Scrapingdog LinkedIn Profile API
    if not profile:
        client = ScrapingdogClient()
        try:
            payload, is_cached = await client.fetch_linkedin_profile(
                slug, force_refresh=req.force_refresh
            )
            profile = _extract_profile_from_scrapingdog(payload, normalized_url)
            if profile:
                source = "scrapingdog_cached" if is_cached else "scrapingdog_live"
        except ScrapingdogError:
            profile = None

    if not profile:
        return LinkedInVerifyResponse(
            overall_status="Unable to Verify",
            source="unavailable",
            summary_message=(
                f"Unable to retrieve accessible profile data for linkedin.com/in/{slug}. "
                "LinkedIn may restrict automated access to this profile. You can retry, upload your "
                "LinkedIn 'Save to PDF' export, or paste your LinkedIn profile details below."
            ),
            disclaimer=DISCLAIMER_TEXT,
            profile=None,
            checks=[],
            can_proceed=False,
            requires_review=True,
        )

    # Extract resume text (file + pasted text)
    resume_text_parts: List[str] = []
    if req.resume_text.strip():
        resume_text_parts.append(req.resume_text.strip())
    if req.resume_file_base64:
        try:
            raw_resume = base64.b64decode(req.resume_file_base64, validate=True)
            extracted = extract_text_from_document_bytes(
                req.resume_filename or "resume.pdf", raw_resume
            )
            if extracted.strip():
                resume_text_parts.append(extracted.strip())
        except Exception:
            pass

    resume_full_text = "\n".join(resume_text_parts)
    req_s, nice_s, _ = extract_skills_deterministic("", resume_full_text, max_required=50)
    resume_skills = normalize_skill_list(list(req.resume_skills) + req_s + nice_s)

    resume_lines = [
        re.sub(r"\s+", " ", line).strip()
        for line in resume_full_text.splitlines()
        if len(line.strip()) >= 3
    ]
    resume_edu = [line for line in resume_lines if DEGREE_LINE_RE.search(line)][:10]
    resume_certs = [line for line in resume_lines if CERT_LINE_RE.search(line)][:10]
    resume_projects = [line for line in resume_lines if PROJECT_LINE_RE.search(line)][:10]
    resume_exp = [
        line
        for line in resume_lines
        if EXP_LINE_RE.search(line) and line not in resume_edu and line not in resume_certs
    ][:12]

    linkedin_full_text = "\n".join(
        [
            profile.name or "",
            profile.headline or "",
            *profile.skills,
            *profile.experience,
            *profile.education,
            *profile.certifications,
            *profile.projects,
        ]
    )

    # Skills comparison (exact canonical match + text match)
    li_skill_set = {s.lower() for s in profile.skills}
    li_text_lower = linkedin_full_text.lower()
    matched_skills = [
        s for s in resume_skills if s.lower() in li_skill_set or s.lower() in li_text_lower
    ]
    missing_from_li = [
        s for s in resume_skills if s.lower() not in li_skill_set and s.lower() not in li_text_lower
    ]
    if not resume_skills and not profile.skills:
        skills_check = VerificationCheckItem(
            category="Skills",
            status="Not Found",
            matched_items=[],
            review_items=[],
            evidence="No technical skills found in either the resume or LinkedIn profile.",
        )
    elif resume_skills and not profile.skills:
        skills_check = VerificationCheckItem(
            category="Skills",
            status="Not Found",
            matched_items=[],
            review_items=resume_skills[:8],
            evidence="Resume skills were provided, but no skills were retrieved from the LinkedIn profile.",
        )
    else:
        skill_ratio = len(matched_skills) / max(1, len(resume_skills))
        if matched_skills and skill_ratio >= 0.7 and not missing_from_li:
            s_status: VerificationStatus = "Verified Match"
        elif matched_skills:
            s_status = "Partial Match"
        else:
            s_status = "Mismatch"
        skills_check = VerificationCheckItem(
            category="Skills",
            status=s_status,
            matched_items=matched_skills[:10],
            review_items=missing_from_li[:8],
            evidence=(
                f"Matched {len(matched_skills)} of {len(resume_skills)} resume skill(s) "
                f"against {len(profile.skills)} LinkedIn skill(s)."
            ),
        )

    exp_check = _score_category(
        "Employment History", resume_exp, profile.experience, linkedin_full_text, resume_full_text
    )
    edu_check = _score_category(
        "Education", resume_edu, profile.education, linkedin_full_text, resume_full_text
    )
    cert_check = _score_category(
        "Certifications", resume_certs, profile.certifications, linkedin_full_text, resume_full_text
    )
    proj_check = _score_category(
        "Projects & Experience", resume_projects, profile.projects, linkedin_full_text, resume_full_text
    )

    checks = [skills_check, exp_check, edu_check, cert_check, proj_check]

    core_statuses = [skills_check.status, exp_check.status, edu_check.status]
    populated = [c.status for c in checks if c.status != "Not Found"]

    if any(st == "Mismatch" for st in core_statuses):
        overall: VerificationStatus = "Mismatch"
        can_proceed = False
        requires_review = True
        summary = (
            "Discrepancies were found between your resume and the retrieved LinkedIn profile. "
            "Please review the flagged items below before proceeding."
        )
    elif populated and all(st == "Verified Match" for st in populated):
        overall = "Verified Match"
        can_proceed = True
        requires_review = False
        summary = (
            f"Resume details are consistent with the retrieved LinkedIn profile"
            f"{f' ({profile.name})' if profile.name else ''}."
        )
    elif any(st in ("Verified Match", "Partial Match") for st in populated):
        overall = "Partial Match"
        can_proceed = True
        requires_review = True
        summary = (
            "Some resume details match your LinkedIn profile, while other items were not found or differ. "
            "Review the evidence below before continuing."
        )
    else:
        overall = "Not Found"
        can_proceed = False
        requires_review = True
        summary = (
            "Matching resume sections could not be confirmed in the retrieved LinkedIn profile. "
            "Please review or provide your LinkedIn PDF export."
        )

    return LinkedInVerifyResponse(
        overall_status=overall,
        source=source,  # type: ignore[arg-type]
        summary_message=summary,
        disclaimer=DISCLAIMER_TEXT,
        profile=profile,
        checks=checks,
        can_proceed=can_proceed,
        requires_review=requires_review,
    )
