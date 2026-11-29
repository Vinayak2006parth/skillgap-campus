# SkillGap Campus

> **"Colleges teach for the syllabus. Employers hire for the market."**

SkillGap Campus turns live job postings from Scrapingdog into two actionable answers:
1. **Student View:** Enter your target role, city, branch, and current skills → get market demand ranking, weighted match score, missing skills backed by real posting evidence, and a 30-day learning roadmap using verified search links.
2. **Placement Cell View:** Aggregate anonymous student skill profiles by branch → identify campus-wide skill gaps, workshop priority scores, and active hiring companies to approach.

---

## Problem & Motivation
- Graduate employability in India sits at **56.35%** (*India Skills Report 2026*), and B.E./B.Tech sits at **70.15%** — the core gap is alignment between syllabus preparation and live employer requirements.
- Tier-2 hubs like **Jaipur** are underrepresented in global career tools, and placement cells often plan semester trainings without live regional hiring data.

---

## Architecture & Scrapingdog APIs Used
One repository (`/frontend` + `/backend`), no microservices, with API keys strictly on the backend:

| Scrapingdog Endpoint | Purpose | Notes |
| --- | --- | --- |
| `https://api.scrapingdog.com/jobs` (`field`, `geoid`, `page`) | LinkedIn job search listings | Discovers `job_id`s for target roles & Jaipur (`geoid=90009644`) / India (`102713980`) |
| `https://api.scrapingdog.com/jobs` (`job_id`) | LinkedIn Job Overview | Path A verified: returns full `job_description`, `Seniority_level`, `Employment_type` |
| `https://api.scrapingdog.com/google_jobs` (`query`, `country=in`, `domain=google.co.in`) | Google Jobs India backup & supplement | Returns full `description`, `apply_options`, `job_highlights`, and pagination |
| `https://api.scrapingdog.com/google` (`query`, `domain=google.co.in`, `country=in`) | Google Search (SERP) | Fetches real, free tutorials and official docs for the 30-day roadmap (zero invented URLs) |

All Scrapingdog and LLM responses are cached in **SQLite** (`backend/data/skillgap.db`) and **disk JSON** (`backend/cache/`), keyed by `role|city|date` and request parameters. If a live API call fails, cached results are served with a **"Cached"** badge.

---

## Tech Stack
- **Frontend:** Next.js 16 (TypeScript), Tailwind CSS v4, Recharts, Framer Motion, React Three Fiber + Drei, Lucide React
- **Backend:** FastAPI, `httpx`, Pydantic, `rapidfuzz` (deterministic skill normalization + synonym map)
- **LLM:** Gemini Flash family (`GEMINI_MODEL` configured via `.env`, structured JSON + Pydantic validation + 1 retry, plus deterministic keyword fallback when `GEMINI_API_KEY` is omitted)
- **Database & Cache:** SQLite (`postings_cache`, `skills_cache`, `students`, `results`, `http_cache`) with optional Supabase Postgres env config

---

## How to Run Locally

### 1. Configure Environment
Copy `.env.example` to `.env` and fill in your keys:
```bash
cp .env.example .env
```
Required / optional variables in `.env`:
- `SCRAPINGDOG_API_KEY` — Scrapingdog API key
- `GEMINI_API_KEY` — Google AI Studio key
- `GEMINI_MODEL` — e.g. `gemini-2.5-flash`
- `NEXT_PUBLIC_API_URL` — defaults to `http://localhost:8000`

### 2. Start Backend (FastAPI)
```bash
cd backend
.venv\Scripts\activate   # or source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 3. Pre-warm Cache (Optional / Recommended for Demo)
```bash
python backend/prewarm_cache.py
```
Pre-caches live postings and verified learning links for **Web Developer**, **Data Analyst**, and **Software Engineer Intern** in **Jaipur**.

### 4. Start Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

### 5. Run Tests & Skill Extraction Evaluation
```bash
backend\.venv\Scripts\python.exe -m pytest backend\tests\test_api.py -v
backend\.venv\Scripts\python.exe eval\evaluate.py
```

---

## API Routes
- `GET /health` — Backend & env status
- `GET /roles` — Preset roles, cities, branches, and cache counts
- `POST /analyze` — Demand ranking (top 15), match score, missing skills, evidence postings, hiring companies
- `POST /roadmap` — 4-week (30-day) plan using only live Scrapingdog Google Search links
- `GET /campus-report?branch=...&role=...` — Branch aggregation, workshop priority scores, sample/real data counts
- `POST /survey` — Consented anonymous student skill profile (`is_sample=false`, zero PII)

---

## AI Tools Used
See [`AI_USAGE_LOG.md`](./AI_USAGE_LOG.md) for the full phase-by-phase breakdown of AI assistance, generated modules, and team review/verification.
