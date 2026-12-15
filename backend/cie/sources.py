"""
Legitimate, verified external data source adapters for the Career Intelligence Engine (CIE).

Each source documents:
- source_id, source_name, source_type
- collection_method, source_url
- auth_required, env_var_names
- rate_limit_info, license_notes
- refresh_frequency, fields_available

Features:
- Per-source minimum-interval rate limiting
- Retry with exponential backoff on transient failures (5xx, 429, network timeouts)
- Strict request timeouts
- Partial source failure isolation (one failing source never aborts others)
- Optional API keys handled via environment variables (no hardcoded credentials)
"""

import asyncio
import logging
import os
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List, Optional

import httpx

from cie.normalization import strip_html, is_valid_http_url, extract_skills_from_text, parse_verified_date
from cie.geo import classify_location

logger = logging.getLogger("sankalp.cie.sources")

DEFAULT_USER_AGENT = "SankalpCareerIntelligence/2.2 (+https://sankalp1-kappa.vercel.app)"


@dataclass
class SourceMetadata:
    source_id: str
    source_name: str
    source_type: str  # job_market, skill_intelligence, learning_resource, emerging_tech
    source_url: str
    collection_method: str
    auth_required: bool
    env_var_names: List[str]
    rate_limit_info: str
    license_notes: str
    refresh_frequency: str  # 6h, 12h, daily, weekly
    fields_available: List[str]
    baseline_reliability: float = 0.9


@dataclass
class SourceFetchResult:
    source_id: str
    source_name: str
    source_type: str
    status: str  # success, partial, failed, unconfigured, rate_limited
    opportunities: List[Dict[str, Any]] = field(default_factory=list)
    skill_signals: List[Dict[str, Any]] = field(default_factory=list)
    learning_resources: List[Dict[str, Any]] = field(default_factory=list)
    emerging_signals: List[Dict[str, Any]] = field(default_factory=list)
    error_message: Optional[str] = None
    http_status: Optional[int] = None
    latency_ms: int = 0
    fetch_started_at: Optional[str] = None
    fetch_ended_at: Optional[str] = None


# Per-source last-call timestamps for polite rate limiting
_last_fetch_ts: Dict[str, float] = {}


async def fetch_json_with_retry(
    client: httpx.AsyncClient,
    url: str,
    source_id: str,
    headers: Optional[Dict[str, str]] = None,
    params: Optional[Dict[str, Any]] = None,
    timeout_seconds: float = 12.0,
    max_retries: int = 2,
    min_interval_seconds: float = 1.0,
) -> Dict[str, Any]:
    """
    Execute an HTTP GET returning JSON with polite per-source rate limiting
    and exponential backoff on transient errors.
    """
    now = time.monotonic()
    last = _last_fetch_ts.get(source_id, 0.0)
    wait_needed = min_interval_seconds - (now - last)
    if wait_needed > 0:
        await asyncio.sleep(min(wait_needed, 3.0))

    req_headers = {"User-Agent": DEFAULT_USER_AGENT, "Accept": "application/json"}
    if headers:
        req_headers.update(headers)

    last_exc: Optional[Exception] = None
    last_status: Optional[int] = None

    for attempt in range(max_retries + 1):
        _last_fetch_ts[source_id] = time.monotonic()
        try:
            resp = await client.get(
                url,
                headers=req_headers,
                params=params,
                timeout=timeout_seconds,
                follow_redirects=True,
            )
            last_status = resp.status_code
            if resp.status_code == 200:
                return {"ok": True, "status": 200, "data": resp.json()}
            if resp.status_code in (429, 500, 502, 503, 504) and attempt < max_retries:
                backoff = min(4.0, 0.8 * (2 ** attempt))
                retry_after = resp.headers.get("Retry-After")
                if retry_after and retry_after.isdigit():
                    backoff = min(5.0, float(retry_after))
                await asyncio.sleep(backoff)
                continue
            return {
                "ok": False,
                "status": resp.status_code,
                "error": f"HTTP {resp.status_code}",
            }
        except (httpx.TimeoutException, httpx.TransportError, ValueError) as exc:
            last_exc = exc
            if attempt < max_retries:
                await asyncio.sleep(min(3.0, 0.8 * (2 ** attempt)))
                continue
            break

    err_msg = f"{type(last_exc).__name__}" if last_exc else f"HTTP {last_status}"
    return {"ok": False, "status": last_status, "error": err_msg}


class BaseIntelligenceSource(ABC):
    metadata: SourceMetadata

    def is_configured(self) -> bool:
        if not self.metadata.auth_required:
            return True
        return all(bool(os.environ.get(var, "").strip()) for var in self.metadata.env_var_names)

    @abstractmethod
    async def collect(self, client: httpx.AsyncClient) -> SourceFetchResult:
        pass


# ----------------- 1. JOB MARKET SOURCES -----------------

class RemotiveSource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="remotive_jobs",
        source_name="Remotive Public Jobs API",
        source_type="job_market",
        source_url="https://remotive.com/api/remote-jobs",
        collection_method="REST JSON API (GET)",
        auth_required=False,
        env_var_names=[],
        rate_limit_info="Max 4 requests/day recommended by provider; 24h delayed public feed",
        license_notes="Public API; requires attributing Remotive and linking directly to Remotive job URLs",
        refresh_frequency="12h",
        fields_available=["title", "company_name", "category", "tags", "job_type", "publication_date", "candidate_required_location", "salary", "url", "description"],
        baseline_reliability=0.92,
    )

    async def collect(self, client: httpx.AsyncClient) -> SourceFetchResult:
        t0 = time.monotonic()
        res = await fetch_json_with_retry(
            client,
            "https://remotive.com/api/remote-jobs",
            self.metadata.source_id,
            params={"limit": 60},
            min_interval_seconds=2.0,
        )
        latency = int((time.monotonic() - t0) * 1000)
        if not res["ok"]:
            return SourceFetchResult(
                source_id=self.metadata.source_id,
                source_name=self.metadata.source_name,
                source_type=self.metadata.source_type,
                status="failed",
                error_message=res.get("error"),
                http_status=res.get("status"),
                latency_ms=latency,
            )

        payload = res["data"]
        jobs = payload.get("jobs", []) if isinstance(payload, dict) else []
        opportunities = []
        for item in jobs[:60]:
            if not isinstance(item, dict):
                continue
            opportunities.append({
                "external_id": item.get("id") or item.get("url"),
                "title": item.get("title"),
                "organization": item.get("company_name"),
                "location": item.get("candidate_required_location") or "",
                "remote_flag": True,
                "job_type": (item.get("job_type") or "full_time").replace("_", "-").title(),
                "category": item.get("category"),
                "tags": item.get("tags") or [],
                "salary_info": item.get("salary") or None,
                "description": item.get("description"),
                "original_url": item.get("url"),
                "published_at": item.get("publication_date"),
            })

        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="success",
            opportunities=opportunities,
            http_status=200,
            latency_ms=latency,
        )


class ArbeitnowSource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="arbeitnow_jobs",
        source_name="Arbeitnow Public Job Board API",
        source_type="job_market",
        source_url="https://www.arbeitnow.com/api/job-board-api",
        collection_method="REST JSON API (GET)",
        auth_required=False,
        env_var_names=[],
        rate_limit_info="Free public API updated hourly; polite single-page fetch per run",
        license_notes="Public API; link back to original Arbeitnow job URL",
        refresh_frequency="6h",
        fields_available=["slug", "title", "company_name", "location", "remote", "tags", "job_types", "url", "created_at", "description"],
        baseline_reliability=0.90,
    )

    async def collect(self, client: httpx.AsyncClient) -> SourceFetchResult:
        t0 = time.monotonic()
        res = await fetch_json_with_retry(
            client,
            "https://www.arbeitnow.com/api/job-board-api",
            self.metadata.source_id,
            timeout_seconds=15.0,
            min_interval_seconds=2.0,
        )
        latency = int((time.monotonic() - t0) * 1000)
        if not res["ok"]:
            return SourceFetchResult(
                source_id=self.metadata.source_id,
                source_name=self.metadata.source_name,
                source_type=self.metadata.source_type,
                status="failed",
                error_message=res.get("error"),
                http_status=res.get("status"),
                latency_ms=latency,
            )

        payload = res["data"]
        jobs = payload.get("data", []) if isinstance(payload, dict) else []
        opportunities = []
        for item in jobs[:70]:
            if not isinstance(item, dict):
                continue
            job_types = item.get("job_types") or []
            jtype = job_types[0] if isinstance(job_types, list) and job_types else ("Remote" if item.get("remote") else "Full-time")
            loc = item.get("location") or ""
            opportunities.append({
                "external_id": item.get("slug") or item.get("url"),
                "title": item.get("title"),
                "organization": item.get("company_name"),
                "location": loc,
                "remote_flag": bool(item.get("remote")),
                "job_type": str(jtype),
                "category": None,
                "tags": item.get("tags") or [],
                "description": item.get("description"),
                "original_url": item.get("url"),
                "published_at": item.get("created_at"),
            })

        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="success",
            opportunities=opportunities,
            http_status=200,
            latency_ms=latency,
        )


class JobicySource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="jobicy_jobs",
        source_name="Jobicy Remote Jobs API v2",
        source_type="job_market",
        source_url="https://jobicy.com/api/v2/remote-jobs",
        collection_method="REST JSON API (GET)",
        auth_required=False,
        env_var_names=[],
        rate_limit_info="Public v2 endpoint; max 50 items per call",
        license_notes="Requires crediting Jobicy and linking directly to provided original job URLs",
        refresh_frequency="12h",
        fields_available=["id", "jobTitle", "companyName", "jobIndustry", "jobType", "jobGeo", "jobLevel", "pubDate", "expiryDate", "url", "jobExcerpt"],
        baseline_reliability=0.90,
    )

    async def collect(self, client: httpx.AsyncClient) -> SourceFetchResult:
        t0 = time.monotonic()
        res = await fetch_json_with_retry(
            client,
            "https://jobicy.com/api/v2/remote-jobs",
            self.metadata.source_id,
            params={"count": 50, "geo": "india"},
            min_interval_seconds=2.0,
        )
        latency = int((time.monotonic() - t0) * 1000)
        if not res["ok"]:
            return SourceFetchResult(
                source_id=self.metadata.source_id,
                source_name=self.metadata.source_name,
                source_type=self.metadata.source_type,
                status="failed",
                error_message=res.get("error"),
                http_status=res.get("status"),
                latency_ms=latency,
            )

        payload = res["data"]
        jobs = payload.get("jobs", []) if isinstance(payload, dict) else []
        opportunities = []
        for item in jobs[:50]:
            if not isinstance(item, dict):
                continue
            industries = item.get("jobIndustry") or []
            cat = industries[0] if isinstance(industries, list) and industries else None
            jtypes = item.get("jobType") or []
            jtype = jtypes[0] if isinstance(jtypes, list) and jtypes else "Full-time"
            opportunities.append({
                "external_id": item.get("id") or item.get("url"),
                "title": item.get("jobTitle"),
                "organization": item.get("companyName"),
                "location": item.get("jobGeo") or "",
                "remote_flag": True,
                "job_type": str(jtype),
                "experience_level": item.get("jobLevel"),
                "category": cat,
                "tags": industries if isinstance(industries, list) else [],
                "description": item.get("jobDescription") or item.get("jobExcerpt"),
                "original_url": item.get("url"),
                "published_at": item.get("pubDate"),
                "expires_at": item.get("expiryDate"),
            })

        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="success",
            opportunities=opportunities,
            http_status=200,
            latency_ms=latency,
        )


class AdzunaSource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="adzuna_jobs",
        source_name="Adzuna Jobs Search API",
        source_type="job_market",
        source_url="https://api.adzuna.com/v1/api/jobs",
        collection_method="REST JSON API (GET)",
        auth_required=True,
        env_var_names=["ADZUNA_APP_ID", "ADZUNA_APP_KEY"],
        rate_limit_info="250 calls/day on free developer tier",
        license_notes="Adzuna API terms; requires attribution and linking to redirect_url",
        refresh_frequency="12h",
        fields_available=["id", "title", "company", "location", "category", "salary_min", "salary_max", "created", "redirect_url", "description"],
        baseline_reliability=0.95,
    )

    async def collect(self, client: httpx.AsyncClient) -> SourceFetchResult:
        if not self.is_configured():
            return SourceFetchResult(
                source_id=self.metadata.source_id,
                source_name=self.metadata.source_name,
                source_type=self.metadata.source_type,
                status="unconfigured",
                error_message="Optional ADZUNA_APP_ID / ADZUNA_APP_KEY not set",
            )

        app_id = os.environ["ADZUNA_APP_ID"].strip()
        app_key = os.environ["ADZUNA_APP_KEY"].strip()
        country = os.environ.get("ADZUNA_COUNTRY", "in").strip().lower() or "in"

        t0 = time.monotonic()
        res = await fetch_json_with_retry(
            client,
            f"https://api.adzuna.com/v1/api/jobs/{country}/search/1",
            self.metadata.source_id,
            params={
                "app_id": app_id,
                "app_key": app_key,
                "results_per_page": 30,
                "what": "software data cloud ai",
            },
            min_interval_seconds=2.0,
        )
        latency = int((time.monotonic() - t0) * 1000)
        if not res["ok"]:
            return SourceFetchResult(
                source_id=self.metadata.source_id,
                source_name=self.metadata.source_name,
                source_type=self.metadata.source_type,
                status="failed",
                error_message=res.get("error"),
                http_status=res.get("status"),
                latency_ms=latency,
            )

        results = res["data"].get("results", []) if isinstance(res["data"], dict) else []
        opportunities = []
        for item in results:
            if not isinstance(item, dict):
                continue
            comp = (item.get("company") or {}).get("display_name")
            loc = (item.get("location") or {}).get("display_name") or country.upper()
            cat = (item.get("category") or {}).get("label")
            sal_min = item.get("salary_min")
            sal_max = item.get("salary_max")
            salary_str = None
            if sal_min and sal_max:
                salary_str = f"{int(sal_min):,} - {int(sal_max):,}"
            opportunities.append({
                "external_id": item.get("id") or item.get("redirect_url"),
                "title": item.get("title"),
                "organization": comp,
                "location": loc,
                "country": country.upper(),
                "job_type": item.get("contract_time") or "Full-time",
                "category": cat,
                "salary_info": salary_str,
                "description": item.get("description"),
                "original_url": item.get("redirect_url"),
                "published_at": item.get("created"),
            })

        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="success",
            opportunities=opportunities,
            http_status=200,
            latency_ms=latency,
        )


class USAJobsSource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="usajobs_gov",
        source_name="USAJOBS Federal Employment API",
        source_type="job_market",
        source_url="https://data.usajobs.gov/api/search",
        collection_method="REST JSON API (GET)",
        auth_required=True,
        env_var_names=["USAJOBS_API_KEY", "USAJOBS_USER_AGENT"],
        rate_limit_info="Official US Government public employment API; requires registered User-Agent email & key",
        license_notes="US Government public domain job postings",
        refresh_frequency="12h",
        fields_available=["PositionTitle", "OrganizationName", "PositionLocationDisplay", "PositionURI", "PublicationStartDate", "ApplicationCloseDate"],
        baseline_reliability=0.95,
    )

    async def collect(self, client: httpx.AsyncClient) -> SourceFetchResult:
        if not self.is_configured():
            return SourceFetchResult(
                source_id=self.metadata.source_id,
                source_name=self.metadata.source_name,
                source_type=self.metadata.source_type,
                status="unconfigured",
                error_message="Optional USAJOBS_API_KEY / USAJOBS_USER_AGENT not set",
            )

        t0 = time.monotonic()
        res = await fetch_json_with_retry(
            client,
            "https://data.usajobs.gov/api/search",
            self.metadata.source_id,
            headers={
                "Authorization-Key": os.environ["USAJOBS_API_KEY"].strip(),
                "User-Agent": os.environ["USAJOBS_USER_AGENT"].strip(),
                "Host": "data.usajobs.gov",
            },
            params={"Keyword": "Data OR Software OR Cybersecurity", "ResultsPerPage": 25},
            min_interval_seconds=2.0,
        )
        latency = int((time.monotonic() - t0) * 1000)
        if not res["ok"]:
            return SourceFetchResult(
                source_id=self.metadata.source_id,
                source_name=self.metadata.source_name,
                source_type=self.metadata.source_type,
                status="failed",
                error_message=res.get("error"),
                http_status=res.get("status"),
                latency_ms=latency,
            )

        items = res["data"].get("SearchResult", {}).get("SearchResultItems", [])
        opportunities = []
        for entry in items:
            desc = entry.get("MatchedObjectDescriptor", {})
            opportunities.append({
                "external_id": entry.get("MatchedObjectId"),
                "title": desc.get("PositionTitle"),
                "organization": desc.get("OrganizationName"),
                "location": desc.get("PositionLocationDisplay") or "United States",
                "job_type": "Full-time",
                "description": (desc.get("UserArea", {}).get("Details", {}) or {}).get("JobSummary", ""),
                "original_url": desc.get("PositionURI"),
                "published_at": desc.get("PublicationStartDate"),
                "expires_at": desc.get("ApplicationCloseDate"),
            })

        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="success",
            opportunities=opportunities,
            http_status=200,
            latency_ms=latency,
        )


# ----------------- 2. SKILLS & INDUSTRY INTELLIGENCE SOURCES -----------------

class GitHubTrendingSource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="github_trending_tech",
        source_name="GitHub Public Repository Activity API",
        source_type="skill_intelligence",
        source_url="https://api.github.com/search/repositories",
        collection_method="REST JSON API (GET)",
        auth_required=False,
        env_var_names=["GITHUB_TOKEN"],  # Optional for higher rate limit
        rate_limit_info="60 req/hr unauthenticated; 5000 req/hr with optional GITHUB_TOKEN",
        license_notes="GitHub public API metadata; respects API rate limits",
        refresh_frequency="daily",
        fields_available=["full_name", "html_url", "description", "language", "topics", "stargazers_count", "pushed_at"],
        baseline_reliability=0.92,
    )

    async def collect(self, client: httpx.AsyncClient) -> SourceFetchResult:
        t0 = time.monotonic()
        since_date = (datetime.now(timezone.utc) - timedelta(days=30)).strftime("%Y-%m-%d")
        headers = {"Accept": "application/vnd.github+json"}
        token = os.environ.get("GITHUB_TOKEN", "").strip()
        if token:
            headers["Authorization"] = f"Bearer {token}"

        res = await fetch_json_with_retry(
            client,
            "https://api.github.com/search/repositories",
            self.metadata.source_id,
            headers=headers,
            params={
                "q": f"pushed:>{since_date} stars:>500",
                "sort": "stars",
                "order": "desc",
                "per_page": 35,
            },
            min_interval_seconds=2.0,
        )
        latency = int((time.monotonic() - t0) * 1000)
        if not res["ok"]:
            return SourceFetchResult(
                source_id=self.metadata.source_id,
                source_name=self.metadata.source_name,
                source_type=self.metadata.source_type,
                status="failed",
                error_message=res.get("error"),
                http_status=res.get("status"),
                latency_ms=latency,
            )

        repos = res["data"].get("items", []) if isinstance(res["data"], dict) else []
        skill_signals = []
        emerging = []
        for repo in repos:
            if not isinstance(repo, dict):
                continue
            lang = repo.get("language")
            topics = repo.get("topics") or []
            desc = repo.get("description") or ""
            tags = ([lang] if lang else []) + [str(t) for t in topics[:10]]
            skills = extract_skills_from_text(desc, explicit_tags=tags)
            stars = int(repo.get("stargazers_count") or 0)
            for sk in skills:
                skill_signals.append({
                    "skill_name": sk,
                    "weight": 1,
                    "repo_stars": stars,
                    "source_id": self.metadata.source_id,
                })
            if len(emerging) < 6 and skills and is_valid_http_url(repo.get("html_url")):
                emerging.append({
                    "signal_id": f"gh-{repo.get('id')}",
                    "title": f"Active Open-Source Ecosystem: {repo.get('full_name')}",
                    "signal_type": "emerging_tech",
                    "summary": strip_html(desc, 220) or f"High-activity repository ({stars:,} stars) using {', '.join(skills[:3])}.",
                    "related_skills": skills[:5],
                    "evidence": {"stargazers": stars, "language": lang},
                    "source_id": self.metadata.source_id,
                    "source_name": self.metadata.source_name,
                    "original_url": repo.get("html_url"),
                    "detected_at": repo.get("pushed_at") or datetime.now(timezone.utc).isoformat(),
                })

        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="success",
            skill_signals=skill_signals,
            emerging_signals=emerging,
            http_status=200,
            latency_ms=latency,
        )


class StackOverflowTagsSource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="stackoverflow_tags",
        source_name="Stack Exchange (Stack Overflow) Popular Tags API",
        source_type="skill_intelligence",
        source_url="https://api.stackexchange.com/2.3/tags",
        collection_method="REST JSON API (GET)",
        auth_required=False,
        env_var_names=["STACKEXCHANGE_KEY"],  # Optional
        rate_limit_info="300 requests/day without key; 10,000/day with optional key",
        license_notes="Stack Exchange API CC BY-SA 4.0 attribution",
        refresh_frequency="daily",
        fields_available=["name", "count", "has_synonyms"],
        baseline_reliability=0.93,
    )

    async def collect(self, client: httpx.AsyncClient) -> SourceFetchResult:
        t0 = time.monotonic()
        params: Dict[str, Any] = {
            "order": "desc",
            "sort": "popular",
            "site": "stackoverflow",
            "pagesize": 60,
        }
        se_key = os.environ.get("STACKEXCHANGE_KEY", "").strip()
        if se_key:
            params["key"] = se_key

        res = await fetch_json_with_retry(
            client,
            "https://api.stackexchange.com/2.3/tags",
            self.metadata.source_id,
            params=params,
            min_interval_seconds=1.5,
        )
        latency = int((time.monotonic() - t0) * 1000)
        if not res["ok"]:
            return SourceFetchResult(
                source_id=self.metadata.source_id,
                source_name=self.metadata.source_name,
                source_type=self.metadata.source_type,
                status="failed",
                error_message=res.get("error"),
                http_status=res.get("status"),
                latency_ms=latency,
            )

        items = res["data"].get("items", []) if isinstance(res["data"], dict) else []
        skill_signals = []
        for tag in items:
            if not isinstance(tag, dict):
                continue
            name = tag.get("name")
            count = int(tag.get("count") or 0)
            if name and count > 0:
                extracted = extract_skills_from_text("", explicit_tags=[str(name)])
                for sk in extracted:
                    skill_signals.append({
                        "skill_name": sk,
                        "weight": 1,
                        "stackoverflow_questions": count,
                        "source_id": self.metadata.source_id,
                    })

        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="success",
            skill_signals=skill_signals,
            http_status=200,
            latency_ms=latency,
        )


# ----------------- 3. LEARNING RESOURCES SOURCES -----------------

class MicrosoftLearnCatalogSource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="microsoft_learn_catalog",
        source_name="Microsoft Learn Public Catalog API",
        source_type="learning_resource",
        source_url="https://learn.microsoft.com/api/catalog/",
        collection_method="REST JSON API (GET)",
        auth_required=False,
        env_var_names=[],
        rate_limit_info="Official open public Microsoft Learn Catalog API",
        license_notes="Official Microsoft Learn educational metadata; self-paced learning paths are verified free",
        refresh_frequency="daily",
        fields_available=["uid", "title", "summary", "url", "roles", "products", "levels", "duration_in_minutes", "type"],
        baseline_reliability=0.96,
    )

    async def collect(self, client: httpx.AsyncClient) -> SourceFetchResult:
        t0 = time.monotonic()
        res = await fetch_json_with_retry(
            client,
            "https://learn.microsoft.com/api/catalog/",
            self.metadata.source_id,
            params={"locale": "en-us", "type": "learningPaths,certifications"},
            timeout_seconds=15.0,
            min_interval_seconds=2.0,
        )
        latency = int((time.monotonic() - t0) * 1000)
        if not res["ok"]:
            return SourceFetchResult(
                source_id=self.metadata.source_id,
                source_name=self.metadata.source_name,
                source_type=self.metadata.source_type,
                status="failed",
                error_message=res.get("error"),
                http_status=res.get("status"),
                latency_ms=latency,
            )

        data = res["data"] if isinstance(res["data"], dict) else {}
        resources = []

        # Collect verified free Learning Paths
        for lp in (data.get("learningPaths") or [])[:45]:
            if not isinstance(lp, dict):
                continue
            dur_mins = lp.get("duration_in_minutes")
            dur_str = f"{round(dur_mins / 60, 1)} hrs" if isinstance(dur_mins, (int, float)) and dur_mins > 0 else None
            levels = lp.get("levels") or []
            tags = (lp.get("products") or []) + (lp.get("roles") or [])
            resources.append({
                "external_id": lp.get("uid") or lp.get("url"),
                "title": lp.get("title"),
                "provider": "Microsoft Learn",
                "summary": lp.get("summary"),
                "tags": tags,
                "resource_type": "Learning Path",
                "experience_level": str(levels[0]).title() if levels else None,
                "duration": dur_str,
                "original_url": lp.get("url"),
                "cost_information": "Free (Microsoft Learn self-paced)",
                "is_free": True,
            })

        # Collect official Certifications (exam fee varies by region, so do not claim free)
        for cert in (data.get("certifications") or [])[:25]:
            if not isinstance(cert, dict):
                continue
            levels = cert.get("levels") or []
            tags = (cert.get("products") or []) + (cert.get("roles") or [])
            resources.append({
                "external_id": cert.get("uid") or cert.get("url"),
                "title": cert.get("title"),
                "provider": "Microsoft Certifications",
                "summary": cert.get("subtitle") or "",
                "tags": tags,
                "resource_type": "Certification",
                "experience_level": str(levels[0]).title() if levels else None,
                "duration": None,
                "original_url": cert.get("url"),
                "cost_information": None,  # Exam pricing varies by region; never fabricate
                "is_free": None,
            })

        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="success",
            learning_resources=resources,
            http_status=200,
            latency_ms=latency,
        )


# ----------------- 4. EMERGING TECH & INDUSTRY SIGNALS -----------------

class DevToInsightsSource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="devto_tech_articles",
        source_name="DEV Community (dev.to) Public Articles API",
        source_type="emerging_tech",
        source_url="https://dev.to/api/articles",
        collection_method="REST JSON API (GET)",
        auth_required=False,
        env_var_names=[],
        rate_limit_info="Public Forem API (~30 requests/30s)",
        license_notes="Public developer community articles; attributes author/source and links to canonical URL",
        refresh_frequency="daily",
        fields_available=["id", "title", "description", "url", "tag_list", "published_at", "public_reactions_count"],
        baseline_reliability=0.88,
    )

    async def collect(self, client: httpx.AsyncClient) -> SourceFetchResult:
        t0 = time.monotonic()
        articles: List[Dict[str, Any]] = []
        last_err: Optional[str] = None
        last_status: Optional[int] = None

        for tag in ("ai", "career"):
            res = await fetch_json_with_retry(
                client,
                "https://dev.to/api/articles",
                self.metadata.source_id,
                params={"tag": tag, "top": 7, "per_page": 12},
                min_interval_seconds=1.2,
            )
            if res["ok"] and isinstance(res["data"], list):
                articles.extend(res["data"])
                last_status = 200
            else:
                last_err = res.get("error")
                last_status = res.get("status")

        latency = int((time.monotonic() - t0) * 1000)
        if not articles:
            return SourceFetchResult(
                source_id=self.metadata.source_id,
                source_name=self.metadata.source_name,
                source_type=self.metadata.source_type,
                status="failed",
                error_message=last_err or "No articles returned",
                http_status=last_status,
                latency_ms=latency,
            )

        skill_signals = []
        emerging = []
        seen_ids = set()
        for art in articles:
            if not isinstance(art, dict):
                continue
            aid = art.get("id")
            if aid in seen_ids:
                continue
            seen_ids.add(aid)

            tags = art.get("tag_list") or []
            title = art.get("title") or ""
            desc = art.get("description") or ""
            url = art.get("url")
            skills = extract_skills_from_text(f"{title} {desc}", explicit_tags=tags if isinstance(tags, list) else [])
            for sk in skills:
                skill_signals.append({
                    "skill_name": sk,
                    "weight": 1,
                    "source_id": self.metadata.source_id,
                })
            if len(emerging) < 8 and is_valid_http_url(url) and title:
                pub = parse_verified_date(art.get("published_at"))
                emerging.append({
                    "signal_id": f"devto-{aid}",
                    "title": strip_html(title, 150),
                    "signal_type": "emerging_tech",
                    "summary": strip_html(desc, 220) or "Developer industry discussion.",
                    "related_skills": skills[:5],
                    "evidence": {"reactions": int(art.get("public_reactions_count") or 0), "tags": tags[:5]},
                    "source_id": self.metadata.source_id,
                    "source_name": self.metadata.source_name,
                    "original_url": url,
                    "detected_at": pub.isoformat() if pub else datetime.now(timezone.utc).isoformat(),
                })

        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="success",
            skill_signals=skill_signals,
            emerging_signals=emerging,
            http_status=200,
            latency_ms=latency,
        )


class HackerNewsAlgoliaSource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="hackernews_tech_signals",
        source_name="Hacker News Algolia Search API",
        source_type="emerging_tech",
        source_url="https://hn.algolia.com/api/v1/search_by_date",
        collection_method="REST JSON API (GET)",
        auth_required=False,
        env_var_names=[],
        rate_limit_info="Public Algolia HN search API; polite 1-call per run",
        license_notes="Public discussion index; links directly to source URLs",
        refresh_frequency="daily",
        fields_available=["objectID", "title", "url", "points", "num_comments", "created_at"],
        baseline_reliability=0.90,
    )

    async def collect(self, client: httpx.AsyncClient) -> SourceFetchResult:
        t0 = time.monotonic()
        res = await fetch_json_with_retry(
            client,
            "https://hn.algolia.com/api/v1/search_by_date",
            self.metadata.source_id,
            params={
                "query": "AI",
                "tags": "story",
                "numericFilters": "points>=20",
                "hitsPerPage": 20,
            },
            min_interval_seconds=1.0,
        )
        latency = int((time.monotonic() - t0) * 1000)
        if not res["ok"]:
            return SourceFetchResult(
                source_id=self.metadata.source_id,
                source_name=self.metadata.source_name,
                source_type=self.metadata.source_type,
                status="failed",
                error_message=res.get("error"),
                http_status=res.get("status"),
                latency_ms=latency,
            )

        hits = res["data"].get("hits", []) if isinstance(res["data"], dict) else []
        skill_signals = []
        emerging = []
        for hit in hits:
            if not isinstance(hit, dict):
                continue
            title = hit.get("title") or ""
            url = hit.get("url") or f"https://news.ycombinator.com/item?id={hit.get('objectID')}"
            skills = extract_skills_from_text(title)
            for sk in skills:
                skill_signals.append({
                    "skill_name": sk,
                    "weight": 1,
                    "source_id": self.metadata.source_id,
                })
            if len(emerging) < 6 and title and is_valid_http_url(url) and int(hit.get("points") or 0) >= 20:
                pub = parse_verified_date(hit.get("created_at"))
                emerging.append({
                    "signal_id": f"hn-{hit.get('objectID')}",
                    "title": strip_html(title, 150),
                    "signal_type": "emerging_tech",
                    "summary": f"Industry discussion with {int(hit.get('points') or 0)} points and {int(hit.get('num_comments') or 0)} comments.",
                    "related_skills": skills[:5],
                    "evidence": {"points": int(hit.get("points") or 0), "comments": int(hit.get("num_comments") or 0)},
                    "source_id": self.metadata.source_id,
                    "source_name": self.metadata.source_name,
                    "original_url": url,
                    "detected_at": pub.isoformat() if pub else datetime.now(timezone.utc).isoformat(),
                })

        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="success",
            skill_signals=skill_signals,
            emerging_signals=emerging,
            http_status=200,
            latency_ms=latency,
        )


class IndianGreenhouseBoardsSource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="greenhouse_india_boards",
        source_name="Greenhouse Employer Boards (India Hubs)",
        source_type="job_market",
        source_url="https://boards-api.greenhouse.io/v1/boards",
        collection_method="Official Public ATS JSON API (GET)",
        auth_required=False,
        env_var_names=[],
        rate_limit_info="Official public Greenhouse Job Board API; polite per-company fetch",
        license_notes="Public company career boards via official Greenhouse Boards API; links directly to employer postings",
        refresh_frequency="6h",
        fields_available=["id", "title", "company_name", "location.name", "departments", "updated_at", "absolute_url", "content"],
        baseline_reliability=0.95,
    )

    DEFAULT_BOARDS = [
        ("druva", "Druva", True),
        ("pubmatic", "PubMatic", True),
        ("rubrik", "Rubrik", True),
        ("zscaler", "Zscaler", False),
        ("mongodb", "MongoDB", False),
        ("datadog", "Datadog", False),
        ("databricks", "Databricks", False),
        ("stripe", "Stripe", False),
        ("twilio", "Twilio", False),
        ("gitlab", "GitLab", False),
    ]

    async def collect(self, client: httpx.AsyncClient) -> SourceFetchResult:
        t0 = time.monotonic()
        opportunities: List[Dict[str, Any]] = []
        board_errors: List[str] = []
        boards_ok = 0

        async def _fetch_board(slug: str, fallback_company: str, with_content: bool):
            url = f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs"
            res = await fetch_json_with_retry(
                client,
                url,
                f"{self.metadata.source_id}:{slug}",
                params={"content": "true"} if with_content else None,
                timeout_seconds=15.0,
                min_interval_seconds=0.1,
            )
            return slug, fallback_company, res

        board_results = await asyncio.gather(
            *[_fetch_board(slug, comp, wc) for slug, comp, wc in self.DEFAULT_BOARDS]
        )

        for slug, fallback_company, res in board_results:
            if not res["ok"]:
                board_errors.append(f"{slug}: {res.get('error')}")
                continue
            boards_ok += 1
            jobs = res["data"].get("jobs", []) if isinstance(res["data"], dict) else []
            for item in jobs:
                if not isinstance(item, dict):
                    continue
                loc_obj = item.get("location") or {}
                loc_name = loc_obj.get("name") if isinstance(loc_obj, dict) else str(loc_obj or "")
                title = item.get("title") or ""
                desc = strip_html(item.get("content") or "", max_len=500)
                geo = classify_location(
                    raw_location=loc_name,
                    title=title,
                    description=desc,
                )
                if not geo["india_eligible"]:
                    continue
                depts = item.get("departments") or []
                dept_name = depts[0].get("name") if isinstance(depts, list) and depts and isinstance(depts[0], dict) else None
                opportunities.append({
                    "external_id": f"{slug}:{item.get('id') or item.get('absolute_url')}",
                    "title": title,
                    "organization": item.get("company_name") or fallback_company,
                    "location": loc_name,
                    "job_type": "Full-time",
                    "category": dept_name,
                    "description": desc,
                    "original_url": item.get("absolute_url"),
                    "published_at": item.get("first_published") or item.get("updated_at"),
                })

        latency = int((time.monotonic() - t0) * 1000)
        if boards_ok == 0:
            return SourceFetchResult(
                source_id=self.metadata.source_id,
                source_name=self.metadata.source_name,
                source_type=self.metadata.source_type,
                status="failed",
                error_message="; ".join(board_errors[:3]) or "All boards failed",
                latency_ms=latency,
            )
        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="partial" if board_errors else "success",
            opportunities=opportunities,
            error_message="; ".join(board_errors[:3]) if board_errors else None,
            http_status=200,
            latency_ms=latency,
        )


class IndianLeverBoardsSource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="lever_india_boards",
        source_name="Lever Employer Postings (India Tech)",
        source_type="job_market",
        source_url="https://api.lever.co/v0/postings",
        collection_method="Official Public ATS JSON API (GET)",
        auth_required=False,
        env_var_names=[],
        rate_limit_info="Official public Lever Postings API; polite per-company fetch",
        license_notes="Public company postings via official Lever API; links directly to employer hostedUrl",
        refresh_frequency="6h",
        fields_available=["id", "text", "categories.location", "categories.allLocations", "categories.commitment", "workplaceType", "country", "createdAt", "hostedUrl", "descriptionPlain"],
        baseline_reliability=0.94,
    )

    DEFAULT_COMPANIES = [
        ("mindtickle", "Mindtickle"),
        ("cred", "CRED"),
        ("meesho", "Meesho"),
        ("zeta", "Zeta"),
        ("paytm", "Paytm"),
    ]

    async def collect(self, client: httpx.AsyncClient) -> SourceFetchResult:
        t0 = time.monotonic()
        opportunities: List[Dict[str, Any]] = []
        board_errors: List[str] = []
        boards_ok = 0

        async def _fetch_company(slug: str, company_name: str):
            url = f"https://api.lever.co/v0/postings/{slug}"
            res = await fetch_json_with_retry(
                client,
                url,
                f"{self.metadata.source_id}:{slug}",
                timeout_seconds=15.0,
                min_interval_seconds=0.1,
            )
            return slug, company_name, res

        company_results = await asyncio.gather(
            *[_fetch_company(slug, comp) for slug, comp in self.DEFAULT_COMPANIES]
        )

        for slug, company_name, res in company_results:
            if not res["ok"]:
                board_errors.append(f"{slug}: {res.get('error')}")
                continue
            boards_ok += 1
            jobs = res["data"] if isinstance(res["data"], list) else []
            for item in jobs:
                if not isinstance(item, dict):
                    continue
                cats = item.get("categories") if isinstance(item.get("categories"), dict) else {}
                all_locs = cats.get("allLocations") if isinstance(cats.get("allLocations"), list) else []
                primary_loc = cats.get("location") or ""
                loc_str = ", ".join(str(x).strip() for x in all_locs if x) if all_locs else primary_loc
                title = item.get("text") or ""
                desc = (item.get("descriptionPlain") or "")[:500]
                geo = classify_location(
                    raw_location=loc_str,
                    raw_country=item.get("country"),
                    workplace_type=item.get("workplaceType"),
                    title=title,
                    description=desc,
                )
                if not geo["india_eligible"]:
                    continue
                opportunities.append({
                    "external_id": f"{slug}:{item.get('id') or item.get('hostedUrl')}",
                    "title": title,
                    "organization": company_name,
                    "location": loc_str,
                    "country": item.get("country") or "IN",
                    "workplace_type": item.get("workplaceType"),
                    "job_type": cats.get("commitment") or "Full-time",
                    "category": cats.get("department") or cats.get("team"),
                    "description": desc,
                    "original_url": item.get("hostedUrl") or item.get("applyUrl"),
                    "published_at": item.get("createdAt"),
                })

        latency = int((time.monotonic() - t0) * 1000)
        if boards_ok == 0:
            return SourceFetchResult(
                source_id=self.metadata.source_id,
                source_name=self.metadata.source_name,
                source_type=self.metadata.source_type,
                status="failed",
                error_message="; ".join(board_errors[:3]) or "All boards failed",
                latency_ms=latency,
            )
        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="partial" if board_errors else "success",
            opportunities=opportunities,
            error_message="; ".join(board_errors[:3]) if board_errors else None,
            http_status=200,
            latency_ms=latency,
        )


def get_registered_sources() -> List[BaseIntelligenceSource]:
    """Return all documented Career Intelligence Engine data sources."""
    return [
        IndianGreenhouseBoardsSource(),
        IndianLeverBoardsSource(),
        JobicySource(),
        RemotiveSource(),
        ArbeitnowSource(),
        AdzunaSource(),
        USAJobsSource(),
        GitHubTrendingSource(),
        StackOverflowTagsSource(),
        MicrosoftLearnCatalogSource(),
        DevToInsightsSource(),
        HackerNewsAlgoliaSource(),
    ]
