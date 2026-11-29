import hashlib
import json
import re
from typing import Dict, List, Literal, Optional, Set, Tuple
import httpx
from pydantic import TypeAdapter, ValidationError

from app.cache import get_http_cache, get_skills_cache_bulk, set_http_cache, set_skills_cache
from app.config import settings
from app.models import ExtractedPostingSkills, NormalizedPosting, RoadmapWeek, SearchResource
from app.services.skills import extract_skills_deterministic


GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
EXTRACTION_ADAPTER = TypeAdapter(List[ExtractedPostingSkills])
ROADMAP_ADAPTER = TypeAdapter(List[RoadmapWeek])

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_RE = re.compile(r"(?:\+?\d[\d\s\-()]{7,}\d)")


class LLMError(Exception):
    """Raised when Gemini request fails."""


def _sanitize_description(text: str, max_chars: int = 2400) -> str:
    """Strip emails and phone numbers before sending text to the LLM."""
    cleaned = EMAIL_RE.sub("[email]", text or "")
    cleaned = PHONE_RE.sub("[phone]", cleaned)
    return cleaned[:max_chars]


def _extract_json_text(raw_text: str) -> str:
    stripped = raw_text.strip()
    if stripped.startswith("```"):
        stripped = re.sub(r"^```(?:json)?\s*", "", stripped)
        stripped = re.sub(r"\s*```$", "", stripped)
    return stripped.strip()


async def _call_gemini_json(prompt: str, cache_tag: str) -> Tuple[str, bool]:
    """Call Gemini Flash generateContent with JSON mime type and disk/SQLite cache."""
    model = settings.gemini_model.strip() or "gemini-2.5-flash"
    digest = hashlib.sha256(f"{model}|{prompt}".encode("utf-8")).hexdigest()[:24]
    cache_key = f"gemini|{cache_tag}|{digest}"

    cached = get_http_cache(cache_key)
    if isinstance(cached, dict) and isinstance(cached.get("text"), str):
        return cached["text"], True

    api_key = settings.gemini_api_key.strip()
    if not api_key:
        raise LLMError("GEMINI_API_KEY is missing in .env")

    url = f"{GEMINI_API_BASE}/{model}:generateContent"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }

    try:
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(url, params={"key": api_key}, json=payload)
            resp.raise_for_status()
            data = resp.json()
    except Exception as exc:
        raise LLMError(f"Gemini API request failed: {exc}") from exc

    candidates = data.get("candidates") or []
    if not candidates:
        raise LLMError(f"Gemini returned no candidates: {data}")
    parts = (candidates[0].get("content") or {}).get("parts") or []
    text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
    if not text:
        raise LLMError("Gemini returned empty text content")

    set_http_cache(cache_key, f"gemini/{model}", {"text": text})
    return text, False


def _build_extraction_prompt(batch: List[NormalizedPosting], retry_hint: str = "") -> str:
    items_payload = [
        {
            "job_id": p.job_id,
            "title": p.title,
            "experience_hint": p.experience_hint or "",
            "description": _sanitize_description(p.description),
        }
        for p in batch
    ]
    base = (
        "You extract technical hiring requirements from job postings.\n"
        "For each posting, return a JSON object with keys:\n"
        '{"job_id": str, "required_skills": [str], "nice_to_have": [str], '
        '"experience_level": "intern|fresher|junior|mid|senior"}\n'
        "Rules:\n"
        '- Use short canonical technical skill names ("React", "SQL", "Python", "Tailwind CSS", "REST APIs").\n'
        "- Technical skills, frameworks, languages, databases, cloud, and dev tools ONLY. No soft-skill sentences.\n"
        "- At most 15 items in required_skills.\n"
        "- If a field is unknown, use an empty list [].\n"
        "- Return ONLY a valid JSON array matching the exact job_id values provided.\n"
    )
    if retry_hint:
        base += f"\nPrevious output was invalid ({retry_hint}). Fix formatting and return ONLY a valid JSON array.\n"
    return f"{base}\nPostings:\n{json.dumps(items_payload, ensure_ascii=False)}"


async def extract_skills_for_postings(
    postings: List[NormalizedPosting],
    batch_size: int = 6,
) -> Tuple[List[ExtractedPostingSkills], bool, Literal["gemini", "deterministic_fallback", "mixed"]]:
    """Extract skills via Gemini Flash (cached) with deterministic fallback if Gemini is unconfigured/fails."""
    if not postings:
        return [], False, "gemini"

    posting_ids = [p.job_id for p in postings]
    cached_map = get_skills_cache_bulk(posting_ids)
    results_by_id: Dict[str, ExtractedPostingSkills] = {}
    missing: List[NormalizedPosting] = []
    used_cache = bool(cached_map)
    used_gemini = False
    used_fallback = False

    for p in postings:
        if p.job_id in cached_map:
            try:
                results_by_id[p.job_id] = ExtractedPostingSkills(**cached_map[p.job_id])
                used_gemini = True
                continue
            except ValidationError:
                pass
        missing.append(p)

    has_gemini_key = bool(settings.gemini_api_key.strip())

    if missing and has_gemini_key:
        for start in range(0, len(missing), batch_size):
            batch = missing[start : start + batch_size]
            valid_ids = {p.job_id for p in batch}
            parsed: Optional[List[ExtractedPostingSkills]] = None
            last_err = ""

            for attempt in range(2):
                prompt = _build_extraction_prompt(batch, retry_hint=last_err if attempt == 1 else "")
                try:
                    raw_text, was_cached = await _call_gemini_json(prompt, cache_tag=f"extract_a{attempt}")
                    used_cache = used_cache or was_cached
                    cleaned_json = _extract_json_text(raw_text)
                    candidate_list = EXTRACTION_ADAPTER.validate_json(cleaned_json)
                    parsed = [item for item in candidate_list if item.job_id in valid_ids]
                    used_gemini = True
                    break
                except (ValidationError, ValueError, json.JSONDecodeError) as exc:
                    last_err = str(exc)[:180]
                    parsed = None
                except LLMError:
                    parsed = None
                    break

            if parsed:
                for item in parsed:
                    item.required_skills = item.required_skills[:15]
                    results_by_id[item.job_id] = item
                    set_skills_cache(
                        item.job_id,
                        item.required_skills,
                        item.nice_to_have,
                        item.experience_level,
                    )

    # Deterministic fallback only for any postings still missing after Gemini / when key is absent
    for p in postings:
        if p.job_id not in results_by_id:
            req, nice, level = extract_skills_deterministic(p.title, p.description)
            results_by_id[p.job_id] = ExtractedPostingSkills(
                job_id=p.job_id,
                required_skills=req,
                nice_to_have=nice,
                experience_level=level,  # type: ignore[arg-type]
            )
            used_fallback = True

    mode: Literal["gemini", "deterministic_fallback", "mixed"]
    if used_gemini and used_fallback:
        mode = "mixed"
    elif used_fallback:
        mode = "deterministic_fallback"
    else:
        mode = "gemini"

    ordered = [results_by_id[p.job_id] for p in postings if p.job_id in results_by_id]
    return ordered, used_cache, mode


def _build_deterministic_roadmap(
    missing_skills: List[str],
    resources_by_skill: Dict[str, List[SearchResource]],
) -> List[RoadmapWeek]:
    """Fallback 4-week plan built strictly from live Scrapingdog search URLs."""
    focus_pool = missing_skills[:4] if missing_skills else ["Core Fundamentals"]
    while len(focus_pool) < 4:
        focus_pool.append(focus_pool[-1])

    weeks: List[RoadmapWeek] = []
    for week_num in range(1, 5):
        skill = focus_pool[week_num - 1]
        links = resources_by_skill.get(skill, [])[:2]
        if week_num <= 2:
            tasks = [
                f"Complete core {skill} syntax, concepts, and official walkthroughs.",
                f"Build 2 small hands-on exercises applying {skill} to real UI or data problems.",
                f"Document key {skill} patterns and edge cases in a GitHub README.",
            ]
            summary = f"Build strong foundations in {skill} and verify with small practical drills."
        elif week_num == 3:
            tasks = [
                f"Integrate {skill} into a mini end-to-end project aligned with local job specs.",
                f"Write tests and clean error handling around your {skill} workflow.",
                f"Review 3 real job descriptions mentioning {skill} and check every requirement.",
            ]
            summary = f"Apply {skill} inside a realistic portfolio component."
        else:
            tasks = [
                f"Polish and deploy a capstone project demonstrating {skill} and earlier week skills.",
                "Run a timed mock interview covering architecture and debugging trade-offs.",
                "Update resume bullets with measurable outcomes and live project links.",
            ]
            summary = f"Ship your capstone combining {skill} with interview-ready portfolio proof."

        weeks.append(
            RoadmapWeek(
                week=week_num,
                focus_skill=skill,
                summary=summary,
                tasks=tasks,
                resources=links,
            )
        )
    return weeks


async def generate_roadmap_plan(
    role: str,
    missing_skills: List[str],
    resources_by_skill: Dict[str, List[SearchResource]],
) -> Tuple[List[RoadmapWeek], bool, Literal["gemini", "deterministic_fallback"]]:
    """Order verified Scrapingdog search resources into a 4-week plan via Gemini or fallback."""
    allowed_urls: Set[str] = {
        res.url
        for res_list in resources_by_skill.values()
        for res in res_list
        if res.url
    }
    resource_by_url: Dict[str, SearchResource] = {
        res.url: res
        for res_list in resources_by_skill.values()
        for res in res_list
        if res.url
    }

    if not settings.gemini_api_key.strip():
        return _build_deterministic_roadmap(missing_skills, resources_by_skill), False, "deterministic_fallback"

    prompt_input = {
        "target_role": role,
        "top_missing_skills": missing_skills[:5],
        "verified_search_results": {
            skill: [r.model_dump() for r in res_list]
            for skill, res_list in resources_by_skill.items()
        },
    }
    base_prompt = (
        "Create a 4-week (30-day) practical learning roadmap for an Indian engineering student.\n"
        "Return ONLY a JSON array of 4 objects, one for week 1..4:\n"
        '{"week": 1, "focus_skill": str, "summary": str, "tasks": [str], '
        '"resources": [{"title": str, "url": str, "snippet": str}]}\n'
        "STRICT RULES:\n"
        "- Each week has 3 to 5 concrete actionable tasks and 1 to 2 resources.\n"
        "- Use ONLY URLs copied verbatim from verified_search_results. NEVER invent or modify URLs.\n"
        "- If no verified URL fits a week, return an empty resources array [].\n"
    )

    last_err = ""
    for attempt in range(2):
        prompt = f"{base_prompt}\n{('Fix JSON error: ' + last_err) if last_err else ''}\nInput:\n{json.dumps(prompt_input, ensure_ascii=False)}"
        try:
            raw_text, was_cached = await _call_gemini_json(prompt, cache_tag=f"roadmap_a{attempt}")
            weeks = ROADMAP_ADAPTER.validate_json(_extract_json_text(raw_text))
            if len(weeks) != 4:
                raise ValueError("Expected exactly 4 weeks")

            # Enforce hard rule: drop any URL not strictly in Scrapingdog results
            sanitized_weeks: List[RoadmapWeek] = []
            for w in weeks:
                verified_links: List[SearchResource] = []
                for res in w.resources:
                    if res.url in allowed_urls:
                        verified_links.append(resource_by_url[res.url])
                sanitized_weeks.append(
                    RoadmapWeek(
                        week=w.week,
                        focus_skill=w.focus_skill,
                        summary=w.summary,
                        tasks=w.tasks[:5],
                        resources=verified_links[:2],
                    )
                )
            return sanitized_weeks, was_cached, "gemini"
        except (ValidationError, ValueError, json.JSONDecodeError) as exc:
            last_err = str(exc)[:180]
        except LLMError:
            break

    return _build_deterministic_roadmap(missing_skills, resources_by_skill), False, "deterministic_fallback"
