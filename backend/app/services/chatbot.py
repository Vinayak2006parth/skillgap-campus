import re
from typing import List, Optional, Tuple
import httpx

from app.cache import get_latest_postings_cache, get_postings_cache, make_query_key
from app.config import settings
from app.models import ChatRequest, ChatResponse, NormalizedPosting
from app.services.llm import extract_skills_for_postings
from app.services.scrapingdog import ScrapingdogClient, ScrapingdogError
from app.services.scoring import compute_compensation_summary, compute_skill_demand
from app.services.skills import normalize_skill_list


GREETING_RE = re.compile(r"^\s*(hi|hello|hey|hii+|namaste|hola|yo|good\s+(morning|afternoon|evening)|help)\b[!.?\s]*$", re.I)

ALLOWED_KEYWORDS = {
    "skill", "skills", "gap", "gaps", "match", "score", "readiness", "role", "roles",
    "job", "jobs", "internship", "internships", "intern", "fresher", "company", "companies",
    "salary", "stipend", "ctc", "lpa", "pay", "remote", "wfh", "resume", "cv", "project",
    "projects", "portfolio", "roadmap", "week", "plan", "study", "learn", "learning",
    "course", "courses", "video", "videos", "youtube", "tutorial", "interview", "dsa",
    "coding", "tech", "stack", "python", "java", "c++", "javascript", "typescript",
    "react", "next", "node", "sql", "mysql", "postgres", "mongodb", "docker", "aws",
    "kubernetes", "git", "fastapi", "django", "ml", "ai", "data", "analyst", "developer",
    "engineer", "devops", "cloud", "cyber", "qa", "testing", "figma", "apply", "pitch",
    "cover letter", "placement", "tpo", "campus", "branch", "cse", "it", "ece", "mca",
    "unlock", "boost", "improve", "compare", "switch", "city", "jaipur", "bengaluru",
    "delhi", "mumbai", "pune", "hyderabad", "india", "sheet", "sheets", "report",
    "career", "hiring", "market", "demand", "scrapingdog", "linkedin", "google jobs",
}

OFF_TOPIC_PATTERNS = [
    r"\b(recipe|cook|biryani|pasta|pizza|diet|workout)\b",
    r"\b(cricket|ipl|football|fifa|movie|film|netflix|song|lyrics|anime|game|pubg|bgmi)\b",
    r"\b(poem|poetry|story|joke|shayari|horoscope|astrology|kundli)\b",
    r"\b(politics|election|minister|president|prime minister|war|religion)\b",
    r"\b(capital of|who invented|history of|world war|photosynthesis|newton'?s law)\b",
    r"\b(girlfriend|boyfriend|dating|breakup|love advice)\b",
    r"\b(crypto coin|buy stock|nifty|sensex|betting|casino)\b",
]


def is_career_topic_allowed(message: str) -> Tuple[bool, str]:
    """Strict topic guardrail allowing SkillGap / career / tech-stack questions only."""
    clean = (message or "").strip()
    if not clean:
        return False, "greeting_or_empty"
    if GREETING_RE.match(clean):
        return True, "greeting"

    low = clean.lower()
    for pat in OFF_TOPIC_PATTERNS:
        if re.search(pat, low):
            return False, "off_topic"

    if any(kw in low for kw in ALLOWED_KEYWORDS):
        return True, "career_keyword"

    # Reject long unrelated prompts that have zero career/tech relevance
    if len(clean.split()) >= 4:
        return False, "unrelated"

    return True, "short_query"


def _extract_scrapingdog_chatgpt_text(data: object) -> str:
    if not isinstance(data, dict):
        return ""
    md = str(data.get("markdown") or "").strip()
    if md:
        return md
    conv = data.get("conversation") or []
    if isinstance(conv, list):
        parts: List[str] = []
        for ex in reversed(conv):
            if isinstance(ex, dict) and ex.get("role") == "assistant":
                if ex.get("markdown"):
                    return str(ex["markdown"]).strip()
                for blk in ex.get("response") or []:
                    if isinstance(blk, dict):
                        if blk.get("text"):
                            parts.append(str(blk["text"]).strip())
                        for it in blk.get("items") or []:
                            if isinstance(it, dict) and it.get("text"):
                                parts.append(f"- {it['text']}")
                break
        return "\n".join(p for p in parts if p).strip()
    return ""


async def _call_openai_chat(system_prompt: str, req: ChatRequest) -> Optional[str]:
    key = settings.openai_api_key.strip()
    if not key:
        return None
    messages = [{"role": "system", "content": system_prompt}]
    for h in req.history[-4:]:
        messages.append({"role": h.role, "content": h.content[:600]})
    messages.append({"role": "user", "content": req.message})
    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                json={"model": "gpt-4o-mini", "temperature": 0.3, "max_tokens": 450, "messages": messages},
            )
            if resp.status_code == 200:
                data = resp.json()
                text = (data.get("choices") or [{}])[0].get("message", {}).get("content", "").strip()
                return text or None
    except Exception:
        return None
    return None


async def _call_gemini_chat(system_prompt: str, req: ChatRequest) -> Optional[str]:
    key = settings.gemini_api_key.strip()
    if not key:
        return None
    model = settings.gemini_model.strip() or "gemini-2.5-flash"
    history_txt = "\n".join(f"{h.role.upper()}: {h.content[:400]}" for h in req.history[-4:])
    prompt = f"{system_prompt}\n\nRecent conversation:\n{history_txt}\n\nStudent question: {req.message}"
    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                params={"key": key},
                json={"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0.3}},
            )
            if resp.status_code == 200:
                cands = resp.json().get("candidates") or []
                parts = (cands[0].get("content") or {}).get("parts") or [] if cands else []
                text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
                return text or None
    except Exception:
        return None
    return None


async def _call_scrapingdog_chatgpt(system_prompt: str, message: str) -> Optional[str]:
    key = settings.scrapingdog_api_key.strip()
    if not key:
        return None
    prompt = (
        f"{system_prompt}\n"
        f"Student question: {message}\n"
        "Answer concisely in 3-5 bullet points with actionable steps."
    )
    try:
        async with httpx.AsyncClient(timeout=22.0) as client:
            resp = await client.get(
                "https://api.scrapingdog.com/chatgpt",
                params={"api_key": key, "prompt": prompt},
            )
            if resp.status_code == 200:
                parsed = _extract_scrapingdog_chatgpt_text(resp.json())
                if len(parsed) >= 20:
                    return parsed
    except Exception:
        return None
    return None


async def _build_grounded_mentor_reply(req: ChatRequest, market_context: dict) -> str:
    low = req.message.lower()
    role = req.role
    city = req.city
    score = req.match_score
    covered = req.covered_skills or normalize_skill_list(req.skills)
    missing = req.missing_skills or market_context.get("top_missing", [])

    if GREETING_RE.match(req.message.strip()):
        top_gaps = ", ".join(missing[:3]) if missing else "your next target role stack"
        return (
            f"Hi! I'm your **SkillGap Career Assistant** for **{role} ({city})**.\n\n"
            f"- **Current Readiness:** `{score}%` ({len(covered)} skills matched)\n"
            f"- **Top Priority Gaps:** {top_gaps}\n\n"
            "Ask me anything about your missing skills, salary/stipend ranges, resume improvements, projects to build, or which jobs to apply to first."
        )

    if any(k in low for k in ("salary", "stipend", "ctc", "lpa", "pay", "package")):
        comp = market_context.get("comp_summary") or "compensation details vary across postings"
        return (
            f"**Market Compensation for {role} in {city}:**\n"
            f"- {comp}\n"
            f"- **How to maximize pay:** Closing high-demand gaps like **{', '.join(missing[:3]) or 'core stack depth'}** helps unlock higher-paying listings."
        )

    if any(k in low for k in ("interview", "project", "portfolio", "resume", "cv")):
        focus = missing[:2] if missing else covered[:2]
        return (
            f"**Resume & Interview Gameplan for {role}:**\n"
            f"1. **Lead with proof:** Highlight your matched skills ({', '.join(covered[:4]) or 'core projects'}) with quantified outcomes.\n"
            f"2. **Build 1 standout project** using **{', '.join(focus) or 'REST APIs & testing'}** with clean README + live URL.\n"
            f"3. **Prep key questions:** Expect hands-on questions on {', '.join((covered + missing)[:4]) or role} fundamentals and debugging."
        )

    if any(k in low for k in ("job", "jobs", "apply", "internship", "company", "companies", "unlock")):
        companies = market_context.get("companies") or []
        comp_line = ", ".join(companies[:4]) if companies else f"active employers in {city}"
        ready_note = (
            "You already have a **strong 70%+ base** — start applying with the Guided Confirm & Apply flow."
            if score >= 70
            else f"Learning **{', '.join(missing[:3]) or 'the top 2 gaps'}** first will unlock significantly more 70%+ job matches."
        )
        return (
            f"**Live Job Strategy ({role} · {city}):**\n"
            f"- **Active Employers Observed:** {comp_line}\n"
            f"- **Next Move:** {ready_note}\n"
            f"- **Tip:** Prioritize **New (≤3d)** and **Closing Soon** listings first for highest recruiter response rates."
        )

    top3 = ", ".join(missing[:3]) if missing else "the top required market skills"
    return (
        f"For **{role} in {city}** (current readiness: **{score}%**):\n\n"
        f"- **Learn Next (Highest ROI):** Focus first on **{top3}**.\n"
        f"- **Keep Leveraging:** You already cover **{', '.join(covered[:5]) or 'starter fundamentals'}**.\n"
        f"- **4-Week Action:** Complete Week 1–2 tasks + curated YouTube lessons for **{missing[0] if missing else role}**, build one deployed mini-project, and re-run your Skill Gap Check."
    )


async def handle_career_chat(req: ChatRequest) -> ChatResponse:
    """Process a strictly career-scoped question using configured LLM / Scrapingdog / grounded fallback."""
    allowed, reason = is_career_topic_allowed(req.message)
    followups = [
        f"What should I learn first for {req.role}?",
        f"What salary or stipend can I expect in {req.city}?",
        "How should I improve my resume & projects?",
    ]

    if not allowed:
        return ChatResponse(
            reply=(
                "I'm the **SkillGap Campus Assistant**, so I can only answer questions related to **skills, target tech roles, skill gaps, resumes, projects, 30-day roadmaps, internships, live jobs, salaries, interview prep, and Placement Cell insights**.\n\n"
                "Try asking one of the career questions below!"
            ),
            allowed=False,
            engine_mode="guardrail",
            suggested_followups=followups,
        )

    # Load cached Scrapingdog market snapshot for real context injection
    cached = get_postings_cache(make_query_key(req.role, req.city)) or get_latest_postings_cache(req.role, req.city)
    market_context: dict = {"top_missing": req.missing_skills, "companies": [], "comp_summary": ""}
    if isinstance(cached, dict) and isinstance(cached.get("postings"), list) and cached["postings"]:
        postings = [NormalizedPosting(**p) for p in cached["postings"]]
        comp = compute_compensation_summary(postings)
        if comp.disclosed_count > 0:
            if comp.annual_median_lpa:
                market_context["comp_summary"] = (
                    f"{comp.disclosed_count} postings disclose pay: Median ₹{comp.annual_median_lpa}L/yr "
                    f"(Range ₹{comp.annual_min_lpa}L–₹{comp.annual_max_lpa}L) | {comp.remote_count} remote"
                )
            elif comp.monthly_median_inr:
                market_context["comp_summary"] = (
                    f"{comp.disclosed_count} postings disclose stipend/pay: Median ₹{round(comp.monthly_median_inr/1000)}K/mo "
                    f"| {comp.remote_count} remote"
                )
        companies: List[str] = []
        for p in postings:
            if p.company and p.company not in companies:
                companies.append(p.company)
            if len(companies) >= 5:
                break
        market_context["companies"] = companies
        if not req.missing_skills:
            exts, _, _ = await extract_skills_for_postings(postings[:20])
            demand = compute_skill_demand(postings[:20], exts)
            cov_set = {s.lower() for s in req.skills}
            market_context["top_missing"] = [d.skill for d in demand[:15] if d.skill.lower() not in cov_set][:5]

    system_prompt = (
        "You are SkillGap Campus Career Assistant helping an engineering student.\n"
        "STRICT TOPIC RULE: Answer ONLY questions about tech careers, skill gaps, resumes, projects, roadmaps, "
        "internships, jobs, salaries, interviews, or campus placements. Refuse unrelated topics politely.\n"
        f"Student Context -> Role: {req.role}, City: {req.city}, Branch: {req.branch}, "
        f"Match Score: {req.match_score}%, Covered: {req.covered_skills or req.skills}, "
        f"Missing Gaps: {market_context['top_missing']}, "
        f"Market Pay: {market_context['comp_summary'] or 'N/A'}, "
        f"Hiring Companies: {market_context['companies']}."
    )

    # Try fast LLM if configured -> else Scrapingdog /chatgpt -> else instant grounded mentor
    if reason != "greeting":
        openai_reply = await _call_openai_chat(system_prompt, req)
        if openai_reply:
            return ChatResponse(reply=openai_reply, allowed=True, engine_mode="openai", suggested_followups=followups)

        gemini_reply = await _call_gemini_chat(system_prompt, req)
        if gemini_reply:
            return ChatResponse(reply=gemini_reply, allowed=True, engine_mode="gemini", suggested_followups=followups)

        if req.use_scrapingdog_chatgpt:
            sd_reply = await _call_scrapingdog_chatgpt(system_prompt, req.message)
            if sd_reply:
                return ChatResponse(
                    reply=sd_reply,
                    allowed=True,
                    engine_mode="scrapingdog_chatgpt",
                    suggested_followups=followups,
                )

    grounded = await _build_grounded_mentor_reply(req, market_context)
    return ChatResponse(reply=grounded, allowed=True, engine_mode="grounded_mentor", suggested_followups=followups)
