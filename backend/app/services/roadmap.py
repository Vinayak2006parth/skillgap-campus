from typing import Dict, List, Tuple

from app.models import RoadmapResponse, SearchResource
from app.services.llm import generate_roadmap_plan
from app.services.scrapingdog import ScrapingdogClient, ScrapingdogError


# Prefer clean educational / official docs / reputable free learning sites when available
PREFERRED_DOMAINS = (
    "developer.mozilla.org",
    "react.dev",
    "nextjs.org",
    "nodejs.org",
    "docs.python.org",
    "fastapi.tiangolo.com",
    "freecodecamp.org",
    "w3schools.com",
    "geeksforgeeks.org",
    "roadmap.sh",
    "kaggle.com",
    "sqlbolt.com",
    "postgresql.org",
    "tailwindcss.com",
    "typescriptlang.org",
    "youtube.com",
    "coursera.org",
    "khanacademy.org",
    "microsoft.com",
    "learn.microsoft.com",
)


def _rank_search_results(organic_results: list) -> List[SearchResource]:
    """Extract SearchResource items from Scrapingdog /google response, prioritizing free tutorials."""
    resources: List[SearchResource] = []
    seen_urls = set()

    for row in organic_results:
        if not isinstance(row, dict):
            continue
        url = (row.get("link") or "").strip()
        title = (row.get("title") or "").strip()
        snippet = (row.get("snippet") or "").strip()
        if not url.startswith("http") or not title or url in seen_urls:
            continue
        seen_urls.add(url)
        resources.append(
            SearchResource(
                title=title,
                url=url,
                snippet=snippet,
                displayed_link=row.get("displayed_link"),
            )
        )

    def _priority(res: SearchResource) -> int:
        u = res.url.lower()
        return 0 if any(dom in u for dom in PREFERRED_DOMAINS) else 1

    resources.sort(key=_priority)
    return resources[:4]


async def build_roadmap(
    role: str,
    city: str,
    missing_skills: List[str],
    force_refresh: bool = False,
) -> RoadmapResponse:
    """Fetch live free learning links via Scrapingdog Google Search and build a 4-week plan."""
    target_skills = [s.strip() for s in missing_skills if s.strip()][:5]
    if not target_skills:
        target_skills = ["Git", "REST APIs", "SQL", "Docker"]

    client = ScrapingdogClient()
    resources_by_skill: Dict[str, List[SearchResource]] = {}
    any_cached = False

    for skill in target_skills[:4]:
        query = f"free {skill} tutorial course official docs"
        try:
            raw, was_cached = await client.search_google(
                query=query,
                domain="google.co.in",
                country="in",
                page=0,
                force_refresh=force_refresh,
            )
            any_cached = any_cached or was_cached
            organic = raw.get("organic_results", []) if isinstance(raw, dict) else []
            resources_by_skill[skill] = _rank_search_results(organic)
        except ScrapingdogError:
            resources_by_skill[skill] = []

    weeks, llm_cached, mode = await generate_roadmap_plan(
        role=role,
        missing_skills=target_skills,
        resources_by_skill=resources_by_skill,
    )
    return RoadmapResponse(
        role=role,
        city=city,
        is_cached=any_cached or llm_cached,
        generation_mode=mode,
        weeks=weeks,
    )
