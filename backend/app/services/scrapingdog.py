from datetime import date
import json
from typing import Any, Dict, Optional, Tuple
import httpx

from app.cache import get_http_cache, set_http_cache
from app.config import settings


BASE_URL = "https://api.scrapingdog.com"

# Known LinkedIn GeoIDs for Indian target cities / fallback
INDIA_GEOIDS: Dict[str, str] = {
    "jaipur": "90009644",
    "india": "102713980",
    "bengaluru": "105214831",
    "bangalore": "105214831",
    "delhi": "115918471",
    "mumbai": "106164952",
    "hyderabad": "105556991",
    "pune": "114806696",
}


class ScrapingdogError(Exception):
    """Raised when a live Scrapingdog request fails and no cache exists."""


class ScrapingdogClient:
    """Async Scrapingdog API client with disk/SQLite caching and stale fallback."""

    def __init__(self, api_key: Optional[str] = None, timeout: float = 30.0) -> None:
        self.api_key = (api_key if api_key is not None else settings.scrapingdog_api_key).strip()
        self.timeout = timeout

    def _build_cache_key(self, endpoint: str, params: Dict[str, Any], scope_tag: str = "") -> str:
        clean_params = {k: v for k, v in sorted(params.items()) if k != "api_key" and v is not None}
        day_str = date.today().isoformat()
        return f"{endpoint}|{scope_tag}|{day_str}|{json.dumps(clean_params, sort_keys=True)}"

    async def _get_cached_or_fetch(
        self,
        endpoint: str,
        params: Dict[str, Any],
        scope_tag: str = "",
        force_refresh: bool = False,
    ) -> Tuple[Any, bool]:
        """Return (payload, is_cached). Falls back to cache if live request fails."""
        cache_key = self._build_cache_key(endpoint, params, scope_tag=scope_tag)

        if not force_refresh:
            cached = get_http_cache(cache_key)
            if cached is not None:
                return cached, True

        if not self.api_key:
            cached = get_http_cache(cache_key)
            if cached is not None:
                return cached, True
            raise ScrapingdogError("SCRAPINGDOG_API_KEY is missing in .env and no cached response exists.")

        request_params = {k: v for k, v in params.items() if v is not None}
        request_params["api_key"] = self.api_key
        url = f"{BASE_URL}/{endpoint.lstrip('/')}"

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                resp = await client.get(url, params=request_params)
                resp.raise_for_status()
                ctype = (resp.headers.get("content-type") or "").lower()
                if endpoint == "scrape" and "application/json" not in ctype:
                    payload: Any = {"html": resp.text, "status_code": resp.status_code}
                else:
                    try:
                        payload = resp.json()
                    except Exception:
                        payload = {"html": resp.text, "status_code": resp.status_code}
        except Exception as exc:
            # Serve cached data if live Scrapingdog call fails
            cached = get_http_cache(cache_key)
            if cached is not None:
                return cached, True
            raise ScrapingdogError(f"Scrapingdog request failed for /{endpoint}: {exc}") from exc

        set_http_cache(cache_key, endpoint, payload)
        return payload, False

    async def search_linkedin_jobs(
        self,
        field: str,
        city: str = "Jaipur",
        geoid: Optional[str] = None,
        page: int = 1,
        exp_level: Optional[str] = None,
        sort_by: Optional[str] = None,
        force_refresh: bool = False,
    ) -> Tuple[Any, bool]:
        """Call Scrapingdog LinkedIn Jobs Search API (/jobs)."""
        resolved_geoid = geoid or INDIA_GEOIDS.get(city.strip().lower(), INDIA_GEOIDS["india"])
        params: Dict[str, Any] = {
            "field": field,
            "geoid": resolved_geoid,
            "page": str(page),
        }
        if exp_level:
            params["exp_level"] = exp_level
        if sort_by:
            params["sort_by"] = sort_by

        scope_tag = f"{field.strip().lower()}|{city.strip().lower()}"
        return await self._get_cached_or_fetch("jobs", params, scope_tag=scope_tag, force_refresh=force_refresh)

    async def get_job_overview(
        self,
        job_id: str,
        force_refresh: bool = False,
    ) -> Tuple[Any, bool]:
        """Call Scrapingdog Job Overview API (/jobs?job_id=...)."""
        params = {"job_id": str(job_id)}
        return await self._get_cached_or_fetch("jobs", params, scope_tag=f"job_id:{job_id}", force_refresh=force_refresh)

    async def search_google_jobs(
        self,
        query: str,
        country: str = "in",
        domain: str = "google.co.in",
        next_page_token: Optional[str] = None,
        ltype: Optional[str] = None,
        lrad: Optional[str] = None,
        chips: Optional[str] = None,
        language: Optional[str] = None,
        force_refresh: bool = False,
    ) -> Tuple[Any, bool]:
        """Call Scrapingdog Google Jobs API (/google_jobs) with optional work-mode & radius filters."""
        params: Dict[str, Any] = {
            "query": query,
            "country": country,
            "domain": domain,
        }
        if next_page_token:
            params["next_page_token"] = next_page_token
        if ltype:
            params["ltype"] = ltype
        if lrad:
            params["lrad"] = str(lrad)
        if chips:
            params["chips"] = chips
        if language:
            params["language"] = language
        return await self._get_cached_or_fetch("google_jobs", params, scope_tag=query.lower(), force_refresh=force_refresh)

    async def search_google(
        self,
        query: str,
        domain: str = "google.co.in",
        country: str = "in",
        page: int = 0,
        force_refresh: bool = False,
    ) -> Tuple[Any, bool]:
        """Call Scrapingdog Google Search API (/google) for learning resources."""
        params: Dict[str, Any] = {
            "query": query,
            "domain": domain,
            "country": country,
            "page": str(page),
        }
        return await self._get_cached_or_fetch("google", params, scope_tag=query.lower(), force_refresh=force_refresh)

    async def scrape_webpage(
        self,
        target_url: str,
        dynamic: bool = False,
        wait: Optional[int] = None,
        stealth_mode: bool = False,
        premium: bool = False,
        force_refresh: bool = False,
    ) -> Tuple[Any, bool]:
        """Scrapingdog General Web Scraping API (/scrape) for .com job portals & career pages."""
        params: Dict[str, Any] = {
            "url": target_url,
            "dynamic": str(dynamic).lower(),
        }
        if wait is not None and wait > 0:
            params["wait"] = str(wait)
        if stealth_mode:
            params["stealth_mode"] = "true"
        if premium:
            params["premium"] = "true"
        return await self._get_cached_or_fetch("scrape", params, scope_tag=target_url, force_refresh=force_refresh)

    async def get_instagram_profile(
        self,
        username: str,
        force_refresh: bool = False,
    ) -> Tuple[Any, bool]:
        """Call Scrapingdog Instagram Profile API (/instagram/profile) for company/career bios & bio links."""
        clean_user = username.strip().lstrip("@").lower()
        params: Dict[str, Any] = {"username": clean_user}
        return await self._get_cached_or_fetch(
            "instagram/profile", params, scope_tag=f"ig_prof:{clean_user}", force_refresh=force_refresh
        )

    async def get_instagram_posts(
        self,
        username: str,
        next_page_token: Optional[str] = None,
        force_refresh: bool = False,
    ) -> Tuple[Any, bool]:
        """Call Scrapingdog Instagram Posts API (/instagram/posts) for hiring posts, reels & captions."""
        clean_user = username.strip().lstrip("@").lower()
        params: Dict[str, Any] = {"username": clean_user}
        if next_page_token:
            params["next_page_token"] = next_page_token
        return await self._get_cached_or_fetch(
            "instagram/posts", params, scope_tag=f"ig_posts:{clean_user}", force_refresh=force_refresh
        )

    async def search_youtube(
        self,
        search_query: str,
        country: str = "in",
        language: str = "en",
        force_refresh: bool = False,
    ) -> Tuple[Any, bool]:
        """Call Scrapingdog YouTube Search API (/youtube/search) for curated learning videos."""
        params: Dict[str, Any] = {
            "search_query": search_query,
            "country": country,
            "language": language,
        }
        return await self._get_cached_or_fetch(
            "youtube/search", params, scope_tag=search_query.lower(), force_refresh=force_refresh
        )

    async def fetch_linkedin_profile(
        self,
        profile_id: str,
        force_refresh: bool = False,
    ) -> Tuple[Any, bool]:
        """Call Scrapingdog LinkedIn Profile Scraper API (/profile)."""
        params: Dict[str, Any] = {
            "type": "profile",
            "id": profile_id,
        }
        return await self._get_cached_or_fetch(
            "profile", params, scope_tag=profile_id.lower(), force_refresh=force_refresh
        )
