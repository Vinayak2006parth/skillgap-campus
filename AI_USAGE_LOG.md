# AI Usage Log

Log of AI tools used during the hackathon, what was generated, and what was reviewed/modified by the team.

---

## Phase 0 — Repo Scaffold, Env Handling, Scrapingdog Client & Probe
- **Tool:** Antigravity AI coding assistant
- **What was generated:**
  - Monorepo folder structure (`/frontend`, `/backend`), `.gitignore`, `.env.example`, `README.md`, and `AI_USAGE_LOG.md`.
  - FastAPI backend scaffold (`backend/app/config.py`, `backend/app/cache.py`, `backend/app/services/scrapingdog.py`, `backend/app/main.py`) with SQLite + disk JSON caching keyed by `role|city|date` and request parameters.
  - Phase 0 probe script (`backend/probe_jobs.py`) to inspect live Scrapingdog job search, job overview, and Google Jobs response schemas for "Web Developer" in Jaipur.
  - Next.js (TypeScript + Tailwind CSS) frontend scaffold in `/frontend`.
- **What we reviewed / changed:**
  - Verified Scrapingdog endpoint parameters (`field`, `geoid`, `location`, `job_id`, `country`, `domain`) against official Scrapingdog documentation and ran live probe confirming **Path A** (Job Overview and Google Jobs return full descriptions).
  - Kept all API keys strictly in `.env` (excluded via `.gitignore`).

## Phase 1 — Live Job Aggregation, Skill Extraction & Demand Scoring
- **Tool:** Antigravity AI coding assistant
- **What was generated:**
  - `backend/app/models.py`, `backend/app/services/jobs.py` (LinkedIn Search + Job Overview + Google Jobs India supplement up to 50 postings), `backend/app/services/llm.py` (Gemini Flash structured JSON with Pydantic validation & 1 retry + deterministic keyword fallback), `backend/app/services/skills.py` (`rapidfuzz` + synonym map), `backend/app/services/scoring.py` (required=1.0, nice-to-have=0.5 demand share), and `backend/phase1_run.py`.
- **What we reviewed / changed:**
  - Protected short/ambiguous skill tokens (`Java` vs `JavaScript`, `C` vs `CSS`) from fuzzy collision, scrubbed emails/phones before LLM prompts, and verified normalization deterministically.

## Phase 2 & Phase 3 — Match Score, Evidence Drawer & 30-Day Roadmap
- **Tool:** Antigravity AI coding assistant
- **What was generated:**
  - `backend/app/services/roadmap.py` using Scrapingdog `/google` (`google.co.in`) to fetch verified free learning links and strictly filtering LLM output so zero invented URLs can appear.
  - Next.js frontend UI components following Section 10 design tokens & 3D spec (`HeroRadar3D.tsx`, `TiltCard.tsx`, `MatchScoreRing.tsx`, `DemandChart.tsx`, `EvidenceDrawer.tsx`, `RoadmapTimeline.tsx`, `StudentForm.tsx`, `ResultsView.tsx`).
- **What we reviewed / changed:**
  - Inspected Scrapingdog `/google` live JSON response keys (`organic_results[].title/link/snippet`), used native `<dialog>` `showModal()` for accessible evidence drawer focus/scroll containment, and added `prefers-reduced-motion` + mobile WebGL fallbacks.

## Phase 4 & Phase 5 — Placement Dashboard, Consented Survey, Cache Pre-warming & Eval
- **Tool:** Antigravity AI coding assistant
- **What was generated:**
  - `backend/app/services/campus.py` (42 seeded `is_sample=1` profiles across CSE/IT/AI&DS/ECE/MCA, `POST /survey` storing `is_sample=0` anonymous profiles, branch aggregation, workshop priority scoring).
  - `frontend/components/PlacementDashboard.tsx` (branch tabs, sample/real data provenance banner, suggested workshops, consented survey form).
  - `backend/prewarm_cache.py` pre-warming live Scrapingdog caches for `Web Developer`, `Data Analyst`, and `Software Engineer Intern` in Jaipur.
  - `eval/labeled_postings.json` (20 hand-labelled postings) and `eval/evaluate.py`, plus `backend/tests/test_api.py`.
- **What we reviewed / changed:**
  - Ran `eval/evaluate.py` and updated `SYNONYM_MAP` (`"apache spark"`) after inspecting missed-skill diagnostics; verified `pytest` suite and `next build`.

## Phase 6 — Documentation & Submission Prep
- **Tool:** Antigravity AI coding assistant
- **What was generated:**
  - Final `README.md` covering problem, Scrapingdog endpoints, architecture, local setup, evaluation, and AI disclosure.
- **What we reviewed / changed:**
  - Verified `.gitignore` excludes `.env`, caches, and local SQLite DB before committing.

## Phase 7 — UI/UX Polish & Feature Expansion
- **Tool:** Antigravity AI coding assistant
- **What was generated:**
  - Upgraded visual design and micro-interactions across `globals.css`, `Navbar.tsx`, `StudentForm.tsx`, `MatchScoreRing.tsx`, `DemandChart.tsx`, `EvidenceDrawer.tsx`, `RoadmapTimeline.tsx`, `ResultsView.tsx`, `PlacementDashboard.tsx`, and `app/page.tsx`.
  - Added **Side-by-Side Role Comparison** (`RoleCompareView.tsx`), **Custom Role & City input**, **Browser-side Resume Skill Auto-Detect**, **Interactive 30-Day Task Checklist** (persisted in `localStorage`), **Bookmarkable Share Links**, **Print/PDF Report Export**, and **Campus Readiness Leaderboard** rankings.
- **What we reviewed / changed:**
  - Verified `eslint .`, `next build`, `pytest backend/tests/test_api.py`, and `eval/evaluate.py` after all frontend upgrades.
