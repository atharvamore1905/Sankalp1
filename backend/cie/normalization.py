"""
Data normalization, validation, deduplication, and deterministic skill extraction
for the Career Intelligence Engine (CIE).
Never fabricates missing fields; invalid records are explicitly rejected with reasons.
"""

import hashlib
import html
import re
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List, Optional, Tuple
from urllib.parse import urlparse

from models import utc_now
from cie.geo import classify_location

# Canonical skill ontology:
# slug -> {name, category, aliases, related}
SKILL_ONTOLOGY: Dict[str, Dict[str, Any]] = {
    "python": {
        "name": "Python",
        "category": "Programming & Data",
        "aliases": ["python", "python3", "py", "fastapi", "django", "flask", "pandas", "numpy"],
        "related": ["SQL", "Machine Learning", "FastAPI", "Docker"],
    },
    "sql": {
        "name": "SQL",
        "category": "Data & Databases",
        "aliases": ["sql", "postgresql", "postgres", "mysql", "sqlite", "tsql", "pl/sql", "mssql"],
        "related": ["Python", "Data Engineering", "Power BI", "DBT"],
    },
    "javascript": {
        "name": "JavaScript",
        "category": "Web Development",
        "aliases": ["javascript", "js", "ecmascript", "es6"],
        "related": ["TypeScript", "React", "Node.js", "HTML/CSS"],
    },
    "typescript": {
        "name": "TypeScript",
        "category": "Web Development",
        "aliases": ["typescript", "ts"],
        "related": ["JavaScript", "React", "Node.js", "Next.js"],
    },
    "react": {
        "name": "React",
        "category": "Web Development",
        "aliases": ["react", "reactjs", "react.js", "next.js", "nextjs", "redux"],
        "related": ["JavaScript", "TypeScript", "HTML/CSS", "Node.js"],
    },
    "nodejs": {
        "name": "Node.js",
        "category": "Web Development",
        "aliases": ["node.js", "nodejs", "node", "expressjs", "express.js", "nestjs"],
        "related": ["JavaScript", "TypeScript", "REST APIs", "MongoDB"],
    },
    "html-css": {
        "name": "HTML/CSS",
        "category": "Web Development",
        "aliases": ["html", "css", "html5", "css3", "html/css", "tailwind", "tailwindcss"],
        "related": ["JavaScript", "React", "UI/UX Design", "Accessibility"],
    },
    "java": {
        "name": "Java",
        "category": "Backend & Enterprise",
        "aliases": ["java", "spring boot", "springboot", "spring framework", "jvm"],
        "related": ["SQL", "Microservices", "Docker", "Kubernetes"],
    },
    "csharp-dotnet": {
        "name": "C# / .NET",
        "category": "Backend & Enterprise",
        "aliases": ["c#", "csharp", ".net", "dotnet", "asp.net"],
        "related": ["Azure", "SQL", "REST APIs", "Docker"],
    },
    "go": {
        "name": "Go",
        "category": "Backend & Cloud",
        "aliases": ["golang", "go language"],
        "related": ["Kubernetes", "Docker", "Microservices", "Linux"],
    },
    "rust": {
        "name": "Rust",
        "category": "Systems & Performance",
        "aliases": ["rust", "rustlang"],
        "related": ["C/C++", "Linux", "WebAssembly", "Systems Design"],
    },
    "c-cpp": {
        "name": "C/C++",
        "category": "Embedded & Systems",
        "aliases": ["c/c++", "c++", "cpp", "embedded c"],
        "related": ["Linux", "Rust", "Embedded Systems", "RTOS"],
    },
    "machine-learning": {
        "name": "Machine Learning",
        "category": "AI / ML",
        "aliases": ["machine learning", "ml", "scikit-learn", "sklearn", "ml algorithms", "deep learning", "nlp"],
        "related": ["Python", "PyTorch", "TensorFlow", "Generative AI & LLMs"],
    },
    "generative-ai": {
        "name": "Generative AI & LLMs",
        "category": "AI / ML",
        "aliases": [
            "generative ai", "genai", "gen ai", "llm", "llms", "large language model",
            "large language models", "langchain", "rag", "retrieval augmented generation",
            "prompt engineering", "openai", "gemini", "hugging face", "huggingface", "ai agents"
        ],
        "related": ["Python", "Machine Learning", "PyTorch", "Vector Databases"],
    },
    "pytorch": {
        "name": "PyTorch",
        "category": "AI / ML",
        "aliases": ["pytorch", "torch"],
        "related": ["Python", "Machine Learning", "TensorFlow", "Generative AI & LLMs"],
    },
    "tensorflow": {
        "name": "TensorFlow",
        "category": "AI / ML",
        "aliases": ["tensorflow", "keras"],
        "related": ["Python", "Machine Learning", "PyTorch"],
    },
    "data-engineering": {
        "name": "Data Engineering & ETL",
        "category": "Data & Analytics",
        "aliases": [
            "data engineering", "etl", "elt", "apache spark", "spark", "pyspark",
            "hadoop", "kafka", "airflow", "dbt", "snowflake", "bigquery", "data warehousing",
            "data pipelines", "data modelling", "data modeling"
        ],
        "related": ["SQL", "Python", "AWS", "Docker"],
    },
    "data-visualization": {
        "name": "Data Visualization & BI",
        "category": "Data & Analytics",
        "aliases": ["data visualization", "tableau", "power bi", "powerbi", "looker", "excel", "business intelligence"],
        "related": ["SQL", "Python", "Data Engineering & ETL"],
    },
    "aws": {
        "name": "AWS",
        "category": "Cloud & Infrastructure",
        "aliases": ["aws", "amazon web services", "ec2", "s3", "aws lambda"],
        "related": ["Docker", "Kubernetes", "Terraform", "Linux"],
    },
    "azure": {
        "name": "Microsoft Azure",
        "category": "Cloud & Infrastructure",
        "aliases": ["azure", "microsoft azure", "azure devops", "azure ai"],
        "related": ["C# / .NET", "Kubernetes", "Terraform", "Cloud Security"],
    },
    "gcp": {
        "name": "Google Cloud",
        "category": "Cloud & Infrastructure",
        "aliases": ["gcp", "google cloud", "google cloud platform"],
        "related": ["Kubernetes", "Docker", "Terraform", "BigQuery"],
    },
    "docker": {
        "name": "Docker",
        "category": "DevOps & Cloud",
        "aliases": ["docker", "containerization", "containers"],
        "related": ["Kubernetes", "Linux", "CI/CD", "AWS"],
    },
    "kubernetes": {
        "name": "Kubernetes",
        "category": "DevOps & Cloud",
        "aliases": ["kubernetes", "k8s", "helm", "kubectl"],
        "related": ["Docker", "Terraform", "AWS", "Linux"],
    },
    "ci-cd": {
        "name": "CI/CD",
        "category": "DevOps & Cloud",
        "aliases": ["ci/cd", "cicd", "github actions", "gitlab ci", "jenkins", "devops"],
        "related": ["Docker", "Kubernetes", "Linux", "Git"],
    },
    "terraform": {
        "name": "Terraform",
        "category": "DevOps & Cloud",
        "aliases": ["terraform", "infrastructure as code", "iac", "ansible"],
        "related": ["AWS", "Kubernetes", "Microsoft Azure", "Google Cloud"],
    },
    "linux": {
        "name": "Linux",
        "category": "Systems & Infrastructure",
        "aliases": ["linux", "ubuntu", "bash", "shell scripting"],
        "related": ["Docker", "Kubernetes", "CI/CD", "Cybersecurity"],
    },
    "cybersecurity": {
        "name": "Cybersecurity",
        "category": "Security",
        "aliases": [
            "cybersecurity", "cyber security", "infosec", "information security",
            "ethical hacking", "network security", "devsecops", "siem", "appsec", "iam",
            "zero trust", "penetration testing"
        ],
        "related": ["Linux", "AWS", "Microsoft Azure", "Networking"],
    },
    "mongodb-nosql": {
        "name": "MongoDB & NoSQL",
        "category": "Data & Databases",
        "aliases": ["mongodb", "nosql", "redis", "dynamodb", "elasticsearch"],
        "related": ["Node.js", "Python", "SQL", "REST APIs"],
    },
    "rest-apis": {
        "name": "REST APIs & GraphQL",
        "category": "Web & Backend",
        "aliases": ["rest api", "rest apis", "restful", "graphql", "microservices", "api design"],
        "related": ["Python", "Node.js", "Java", "System Design"],
    },
    "system-design": {
        "name": "System Design",
        "category": "Architecture",
        "aliases": ["system design", "distributed systems", "software architecture", "scalability"],
        "related": ["REST APIs & GraphQL", "Kubernetes", "AWS", "SQL"],
    },
    "flutter": {
        "name": "Flutter",
        "category": "Mobile Development",
        "aliases": ["flutter", "dart"],
        "related": ["React Native", "REST APIs & GraphQL"],
    },
    "react-native": {
        "name": "React Native",
        "category": "Mobile Development",
        "aliases": ["react native", "react-native", "ios swift", "kotlin"],
        "related": ["React", "JavaScript", "TypeScript", "Flutter"],
    },
    "ui-ux": {
        "name": "UI/UX & Figma",
        "category": "Design",
        "aliases": ["figma", "ui/ux", "ux design", "ui design", "wireframing", "prototyping", "user research"],
        "related": ["HTML/CSS", "React", "Accessibility"],
    },
    "qa-testing": {
        "name": "Test Automation & QA",
        "category": "Quality Assurance",
        "aliases": ["selenium", "cypress", "playwright", "test automation", "qa automation", "pytest"],
        "related": ["Python", "JavaScript", "CI/CD"],
    },
    "git": {
        "name": "Git & Version Control",
        "category": "Engineering Foundations",
        "aliases": ["git", "github", "gitlab", "version control"],
        "related": ["CI/CD", "Linux"],
    },
    "statistics": {
        "name": "Statistics & Mathematics",
        "category": "Data & Analytics",
        "aliases": ["statistics", "probability", "linear algebra", "a/b testing", "statistical modeling"],
        "related": ["Python", "Machine Learning", "SQL"],
    },
    "product-management": {
        "name": "Product Management",
        "category": "Product & Management",
        "aliases": ["product management", "product manager", "agile", "scrum", "stakeholder management", "roadmaps"],
        "related": ["Data Visualization & BI", "SQL", "UI/UX & Figma"],
    },
    "networking": {
        "name": "Networking & Protocols",
        "category": "Systems & Infrastructure",
        "aliases": ["networking", "tcp/ip", "dns", "http", "load balancing", "vpn"],
        "related": ["Linux", "Cybersecurity", "AWS"],
    },
    "embedded-systems": {
        "name": "Embedded Systems & IoT",
        "category": "Embedded & Systems",
        "aliases": ["embedded systems", "rtos", "microcontrollers", "iot", "mqtt", "firmware"],
        "related": ["C/C++", "Linux", "Networking & Protocols"],
    },
    "kotlin-swift": {
        "name": "Kotlin & Swift (Native Mobile)",
        "category": "Mobile Development",
        "aliases": ["kotlin", "swift", "android", "ios"],
        "related": ["Flutter", "React Native", "REST APIs & GraphQL"],
    },
    "php": {
        "name": "PHP",
        "category": "Web Development",
        "aliases": ["php", "laravel", "symfony"],
        "related": ["SQL", "JavaScript", "Docker"],
    },
    "ruby": {
        "name": "Ruby",
        "category": "Web Development",
        "aliases": ["ruby", "ruby on rails", "rails"],
        "related": ["SQL", "JavaScript", "Docker"],
    },
    "vector-databases": {
        "name": "Vector Databases",
        "category": "AI / ML",
        "aliases": ["vector database", "vector databases", "pinecone", "weaviate", "pgvector", "milvus", "qdrant", "chromadb"],
        "related": ["Generative AI & LLMs", "Python", "MongoDB & NoSQL"],
    },
}

# Precompile regex patterns for boundary-safe skill matching
_ALIAS_PATTERNS: List[Tuple[re.Pattern, str, str]] = []
for _slug, _meta in SKILL_ONTOLOGY.items():
    for _alias in _meta["aliases"]:
        escaped = re.escape(_alias)
        # Word/non-alphanumeric boundaries so 'java' doesn't match 'javascript'
        pat = re.compile(rf"(?<![A-Za-z0-9]){escaped}(?![A-Za-z0-9])", re.IGNORECASE)
        _ALIAS_PATTERNS.append((pat, _slug, _meta["name"]))

# Build direct lowercase lookup for exact tags
_EXACT_ALIAS_TO_SLUG: Dict[str, str] = {}
for _slug, _meta in SKILL_ONTOLOGY.items():
    _EXACT_ALIAS_TO_SLUG[_meta["name"].lower()] = _slug
    for _alias in _meta["aliases"]:
        _EXACT_ALIAS_TO_SLUG[_alias.lower()] = _slug


def strip_html(raw: Optional[str], max_len: int = 2000) -> str:
    if not raw:
        return ""
    text = html.unescape(str(raw))
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text[:max_len]


def is_valid_http_url(url: Optional[str]) -> bool:
    if not url or not isinstance(url, str):
        return False
    u = url.strip()
    if len(u) > 1000:
        return False
    try:
        parsed = urlparse(u)
        return parsed.scheme in ("http", "https") and bool(parsed.netloc) and "." in parsed.netloc
    except Exception:
        return False


def slugify(value: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")
    return s or "unknown"


def normalize_skill_name(raw_skill: str) -> Tuple[str, str, str]:
    """
    Map a raw skill/tag string to (skill_id_slug, canonical_name, category).
    """
    clean = strip_html(raw_skill, max_len=80)
    if not clean:
        return "", "", "General Technology"
    lowered = clean.lower()
    if lowered in _EXACT_ALIAS_TO_SLUG:
        slug = _EXACT_ALIAS_TO_SLUG[lowered]
        meta = SKILL_ONTOLOGY[slug]
        return slug, meta["name"], meta["category"]
    for pat, slug, name in _ALIAS_PATTERNS:
        if pat.search(clean):
            return slug, name, SKILL_ONTOLOGY[slug]["category"]
    # Unknown/emerging skill preserved cleanly without inventing ontology
    return slugify(clean), clean[:60], "Emerging / Specialized"


_GENERIC_NON_SKILL_TAGS = {
    "remote", "full-time", "part-time", "contract", "anywhere", "worldwide", "english",
    "other", "career", "beginners", "discuss", "news", "tutorial", "awesome",
    "open-source", "opensource", "sales", "marketing", "customer support", "support",
    "management", "human resources", "hr", "writing", "legal", "finance", "all",
    "software development", "software engineering", "programming", "productivity",
    "tech", "technology", "learning", "webdev", "coding", "developers", "interview",
    "job", "jobs", "hiring", "freelance", "startup", "business", "operations",
}


def extract_skills_from_text(text: Optional[str], explicit_tags: Optional[List[str]] = None) -> List[str]:
    """
    Deterministically extract canonical skill names from explicit tags and job/article text.
    """
    found: List[str] = []
    seen = set()

    if explicit_tags:
        for tag in explicit_tags:
            if not isinstance(tag, str) or not tag.strip():
                continue
            raw_low = tag.strip().lower()
            if raw_low in _GENERIC_NON_SKILL_TAGS:
                continue
            slug, name, _ = normalize_skill_name(tag)
            if name and name.lower() not in seen and len(name) >= 2:
                # Prefer canonical ontology skills; allow non-ontology only if concise & not generic noise
                if slug in SKILL_ONTOLOGY or (len(name) <= 24 and name.lower() not in _GENERIC_NON_SKILL_TAGS and " " not in name):
                    seen.add(name.lower())
                    found.append(name)

    clean_text = strip_html(text, max_len=6000)
    if clean_text:
        for pat, _slug, name in _ALIAS_PATTERNS:
            if name.lower() not in seen and pat.search(clean_text):
                seen.add(name.lower())
                found.append(name)

    return found[:20]


def normalize_job_title(title: str) -> str:
    clean = strip_html(title, max_len=160)
    # Remove bracketed noise like [Remote], (m/f/d), (f/m/x), salary tags
    clean = re.sub(r"\[[^\]]*\]", "", clean)
    clean = re.sub(r"\((?:m/f/d|f/m/d|f/m/x|m/w/d|all genders|remote)[^)]*\)", "", clean, flags=re.IGNORECASE)
    clean = re.sub(r"\s+", " ", clean).strip(" -–—|,")
    return clean or strip_html(title, max_len=160)


def categorize_role(title: str, raw_category: Optional[str] = None, skills: Optional[List[str]] = None) -> str:
    blob = f"{title} {raw_category or ''} {' '.join(skills or [])}".lower()
    if any(k in blob for k in ("ai product", "ai operations", "ai ops", "aiops", "prompt engineer")):
        return "AI Product & Operations"
    if any(k in blob for k in ("ai ", "artificial intelligence", "machine learning", "ml ", "llm", "genai", "deep learning", "nlp", "computer vision")):
        return "Artificial Intelligence"
    if any(k in blob for k in ("product analyst", "business analyst", "business analysis", "product analysis", "product manager", "associate product", "product operations")):
        return "Product & Business Analysis"
    if any(k in blob for k in ("data scientist", "data analyst", "data engineer", "analytics", "business intelligence", "bi ", "etl")):
        return "Data Science / Analytics"
    if any(k in blob for k in ("security", "cyber", "devsecops", "soc ", "penetration", "infosec")):
        return "Security"
    if any(k in blob for k in ("devops", "sre", "site reliability", "cloud", "kubernetes", "infrastructure", "platform engineer")):
        return "Cloud / Infrastructure"
    if any(k in blob for k in ("frontend", "front-end", "backend", "back-end", "full-stack", "fullstack", "web ", "react", "node.js")):
        return "Web Development"
    if any(k in blob for k in ("mobile", "flutter", "react native", "ios", "android")):
        return "Mobile Development"
    if any(k in blob for k in ("ui/ux", "ux ", "ui ", "product designer", "figma")):
        return "Design / Web Dev"
    if any(k in blob for k in ("qa ", "quality assurance", "test automation", "sdet")):
        return "Quality Assurance"
    if any(k in blob for k in ("project manager", "scrum", "architect", "consultant")):
        return "Management / IT"
    return "Software Engineering"


def infer_experience_level(title: str, raw_level: Optional[str] = None) -> str:
    blob = f"{title} {raw_level or ''}".lower()
    if any(k in blob for k in ("intern", "junior", "entry", "graduate", "new grad", "fresher", "trainee", "associate", "campus", "early career", "jr.")):
        return "Entry"
    if any(k in blob for k in ("principal", "staff", "lead", "head ", "director", "vp ", "architect")):
        return "Lead"
    if any(k in blob for k in ("senior", "sr.", "sr ", "iii", "iv")):
        return "Senior"
    if any(k in blob for k in ("mid", "intermediate", "ii")):
        return "Mid"
    return "Unspecified"


def parse_verified_date(raw_value: Any) -> Optional[datetime]:
    """
    Parse ISO string, RFC date, or Unix epoch timestamp into UTC datetime.
    Returns None if unparseable or unreasonably far in the future (>7 days).
    """
    if raw_value is None or raw_value == "":
        return None
    dt: Optional[datetime] = None
    if isinstance(raw_value, (int, float)):
        # Handle seconds vs milliseconds
        ts = float(raw_value)
        if ts > 1e12:
            ts /= 1000.0
        if 946684800 <= ts <= (utc_now().timestamp() + 7 * 86400):
            dt = datetime.fromtimestamp(ts, tz=timezone.utc)
    elif isinstance(raw_value, datetime):
        dt = raw_value if raw_value.tzinfo else raw_value.replace(tzinfo=timezone.utc)
    elif isinstance(raw_value, str):
        s = raw_value.strip()
        try:
            # Handle trailing Z
            dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
        except ValueError:
            # Try common date-only or RFC formats
            for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d", "%a, %d %b %Y %H:%M:%S %z", "%a, %d %b %Y %H:%M:%S GMT"):
                try:
                    parsed = datetime.strptime(s, fmt)
                    dt = parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
                    break
                except ValueError:
                    continue
    if dt is None:
        return None
    if dt > utc_now() + timedelta(days=7):
        return None
    if dt.year < 2015:
        return None
    return dt


def compute_expiration_status(published_at: datetime, expires_at: Optional[datetime] = None) -> str:
    now = utc_now()
    if expires_at is not None and expires_at < now:
        return "expired"
    age_days = (now - published_at).total_seconds() / 86400.0
    if age_days > 45:
        return "expired"
    if age_days > 30:
        return "expiring_soon"
    return "active"


def _normalize_org_for_dedupe(organization: str) -> str:
    s = organization.lower().strip()
    s = re.sub(r"\b(inc|llc|ltd|pvt|private|limited|corp|corporation|technologies|labs)\b\.?", "", s)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def make_dedupe_key(normalized_title: str, organization: str, city: Optional[str] = None) -> str:
    org_norm = _normalize_org_for_dedupe(organization)
    city_norm = (city or "").lower().strip()
    raw = f"{normalized_title.lower().strip()}::{org_norm}::{city_norm}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


def make_deterministic_id(source_id: str, external_ref: str) -> str:
    raw = f"{source_id}::{external_ref}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:20]


def validate_and_normalize_opportunity(raw: Dict[str, Any], source_id: str, source_name: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    """
    Validate and normalize a raw external job listing.
    Returns (normalized_dict, None) if valid, or (None, rejection_reason) if invalid.
    """
    title_raw = raw.get("title")
    org_raw = raw.get("organization")
    url_raw = raw.get("original_url")

    if not isinstance(title_raw, str) or len(strip_html(title_raw)) < 2:
        return None, "missing_or_invalid_title"
    if not isinstance(org_raw, str) or len(strip_html(org_raw)) < 2:
        return None, "missing_or_invalid_organization"
    if not is_valid_http_url(url_raw):
        return None, "missing_or_invalid_url"

    pub_dt = parse_verified_date(raw.get("published_at"))
    if pub_dt is None:
        return None, "missing_or_invalid_published_date"

    exp_dt = parse_verified_date(raw.get("expires_at"))
    exp_status = compute_expiration_status(pub_dt, exp_dt)

    norm_title = normalize_job_title(title_raw)
    org_clean = strip_html(org_raw, max_len=120)
    raw_loc_str = strip_html(raw.get("location") or "", max_len=160)
    job_type_clean = strip_html(raw.get("job_type") or "Full-time", max_len=50) or "Full-time"
    desc_clean = strip_html(raw.get("description") or "", max_len=600)

    geo = classify_location(
        raw_location=raw_loc_str or None,
        raw_country=raw.get("country"),
        workplace_type=raw.get("workplace_type"),
        remote_flag=raw.get("remote_flag") if isinstance(raw.get("remote_flag"), bool) else None,
        title=norm_title,
        description=desc_clean,
    )
    location_clean = geo["location"]

    explicit_tags = raw.get("tags") if isinstance(raw.get("tags"), list) else []
    skills = extract_skills_from_text(f"{norm_title} {desc_clean}", explicit_tags=explicit_tags)
    industry = categorize_role(norm_title, raw.get("category"), skills)
    exp_level = infer_experience_level(norm_title, raw.get("experience_level"))
    salary_info = strip_html(raw.get("salary_info"), max_len=80) if raw.get("salary_info") else None

    # Quality score based on field completeness (0.0 - 1.0)
    quality = 0.4  # base for valid title, org, url, pub_dt
    if desc_clean and len(desc_clean) >= 40:
        quality += 0.2
    if skills:
        quality += 0.2
    if geo["location_verified"]:
        quality += 0.1
    if exp_level != "Unspecified" or salary_info:
        quality += 0.1
    quality = round(min(1.0, quality), 2)

    external_ref = str(raw.get("external_id") or url_raw).strip()
    opp_id = make_deterministic_id(source_id, external_ref)
    dedupe_key = make_dedupe_key(norm_title, org_clean, geo.get("city"))

    return {
        "opportunity_id": opp_id,
        "title": strip_html(title_raw, max_len=160),
        "normalized_title": norm_title,
        "organization": org_clean,
        "location": location_clean,
        "raw_location": geo["raw_location"],
        "city": geo["city"],
        "primary_cities": geo["primary_cities"],
        "state": geo["state"],
        "country": geo["country"],
        "country_code": geo["country_code"],
        "work_mode": geo["work_mode"],
        "india_eligible": geo["india_eligible"],
        "geo_tier": geo["geo_tier"],
        "geo_score": geo["geo_score"],
        "location_verified": geo["location_verified"],
        "job_type": job_type_clean,
        "required_skills": skills,
        "experience_level": exp_level,
        "industry": industry,
        "salary_info": salary_info,
        "description_excerpt": desc_clean[:320] if desc_clean else None,
        "source_id": source_id,
        "source_name": source_name,
        "original_url": str(url_raw).strip()[:1000],
        "published_at": pub_dt.isoformat(),
        "collected_at": utc_now().isoformat(),
        "expires_at": exp_dt.isoformat() if exp_dt else None,
        "expiration_status": exp_status,
        "data_quality_score": quality,
        "dedupe_key": dedupe_key,
    }, None


def validate_and_normalize_learning_resource(raw: Dict[str, Any], source_id: str, source_name: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    title_raw = raw.get("title")
    provider_raw = raw.get("provider")
    url_raw = raw.get("original_url")

    if not isinstance(title_raw, str) or len(strip_html(title_raw)) < 3:
        return None, "missing_or_invalid_title"
    if not isinstance(provider_raw, str) or len(strip_html(provider_raw)) < 2:
        return None, "missing_or_invalid_provider"
    if not is_valid_http_url(url_raw):
        return None, "missing_or_invalid_url"

    title_clean = strip_html(title_raw, max_len=200)
    provider_clean = strip_html(provider_raw, max_len=120)
    desc_clean = strip_html(raw.get("summary") or raw.get("description") or "", max_len=400)
    explicit_tags = raw.get("tags") if isinstance(raw.get("tags"), list) else []
    skills = extract_skills_from_text(f"{title_clean} {desc_clean}", explicit_tags=explicit_tags)

    # Cost information ONLY when verified
    cost_info = raw.get("cost_information")
    is_free = raw.get("is_free")
    if not isinstance(cost_info, str) or not cost_info.strip():
        cost_info = None
    if not isinstance(is_free, bool):
        is_free = None

    external_ref = str(raw.get("external_id") or url_raw).strip()
    resource_id = make_deterministic_id(source_id, external_ref)

    return {
        "resource_id": resource_id,
        "title": title_clean,
        "provider": provider_clean,
        "skills_covered": skills,
        "resource_type": strip_html(raw.get("resource_type") or "Course", max_len=50) or "Course",
        "experience_level": strip_html(raw.get("experience_level"), max_len=40) if raw.get("experience_level") else None,
        "duration": strip_html(raw.get("duration"), max_len=60) if raw.get("duration") else None,
        "original_url": str(url_raw).strip()[:1000],
        "cost_information": cost_info,
        "is_free": is_free,
        "source_id": source_id,
        "source_name": source_name,
        "last_verified": utc_now().isoformat(),
    }, None
