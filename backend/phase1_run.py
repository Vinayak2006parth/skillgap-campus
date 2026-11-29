"""Phase 1 runner: fetch 50 postings for one role, extract skills with Gemini, normalize & print Top 15."""

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.config import settings  # noqa: E402
from app.services.jobs import fetch_postings_for_role  # noqa: E402
from app.services.llm import LLMError, extract_skills_for_postings  # noqa: E402
from app.services.scoring import compute_skill_demand  # noqa: E402


async def main() -> int:
    role = sys.argv[1] if len(sys.argv) > 1 else "Web Developer"
    city = sys.argv[2] if len(sys.argv) > 2 else "Jaipur"

    print(f"Fetching up to 50 postings for role='{role}', city='{city}'...")
    postings, postings_cached = await fetch_postings_for_role(role=role, city=city, target_count=50)
    print(f"Fetched {len(postings)} postings (cached={postings_cached}).")

    if not settings.gemini_api_key.strip():
        print("\nGEMINI_API_KEY is missing in .env.")
        print("Postings are now cached! Add GEMINI_API_KEY and GEMINI_MODEL to .env and re-run:")
        print("  backend\\.venv\\Scripts\\python.exe backend\\phase1_run.py")
        return 1

    print(f"Extracting skills using Gemini model='{settings.gemini_model}'...")
    try:
        extractions, llm_cached = await extract_skills_for_postings(postings)
    except LLMError as exc:
        print(f"LLM extraction failed: {exc}")
        return 1

    print(f"Extracted skills for {len(extractions)}/{len(postings)} postings (any_cached={llm_cached}).")
    ranking = compute_skill_demand(postings, extractions)

    print(f"\n=== TOP 15 SKILLS BY DEMAND ({role} — {city}, n={len(extractions)}) ===")
    for idx, item in enumerate(ranking[:15], start=1):
        pct = item.demand_share * 100
        print(
            f"{idx:2d}. {item.skill:<18} | demand={pct:5.1f}% "
            f"| mentions={item.mention_count}/{item.total_postings} "
            f"(req={item.required_count}, nice={item.nice_to_have_count})"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
