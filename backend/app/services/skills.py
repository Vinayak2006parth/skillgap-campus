import io
import re
import xml.etree.ElementTree as ET
import zipfile
from typing import Dict, List, Pattern, Set, Tuple
from pypdf import PdfReader
from rapidfuzz import fuzz, process


# Hand-curated synonym map -> canonical display name (deterministic, no LLM)
SYNONYM_MAP: Dict[str, str] = {
    "html": "HTML",
    "html5": "HTML",
    "html/css": "HTML",
    "css": "CSS",
    "css3": "CSS",
    "scss": "Sass",
    "sass": "Sass",
    "js": "JavaScript",
    "javascript": "JavaScript",
    "es6": "JavaScript",
    "ecmascript": "JavaScript",
    "ts": "TypeScript",
    "typescript": "TypeScript",
    "react": "React",
    "reactjs": "React",
    "react.js": "React",
    "react js": "React",
    "next": "Next.js",
    "nextjs": "Next.js",
    "next.js": "Next.js",
    "next js": "Next.js",
    "vue": "Vue.js",
    "vuejs": "Vue.js",
    "vue.js": "Vue.js",
    "angular": "Angular",
    "angularjs": "Angular",
    "tailwind": "Tailwind CSS",
    "tailwindcss": "Tailwind CSS",
    "tailwind css": "Tailwind CSS",
    "bootstrap": "Bootstrap",
    "node": "Node.js",
    "nodejs": "Node.js",
    "node.js": "Node.js",
    "node js": "Node.js",
    "express": "Express.js",
    "expressjs": "Express.js",
    "express.js": "Express.js",
    "nest": "NestJS",
    "nestjs": "NestJS",
    "python": "Python",
    "py": "Python",
    "django": "Django",
    "flask": "Flask",
    "fastapi": "FastAPI",
    "fast api": "FastAPI",
    "php": "PHP",
    "laravel": "Laravel",
    "wordpress": "WordPress",
    "shopify": "Shopify",
    "java": "Java",
    "spring": "Spring Boot",
    "springboot": "Spring Boot",
    "spring boot": "Spring Boot",
    "c++": "C++",
    "cpp": "C++",
    "c#": "C#",
    "csharp": "C#",
    ".net": ".NET",
    "dotnet": ".NET",
    "go": "Go",
    "golang": "Go",
    "sql": "SQL",
    "mysql": "MySQL",
    "postgres": "PostgreSQL",
    "postgresql": "PostgreSQL",
    "sqlite": "SQLite",
    "mongo": "MongoDB",
    "mongodb": "MongoDB",
    "redis": "Redis",
    "firebase": "Firebase",
    "supabase": "Supabase",
    "rest": "REST APIs",
    "rest api": "REST APIs",
    "rest apis": "REST APIs",
    "restful api": "REST APIs",
    "restful apis": "REST APIs",
    "graphql": "GraphQL",
    "git": "Git",
    "github": "Git",
    "gitlab": "Git",
    "docker": "Docker",
    "kubernetes": "Kubernetes",
    "k8s": "Kubernetes",
    "aws": "AWS",
    "amazon web services": "AWS",
    "azure": "Azure",
    "gcp": "GCP",
    "google cloud": "GCP",
    "linux": "Linux",
    "ci/cd": "CI/CD",
    "cicd": "CI/CD",
    "redux": "Redux",
    "pandas": "Pandas",
    "numpy": "NumPy",
    "excel": "Excel",
    "ms excel": "Excel",
    "microsoft excel": "Excel",
    "power bi": "Power BI",
    "powerbi": "Power BI",
    "tableau": "Tableau",
    "matplotlib": "Matplotlib",
    "seaborn": "Seaborn",
    "scikit-learn": "Scikit-learn",
    "scikit learn": "Scikit-learn",
    "sklearn": "Scikit-learn",
    "machine learning": "Machine Learning",
    "ml": "Machine Learning",
    "deep learning": "Deep Learning",
    "tensorflow": "TensorFlow",
    "pytorch": "PyTorch",
    "statistics": "Statistics",
    "data visualization": "Data Visualization",
    "data cleaning": "Data Cleaning",
    "etl": "ETL",
    "apache spark": "Apache Spark",
    "spark": "Apache Spark",
    "pyspark": "PySpark",
    "dsa": "DSA",
    "data structures": "DSA",
    "data structures and algorithms": "DSA",
    "algorithms": "DSA",
    "oop": "OOP",
    "oops": "OOP",
    "object oriented programming": "OOP",
    "system design": "System Design",
    "testing": "Testing",
    "jest": "Jest",
    "pytest": "Pytest",
    "figma": "Figma",
    "adobe xd": "Adobe XD",
    "wireframing": "Wireframing",
    "prototyping": "Prototyping",
    "ui/ux": "UI/UX Design",
    "ui ux": "UI/UX Design",
    "responsive design": "Responsive Design",
    "seo": "SEO",
    "kotlin": "Kotlin",
    "jetpack compose": "Jetpack Compose",
    "flutter": "Flutter",
    "dart": "Dart",
    "react native": "React Native",
    "swift": "Swift",
    "selenium": "Selenium",
    "cypress": "Cypress",
    "playwright": "Playwright",
    "terraform": "Terraform",
    "jenkins": "Jenkins",
    "ansible": "Ansible",
    "prometheus": "Prometheus",
    "grafana": "Grafana",
    "nlp": "NLP",
    "natural language processing": "NLP",
    "opencv": "OpenCV",
    "langchain": "LangChain",
    "wireshark": "Wireshark",
    "nmap": "Nmap",
    "owasp": "OWASP",
}

CANONICAL_VOCAB: List[str] = sorted(set(SYNONYM_MAP.values()))

PROTECTED_SHORT_TOKENS: Set[str] = {
    "c", "c++", "c#", "r", "go", "js", "ts", "py", "ui", "ux",
    "java", "css", "sql", "git", "aws", "gcp", "php", "api", "seo", "ml", "ai", "oop",
}

SOFT_SKILL_STOPLIST: Set[str] = {
    "communication", "communication skills", "teamwork", "problem solving",
    "problem-solving", "leadership", "time management", "english", "attention to detail",
    "analytical skills", "interpersonal skills", "multitasking", "adaptability",
}

# Patterns used only when GEMINI_API_KEY is absent (deterministic keyword fallback)
_FALLBACK_PATTERNS: List[Tuple[Pattern[str], str]] = []
for _alias, _canon in sorted(SYNONYM_MAP.items(), key=lambda kv: -len(kv[0])):
    # Skip ultra-ambiguous 2-letter aliases in free-text fallback matching
    if _alias in {"py", "ml", "js", "ts", "go", "next", "rest", "node", "spring", "spark"}:
        continue
    _escaped = re.escape(_alias)
    _pat = re.compile(rf"(?<![a-z0-9]){_escaped}(?![a-z0-9])", re.IGNORECASE)
    _FALLBACK_PATTERNS.append((_pat, _canon))


def normalize_skill(raw: str) -> str:
    """Normalize a raw skill name using exact synonym map + safe rapidfuzz matching."""
    cleaned = re.sub(r"\s+", " ", (raw or "").strip())
    if not cleaned:
        return ""
    lowered = cleaned.lower()

    if lowered in SOFT_SKILL_STOPLIST:
        return ""

    if lowered in SYNONYM_MAP:
        return SYNONYM_MAP[lowered]

    compact = re.sub(r"[.\-_/]+", " ", lowered).strip()
    if compact in SYNONYM_MAP:
        return SYNONYM_MAP[compact]

    if len(lowered) < 5 or lowered in PROTECTED_SHORT_TOKENS:
        return cleaned.upper() if len(cleaned) <= 3 and cleaned.isalpha() else cleaned

    match = process.extractOne(
        lowered,
        [c.lower() for c in CANONICAL_VOCAB],
        scorer=fuzz.WRatio,
        score_cutoff=88,
    )
    if match:
        matched_lower, _, idx = match
        if abs(len(matched_lower) - len(lowered)) <= 4 or matched_lower.split()[0] == lowered.split()[0]:
            return CANONICAL_VOCAB[idx]

    return cleaned


def normalize_skill_list(skills: List[str]) -> List[str]:
    """Normalize and deduplicate a list of skills preserving order."""
    seen: Set[str] = set()
    out: List[str] = []
    for raw in skills:
        norm = normalize_skill(raw)
        if norm and norm.lower() not in seen:
            seen.add(norm.lower())
            out.append(norm)
    return out


_INTERN_TITLE_PAT = re.compile(
    r"\b(intern|internship|trainee|apprentice|summer\s+analyst)\b",
    re.IGNORECASE,
)
_INTERN_DESC_PAT = re.compile(
    r"\b(internship|summer\s+intern|software\s+intern|web\s+intern|data\s+intern)\b",
    re.IGNORECASE,
)
_PAID_TRAINING_PAT = re.compile(
    r"\b(registration\s+fee|training\s+fee|security\s+deposit|pay\s+for\s+certificate|course\s+fee|stipend\s+after\s+fee)\b",
    re.IGNORECASE,
)


def is_intern_posting(title: str, description: str = "") -> bool:
    """Return True if a posting is strictly an internship/trainee role (avoids 'internal' noise)."""
    return bool(_INTERN_TITLE_PAT.search(title or "") or _INTERN_DESC_PAT.search(description or ""))


def has_paid_training_warning(description: str) -> bool:
    """Detect common pay-to-intern or certificate-fee patterns in internship descriptions."""
    return bool(_PAID_TRAINING_PAT.search(description or ""))


def extract_skills_deterministic(
    title: str,
    description: str,
    max_required: int = 15,
) -> Tuple[List[str], List[str], str]:
    """Deterministic lexicon fallback extractor when GEMINI_API_KEY is not configured."""
    combined = f"{title}\n{description}"
    lower_combined = combined.lower()

    # Split optional nice-to-have section if present
    nice_split = re.split(
        r"(?:nice to have|good to have|preferred qualifications|bonus skills|preferred skills)[:\s]",
        lower_combined,
        maxsplit=1,
    )
    main_text = nice_split[0]
    nice_text = nice_split[1] if len(nice_split) > 1 else ""

    required: List[str] = []
    seen_req: Set[str] = set()
    for pat, canon in _FALLBACK_PATTERNS:
        if pat.search(main_text) and canon not in seen_req:
            seen_req.add(canon)
            required.append(canon)
        if len(required) >= max_required:
            break

    nice: List[str] = []
    seen_nice: Set[str] = set(seen_req)
    if nice_text:
        for pat, canon in _FALLBACK_PATTERNS:
            if pat.search(nice_text) and canon not in seen_nice:
                seen_nice.add(canon)
                nice.append(canon)

    if is_intern_posting(title, description):
        level = "intern"
    elif any(k in lower_combined for k in ("fresher", "0-1 year", "0 - 1 year", "entry level", "graduate")):
        level = "fresher"
    elif any(k in lower_combined for k in ("senior", "5+ years", "lead")):
        level = "senior"
    elif any(k in lower_combined for k in ("mid", "3+ years", "4+ years")):
        level = "mid"
    else:
        level = "junior"

    return required, nice, level


def extract_text_from_document_bytes(filename: str, raw_bytes: bytes) -> str:
    """Extract raw text from PDF, DOCX, or plain-text bytes purely in-memory."""
    lower_name = (filename or "").lower()
    text = ""

    if lower_name.endswith(".pdf"):
        reader = PdfReader(io.BytesIO(raw_bytes))
        pages = [page.extract_text() or "" for page in reader.pages]
        text = "\n".join(pages)
    elif lower_name.endswith(".docx"):
        with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
            if "word/document.xml" in zf.namelist():
                xml_bytes = zf.read("word/document.xml")
                root = ET.fromstring(xml_bytes)
                text = " ".join(elem.text for elem in root.iter() if elem.text)
    else:
        try:
            text = raw_bytes.decode("utf-8")
        except UnicodeDecodeError:
            text = raw_bytes.decode("latin-1", errors="ignore")

    return text


def extract_resume_details_from_bytes(filename: str, raw_bytes: bytes) -> Tuple[List[str], int, str]:
    """Parse PDF, DOCX, or plain-text resume bytes and return (skills, char_count, clean_excerpt)."""
    text = extract_text_from_document_bytes(filename, raw_bytes)
    cleaned = re.sub(r"\s+", " ", text).strip()
    if not cleaned:
        return [], 0, ""

    req, nice, _ = extract_skills_deterministic("", cleaned, max_required=50)
    combined = normalize_skill_list(req + nice)
    return combined, len(cleaned), cleaned[:900]


def extract_skills_from_resume_bytes(filename: str, raw_bytes: bytes) -> Tuple[List[str], int]:
    """Parse PDF, DOCX, or plain-text resume bytes purely in-memory and return canonical skills."""
    skills, chars, _ = extract_resume_details_from_bytes(filename, raw_bytes)
    return skills, chars
