"""Pre-warm Scrapingdog postings and Google Search learning-link caches for all 3 demo roles."""

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.services.jobs import fetch_postings_for_role  # noqa: E402
from app.services.llm import extract_skills_for_postings  # noqa: E402
from app.services.roadmap import build_roadmap  # noqa: E402
from app.services.scoring import compute_skill_demand  # noqa: E402


DEMO_ROLES = ["Web Developer", "Data Analyst", "Software Engineer Intern"]
CITY = "Jaipur"


async def prewarm() -> None:
    for role in DEMO_ROLES:
        print(f"\n--- Pre-warming '{role}' in '{CITY}' ---")
        postings, p_cached = await fetch_postings_for_role(role=role, city=CITY, target_count=50)
        print(f"  Postings: {len(postings)} (cached={p_cached})")

        extractions, l_cached, mode = await extract_skills_for_postings(postings)
        demand = compute_skill_demand(postings, extractions)
        top_names = [d.skill for d in demand[:15]]
        print(f"  Extraction mode={mode} (cached={l_cached}) | Top 8 skills: {top_names[:8]}")

        # Pre-warm Scrapingdog Google Search learning links for top 4 high-demand skills
        top_for_links = [d.skill for d in demand[:4]]
        roadmap = await build_roadmap(role=role, city=CITY, missing_skills=top_for_links)
        link_count = sum(len(w.resources) for w in roadmap.weeks)
        print(f"  Roadmap links cached: {link_count} verified URLs (cached={roadmap.is_cached})")


if __name__ == "__main__":
    asyncio.run(prewarm())
