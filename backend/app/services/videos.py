from typing import Any, Dict, List

from app.models import SkillVideosGroup, VideoLesson
from app.services.scrapingdog import ScrapingdogClient, ScrapingdogError


def _parse_youtube_results(raw: Any, limit: int = 3) -> List[VideoLesson]:
    """Normalize Scrapingdog /youtube/search JSON items into VideoLesson models."""
    if not isinstance(raw, dict):
        return []
    candidates = raw.get("video_results") or raw.get("videos") or raw.get("organic_results") or []
    if not isinstance(candidates, list):
        return []

    lessons: List[VideoLesson] = []
    seen_links = set()
    for row in candidates:
        if not isinstance(row, dict):
            continue
        link = str(row.get("link") or row.get("url") or "").strip()
        title = str(row.get("title") or "").strip()
        if not link.startswith("http") or not title or link in seen_links:
            continue
        seen_links.add(link)

        ch_raw = row.get("channel")
        if isinstance(ch_raw, dict):
            channel = str(ch_raw.get("name") or ch_raw.get("title") or "YouTube").strip()
        elif isinstance(ch_raw, str):
            channel = ch_raw.strip()
        else:
            channel = str(row.get("channel_name") or "YouTube").strip()

        thumb_raw = row.get("thumbnail")
        if isinstance(thumb_raw, dict):
            thumbnail = str(thumb_raw.get("static") or thumb_raw.get("rich") or "").strip() or None
        elif isinstance(thumb_raw, str) and thumb_raw.startswith("http"):
            thumbnail = thumb_raw.strip()
        else:
            thumbnail = None

        duration = str(row.get("length") or row.get("duration") or "").strip() or None
        views = str(row.get("views") or "").strip() or None
        lessons.append(
            VideoLesson(
                title=title,
                url=link,
                channel=channel or "YouTube",
                duration=duration,
                views=views,
                thumbnail=thumbnail,
            )
        )
        if len(lessons) >= limit:
            break
    return lessons


async def fetch_videos_for_skills(skills: List[str], force_refresh: bool = False) -> List[SkillVideosGroup]:
    """Fetch curated YouTube tutorials for up to 4 skills via Scrapingdog /youtube/search."""
    clean_skills = [s.strip() for s in skills if s.strip()][:4]
    if not clean_skills:
        return []

    client = ScrapingdogClient(timeout=30.0)
    groups: List[SkillVideosGroup] = []
    for skill in clean_skills:
        query = f"{skill.strip().lower()} tutorial"
        videos: List[VideoLesson] = []
        cached = False
        try:
            raw, cached = await client.search_youtube(
                search_query=query,
                country="us",
                language="en",
                force_refresh=force_refresh,
            )
            videos = _parse_youtube_results(raw, limit=3)
            if not videos:
                # Fallback to Scrapingdog Google Search site:youtube.com
                g_raw, g_cached = await client.search_google(
                    query=f"site:youtube.com {skill.strip()} tutorial full course",
                    country="in",
                    domain="google.co.in",
                )
                cached = cached or g_cached
                org = g_raw.get("organic_results", []) if isinstance(g_raw, dict) else []
                for row in org:
                    if isinstance(row, dict) and "youtube.com" in str(row.get("link", "")):
                        videos.append(
                            VideoLesson(
                                title=str(row.get("title") or skill).strip(),
                                url=str(row.get("link")).strip(),
                                channel="YouTube",
                            )
                        )
                    if len(videos) >= 3:
                        break
        except ScrapingdogError:
            videos = []
        groups.append(SkillVideosGroup(skill=skill, is_cached=cached, videos=videos))
    return groups
