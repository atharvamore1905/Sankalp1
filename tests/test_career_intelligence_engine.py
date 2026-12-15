#!/usr/bin/env python3
"""
Comprehensive Test Suite for Sankalp Career Intelligence Engine (CIE).

Covers:
1. Data acquisition: valid responses, invalid responses, timeouts, rate limiting (429),
   partial source failures, and missing optional API credentials.
2. Data processing: deduplication, skill normalization, word-boundary extraction,
   date & URL validation, expiration, invalid records isolation.
3. Trend scoring: Growing, Declining, Stable, Emerging, Insufficient data,
   confidence levels, and historical window comparisons.
4. API endpoints: overview, pagination, filtering, skill detail, history, source status,
   admin-only refresh/status, cron secret protection, Margadarshak & Samarthya & Drishtikon integration.
"""

import asyncio
import copy
import os
import re
import secrets
import sys
from datetime import datetime, timezone, timedelta
from pathlib import Path

import bcrypt
import httpx

TEST_JWT_SECRET = secrets.token_hex(32)
TEST_ADMIN_EMAIL = "cie-admin@example.com"
TEST_ADMIN_PW = f"CieAdmin!{secrets.token_hex(6)}"
TEST_ADMIN_HASH = bcrypt.hashpw(TEST_ADMIN_PW.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
TEST_CRON_SECRET = secrets.token_hex(24)

os.environ["JWT_SECRET_KEY"] = TEST_JWT_SECRET
os.environ["ADMIN_EMAIL"] = TEST_ADMIN_EMAIL
os.environ["ADMIN_PASSWORD_HASH"] = TEST_ADMIN_HASH
os.environ["COOKIE_SECURE"] = "false"
os.environ["CRON_SECRET"] = TEST_CRON_SECRET

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
sys.path.insert(0, str(BACKEND_DIR))

import server
from rate_limit import rate_limiter
from cie.normalization import (
    normalize_skill_name,
    extract_skills_from_text,
    parse_verified_date,
    validate_and_normalize_opportunity,
    validate_and_normalize_learning_resource,
)
from cie.geo import classify_location, compute_opportunity_rank_score
from cie.sources import (
    BaseIntelligenceSource,
    SourceMetadata,
    SourceFetchResult,
    AdzunaSource,
    USAJobsSource,
    fetch_json_with_retry,
)
from cie.scoring_engine import compute_skill_trend_record, classify_trend_status, classify_confidence
from cie.engine import run_career_intelligence_ingestion


# ----------------- Enhanced In-Memory Async Fake MongoDB -----------------

class FakeCursor:
    def __init__(self, docs):
        self._docs = list(docs)

    def sort(self, key, direction=1):
        if isinstance(key, list):
            for k, d in reversed(key):
                self._docs.sort(key=lambda doc: str(doc.get(k, "")), reverse=(d < 0))
        else:
            self._docs.sort(key=lambda doc: (doc.get(key) is not None, str(doc.get(key, ""))), reverse=(direction < 0))
        return self

    def limit(self, n):
        self._docs = self._docs[:n]
        return self

    async def to_list(self, n):
        return [copy.deepcopy(d) for d in self._docs[:n]]


class FakeResult:
    def __init__(self, count=1):
        self.matched_count = count
        self.deleted_count = count


class FakeCollection:
    def __init__(self):
        self.docs = []

    def _matches(self, doc, query):
        if not query:
            return True
        for k, v in query.items():
            if k == "$or":
                if not any(self._matches(doc, sub) for sub in v):
                    return False
            elif isinstance(v, dict):
                if "$ne" in v and doc.get(k) == v["$ne"]:
                    return False
                if "$regex" in v:
                    flags = re.IGNORECASE if "i" in v.get("$options", "") else 0
                    if not re.search(v["$regex"], str(doc.get(k, "")), flags):
                        return False
            elif doc.get(k) != v:
                return False
        return True

    def _project(self, doc, proj):
        res = copy.deepcopy(doc)
        if proj:
            for k, val in proj.items():
                if val == 0:
                    res.pop(k, None)
        return res

    async def find_one(self, query=None, projection=None, sort=None):
        matched = [d for d in self.docs if self._matches(d, query or {})]
        if sort and matched:
            key, direction = sort[0]
            matched.sort(key=lambda d: str(d.get(key, "")), reverse=(direction < 0))
        if not matched:
            return None
        return self._project(matched[0], projection)

    def find(self, query=None, projection=None):
        matched = [self._project(d, projection) for d in self.docs if self._matches(d, query or {})]
        return FakeCursor(matched)

    async def insert_one(self, doc):
        self.docs.append(copy.deepcopy(doc))
        return FakeResult(1)

    async def insert_many(self, docs):
        for d in docs:
            self.docs.append(copy.deepcopy(d))

    async def update_one(self, query, update, upsert=False):
        for d in self.docs:
            if self._matches(d, query):
                if "$set" in update:
                    d.update(copy.deepcopy(update["$set"]))
                return FakeResult(1)
        if upsert:
            new_doc = {}
            for k, v in query.items():
                if not k.startswith("$") and not isinstance(v, dict):
                    new_doc[k] = v
            if "$setOnInsert" in update:
                new_doc.update(copy.deepcopy(update["$setOnInsert"]))
            if "$set" in update:
                new_doc.update(copy.deepcopy(update["$set"]))
            self.docs.append(new_doc)
            return FakeResult(1)
        return FakeResult(0)

    async def delete_one(self, query):
        for idx, d in enumerate(self.docs):
            if self._matches(d, query):
                self.docs.pop(idx)
                return FakeResult(1)
        return FakeResult(0)

    async def count_documents(self, query=None):
        return len([d for d in self.docs if self._matches(d, query or {})])


class FakeCIEDB:
    def __init__(self):
        self.users = FakeCollection()
        self.user_profiles = FakeCollection()
        self.progress_items = FakeCollection()
        self.community_posts = FakeCollection()
        self.mentor_requests = FakeCollection()
        self.margadarshak_chats = FakeCollection()
        self.demo_sessions = FakeCollection()
        self.revoked_tokens = FakeCollection()
        self.jobs = FakeCollection()
        self.skills = FakeCollection()
        self.courses = FakeCollection()
        self.colleges = FakeCollection()
        self.audit_logs = FakeCollection()
        self.sync_runs = FakeCollection()
        self.data_sources = FakeCollection()
        # CIE collections
        self.intelligence_sources = FakeCollection()
        self.career_skills = FakeCollection()
        self.career_roles = FakeCollection()
        self.skill_trends = FakeCollection()
        self.career_opportunities = FakeCollection()
        self.learning_resources = FakeCollection()
        self.trend_history = FakeCollection()
        self.emerging_signals = FakeCollection()
        self.ingestion_runs = FakeCollection()
        self.cie_locks = FakeCollection()
        self.cie_checkpoints = FakeCollection()

    async def command(self, cmd):
        return {"ok": 1}


# ----------------- Stub Sources for Deterministic Pipeline Tests -----------------

class StubHealthyJobsSource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="stub_jobs_1",
        source_name="Stub Jobs Feed 1",
        source_type="job_market",
        source_url="https://example.org/jobs1",
        collection_method="REST JSON",
        auth_required=False,
        env_var_names=[],
        rate_limit_info="test",
        license_notes="test",
        refresh_frequency="6h",
        fields_available=["title", "organization", "original_url", "published_at"],
    )

    async def collect(self, client):
        now_iso = datetime.now(timezone.utc).isoformat()
        old_iso = (datetime.now(timezone.utc) - timedelta(days=60)).isoformat()
        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="success",
            opportunities=[
                {
                    "external_id": "j1",
                    "title": "Senior Python & GenAI Engineer [Remote]",
                    "organization": "Acme AI",
                    "location": "Remote",
                    "job_type": "Full-time",
                    "tags": ["Python", "FastAPI", "LangChain", "Docker"],
                    "description": "Build LLM RAG pipelines using Python, Docker, and SQL.",
                    "original_url": "https://example.org/jobs/1",
                    "published_at": now_iso,
                },
                {
                    "external_id": "j2",
                    "title": "Data Engineer",
                    "organization": "DataCorp",
                    "location": "Bengaluru",
                    "job_type": "Full-time",
                    "tags": ["Python", "SQL", "PostgreSQL", "Docker"],
                    "description": "Manage ETL data pipelines with Python, SQL, and Docker.",
                    "original_url": "https://example.org/jobs/2",
                    "published_at": now_iso,
                },
                {
                    "external_id": "j3",
                    "title": "Cloud DevOps Engineer",
                    "organization": "CloudNet",
                    "location": "Pune",
                    "job_type": "Full-time",
                    "tags": ["Python", "Kubernetes", "Docker", "AWS"],
                    "description": "Automate Kubernetes deployments on AWS.",
                    "original_url": "https://example.org/jobs/3",
                    "published_at": now_iso,
                },
                {
                    "external_id": "j4_dup",
                    "title": "Data Engineer",
                    "organization": "DataCorp",
                    "location": "Bengaluru",
                    "tags": ["Python"],
                    "original_url": "https://example.org/jobs/4dup",
                    "published_at": now_iso,
                },
                {
                    "external_id": "j5_expired",
                    "title": "Legacy Cobol Dev",
                    "organization": "OldBank",
                    "original_url": "https://example.org/jobs/5",
                    "published_at": old_iso,
                },
                # Invalid records that must be rejected cleanly without crashing
                {
                    "external_id": "bad_url",
                    "title": "Evil XSS Job",
                    "organization": "BadCo",
                    "original_url": "javascript:alert(1)",
                    "published_at": now_iso,
                },
                {
                    "external_id": "missing_org",
                    "title": "No Org Job",
                    "organization": "",
                    "original_url": "https://example.org/jobs/6",
                    "published_at": now_iso,
                },
            ],
        )


class StubHealthySignalsAndResourcesSource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="stub_signals_2",
        source_name="Stub Ecosystem & Resources",
        source_type="skill_intelligence",
        source_url="https://example.org/signals",
        collection_method="REST JSON",
        auth_required=False,
        env_var_names=[],
        rate_limit_info="test",
        license_notes="test",
        refresh_frequency="daily",
        fields_available=["skill_name"],
    )

    async def collect(self, client):
        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="success",
            skill_signals=[
                {"skill_name": "Python", "weight": 2, "source_id": self.metadata.source_id},
                {"skill_name": "Docker", "weight": 1, "source_id": self.metadata.source_id},
                {"skill_name": "Generative AI & LLMs", "weight": 2, "source_id": self.metadata.source_id},
            ],
            learning_resources=[
                {
                    "external_id": "lr1",
                    "title": "Build AI Solutions with Python",
                    "provider": "Microsoft Learn",
                    "tags": ["Python", "Generative AI & LLMs"],
                    "resource_type": "Learning Path",
                    "original_url": "https://learn.microsoft.com/en-us/training/paths/test",
                    "cost_information": "Free (Microsoft Learn self-paced)",
                    "is_free": True,
                },
                {
                    "external_id": "lr_bad",
                    "title": "Invalid URL Resource",
                    "provider": "Test",
                    "original_url": "ftp://invalid.example.com",
                },
            ],
            emerging_signals=[
                {
                    "signal_id": "sig-genai-1",
                    "title": "GenAI adoption across backend Python roles",
                    "signal_type": "emerging_tech",
                    "summary": "Observed across test ecosystem feed.",
                    "related_skills": ["Python", "Generative AI & LLMs"],
                    "source_id": self.metadata.source_id,
                    "source_name": self.metadata.source_name,
                    "detected_at": datetime.now(timezone.utc).isoformat(),
                }
            ],
        )


class StubFailingSource(BaseIntelligenceSource):
    metadata = SourceMetadata(
        source_id="stub_failing_3",
        source_name="Stub Failing Source",
        source_type="emerging_tech",
        source_url="https://example.org/fail",
        collection_method="REST JSON",
        auth_required=False,
        env_var_names=[],
        rate_limit_info="test",
        license_notes="test",
        refresh_frequency="daily",
        fields_available=[],
    )

    async def collect(self, client):
        return SourceFetchResult(
            source_id=self.metadata.source_id,
            source_name=self.metadata.source_name,
            source_type=self.metadata.source_type,
            status="failed",
            error_message="HTTP 503",
            http_status=503,
        )


async def run_cie_tests():
    passed = 0
    failed = 0

    def record(name, err=None):
        nonlocal passed, failed
        if err is None:
            print(f"  [PASS] {name}")
            passed += 1
        else:
            print(f"  [FAIL] {name}: {err}")
            failed += 1

    print("=" * 75)
    print("SANKALP CAREER INTELLIGENCE ENGINE — COMPREHENSIVE TEST SUITE")
    print("=" * 75)

    # 1. Normalization & Validation
    print("\n--- 1. Data Processing, Normalization & Validation ---")
    try:
        assert normalize_skill_name("PostgreSQL")[1] == "SQL"
        assert normalize_skill_name("reactjs")[1] == "React"
        assert normalize_skill_name("LangChain")[1] == "Generative AI & LLMs"
        # Word-boundary protection: JavaScript must NOT extract Java
        js_only = extract_skills_from_text("Looking for JavaScript and TypeScript developer")
        assert "JavaScript" in js_only and "TypeScript" in js_only
        assert "Java" not in js_only, f"False positive Java in {js_only}"
        record("Skill normalization, aliases & word-boundary extraction")
    except Exception as e:
        record("Skill normalization, aliases & word-boundary extraction", e)

    try:
        assert parse_verified_date("2026-10-01T12:00:00Z") is not None
        assert parse_verified_date("not-a-date") is None
        assert parse_verified_date("2099-01-01T00:00:00Z") is None  # future rejected

        opp_ok, rej = validate_and_normalize_opportunity(
            {
                "title": "ML Engineer [Remote]",
                "organization": "TechLab",
                "original_url": "https://example.org/ml",
                "published_at": datetime.now(timezone.utc).isoformat(),
                "description": "Python and PyTorch ML systems",
            },
            "test_src",
            "Test Source",
        )
        assert rej is None and opp_ok["normalized_title"] == "ML Engineer"
        assert "Python" in opp_ok["required_skills"] and "PyTorch" in opp_ok["required_skills"]

        opp_bad, rej_reason = validate_and_normalize_opportunity(
            {"title": "Bad", "organization": "Co", "original_url": "javascript:void(0)", "published_at": "2026-10-01"},
            "test_src",
            "Test Source",
        )
        assert opp_bad is None and rej_reason == "missing_or_invalid_url"

        lr_ok, lr_rej = validate_and_normalize_learning_resource(
            {"title": "Azure AI", "provider": "Microsoft Learn", "original_url": "https://learn.microsoft.com/x"},
            "ms",
            "MS Learn",
        )
        assert lr_rej is None and lr_ok["cost_information"] is None  # never fabricated
        record("Date validation, URL guards, record rejection & no fabricated cost")
    except Exception as e:
        record("Date validation, URL guards, record rejection & no fabricated cost", e)

    # 1b. Geographic Normalization & India-First Classification
    print("\n--- 1b. Geographic Normalization, India Eligibility & Ranking ---")
    try:
        g_pune = classify_location("Pune, Maharashtra, India")
        assert g_pune["city"] == "Pune" and g_pune["state"] == "Maharashtra"
        assert g_pune["india_eligible"] is True and g_pune["geo_tier"] == "tier_1_primary"
        assert g_pune["geo_score"] == 100

        g_poona = classify_location("Poona, Maharashtra")
        assert g_poona["city"] == "Pune" and "Pune" in g_poona["tracked_cities"]

        g_blr = classify_location("Bangalore, Karnataka", workplace_type="hybrid")
        assert g_blr["city"] == "Bengaluru" and g_blr["work_mode"] == "Hybrid"
        assert g_blr["geo_tier"] == "tier_1_primary" and g_blr["geo_score"] == 95

        g_bom = classify_location("Mumbai - BKC, India")
        assert g_bom["city"] == "Mumbai" and g_bom["geo_tier"] == "tier_1_primary"
        assert g_bom["geo_score"] == 90

        g_nagpur = classify_location("Nagpur, Maharashtra")
        assert g_nagpur["city"] == "Nagpur" and g_nagpur["geo_tier"] == "tier_2_maharashtra"
        assert g_nagpur["geo_score"] == 75 and g_nagpur["india_eligible"] is True

        g_hyd = classify_location("Hyderabad, Telangana, India")
        assert g_hyd["city"] == "Hyderabad" and "Hyderabad" in g_hyd["tracked_cities"]
        assert g_hyd["geo_tier"] == "tier_2_india"
        assert g_hyd["geo_score"] == 65 and g_hyd["india_eligible"] is True

        g_rem_in = classify_location("Remote - India")
        assert g_rem_in["work_mode"] == "Remote" and g_rem_in["india_eligible"] is True
        assert g_rem_in["geo_tier"] == "tier_3_india_remote" and g_rem_in["geo_score"] == 55

        # Bare "Remote" or "APAC" must NOT be assumed India-eligible
        g_bare_rem = classify_location("Remote")
        assert g_bare_rem["india_eligible"] is False and g_bare_rem["geo_tier"] == "unverified"
        g_apac = classify_location("APAC Remote")
        assert g_apac["india_eligible"] is False and g_apac["geo_tier"] == "unverified"

        # International-only must be excluded
        g_de = classify_location("Berlin, Germany", remote_flag=True)
        assert g_de["india_eligible"] is False and g_de["geo_tier"] == "international"
        g_us = classify_location("USA Only", remote_flag=True)
        assert g_us["india_eligible"] is False and g_us["geo_tier"] == "international"

        # Multi-city parsing preserves both Bengaluru and Hyderabad
        g_multi = classify_location("Bengaluru, India; Hyderabad, India")
        assert g_multi["india_eligible"] is True
        assert "Bengaluru" in g_multi["tracked_cities"] and "Hyderabad" in g_multi["tracked_cities"]

        # Priority ordering check: Pune Onsite > Pune Remote > India-wide Remote, and Entry > Senior
        now_s = datetime.now(timezone.utc).isoformat()
        s_pune_onsite = compute_opportunity_rank_score(
            {"city": "Pune", "tracked_cities": ["Pune"], "work_mode": "Onsite", "experience_level": "Entry", "industry": "Artificial Intelligence", "published_at": now_s, "data_quality_score": 0.8},
            target_city="pune",
        )
        s_pune_senior = compute_opportunity_rank_score(
            {"city": "Pune", "tracked_cities": ["Pune"], "work_mode": "Onsite", "experience_level": "Senior", "industry": "Artificial Intelligence", "published_at": now_s, "data_quality_score": 0.8},
            target_city="pune",
        )
        s_pune_remote = compute_opportunity_rank_score(
            {"city": "Pune", "tracked_cities": ["Pune"], "work_mode": "Remote", "experience_level": "Entry", "industry": "Artificial Intelligence", "published_at": now_s, "data_quality_score": 0.8},
            target_city="pune",
        )
        s_india_remote = compute_opportunity_rank_score(
            {"city": None, "tracked_cities": [], "india_eligible": True, "geo_tier": "tier_3_india_remote", "country": "India", "work_mode": "Remote", "experience_level": "Entry", "industry": "Artificial Intelligence", "published_at": now_s, "data_quality_score": 0.8},
            target_city="pune",
        )
        assert s_pune_onsite > s_pune_senior
        assert s_pune_onsite > s_pune_remote > s_india_remote

        record("Pune-first geographic normalization, Poona/Hyderabad variants, bare-Remote rejection & ranking")
    except Exception as e:
        record("Pune-first geographic normalization, Poona/Hyderabad variants, bare-Remote rejection & ranking", e)

    # 2. HTTP Retry, Timeout & Rate Limiting
    print("\n--- 2. Acquisition Resiliency (Retries, 429, Timeouts, Optional Keys) ---")
    try:
        attempts = {"count": 0}

        def handler(request: httpx.Request) -> httpx.Response:
            attempts["count"] += 1
            if attempts["count"] == 1:
                return httpx.Response(429, headers={"Retry-After": "0"})
            if attempts["count"] == 2:
                return httpx.Response(503)
            return httpx.Response(200, json={"ok": True})

        transport = httpx.MockTransport(handler)
        async with httpx.AsyncClient(transport=transport) as cli:
            r = await fetch_json_with_retry(cli, "https://mock.test/api", "mock_src", max_retries=2, min_interval_seconds=0.0)
            assert r["ok"] is True and attempts["count"] == 3

        def timeout_handler(request: httpx.Request) -> httpx.Response:
            raise httpx.ReadTimeout("timeout")

        async with httpx.AsyncClient(transport=httpx.MockTransport(timeout_handler)) as tcli:
            rt = await fetch_json_with_retry(tcli, "https://mock.test/timeout", "mock_to", max_retries=1, min_interval_seconds=0.0)
            assert rt["ok"] is False and "Timeout" in rt["error"]

        # Unconfigured optional key sources gracefully report unconfigured
        os.environ.pop("ADZUNA_APP_ID", None)
        os.environ.pop("USAJOBS_API_KEY", None)
        async with httpx.AsyncClient() as c_plain:
            ad_res = await AdzunaSource().collect(c_plain)
            usa_res = await USAJobsSource().collect(c_plain)
            assert ad_res.status == "unconfigured" and usa_res.status == "unconfigured"

        record("429/503 exponential backoff, timeout isolation & optional API key handling")
    except Exception as e:
        record("429/503 exponential backoff, timeout isolation & optional API key handling", e)

    # 3. Trend Scoring Engine
    print("\n--- 3. Explainable Trend Scoring & Historical Window Comparisons ---")
    try:
        # Insufficient data gate: 1 listing must NOT get a fake trend score
        t_insuff = compute_skill_trend_record(
            skill_id="niche-tool",
            skill_name="Niche Tool",
            category="Other",
            job_mentions=1,
            recent_job_mentions=1,
            weighted_job_mentions=0.9,
            ecosystem_mentions=0,
            stackoverflow_count=0,
            github_stars_sum=0,
            source_attribution=[{"source_id": "s1", "source_name": "S1", "signal_count": 1}],
            avg_reliability=0.9,
            max_job_mentions=10,
            max_ecosystem_mentions=5,
        )
        assert t_insuff["current_score"] is None
        assert t_insuff["trend_status"] == "Insufficient data"
        assert t_insuff["confidence_level"] == "Insufficient evidence"

        # Growth vs previous historical snapshot
        t_grow = compute_skill_trend_record(
            skill_id="python",
            skill_name="Python",
            category="Programming",
            job_mentions=12,
            recent_job_mentions=10,
            weighted_job_mentions=11.0,
            ecosystem_mentions=8,
            stackoverflow_count=2000000,
            github_stars_sum=10000,
            source_attribution=[
                {"source_id": "s1", "source_name": "S1", "signal_count": 10},
                {"source_id": "s2", "source_name": "S2", "signal_count": 5},
                {"source_id": "s3", "source_name": "S3", "signal_count": 5},
            ],
            avg_reliability=0.92,
            max_job_mentions=12,
            max_ecosystem_mentions=8,
            previous_snapshot={"score": 60.0, "measurement_date": "2026-12-01"},
        )
        assert t_grow["current_score"] is not None and t_grow["current_score"] > 65.0
        assert t_grow["growth_rate"] > 5.0
        assert t_grow["trend_status"] == "Growing"
        assert t_grow["confidence_level"] == "High confidence"

        # Decline vs previous historical snapshot
        t_decline = compute_skill_trend_record(
            skill_id="legacy",
            skill_name="Legacy",
            category="Other",
            job_mentions=2,
            recent_job_mentions=0,
            weighted_job_mentions=1.2,
            ecosystem_mentions=1,
            stackoverflow_count=100,
            github_stars_sum=0,
            source_attribution=[
                {"source_id": "s1", "source_name": "S1", "signal_count": 2},
                {"source_id": "s2", "source_name": "S2", "signal_count": 1},
            ],
            avg_reliability=0.9,
            max_job_mentions=20,
            max_ecosystem_mentions=10,
            previous_snapshot={"score": 70.0, "measurement_date": "2026-12-01"},
        )
        assert t_decline["growth_rate"] <= -5.0
        assert t_decline["trend_status"] == "Declining"

        # Stable trend
        assert classify_trend_status(55.0, 54.0, 1.8, 3, 10) == "Stable"
        # Emerging trend (recent multi-source without baseline)
        assert classify_trend_status(45.0, None, None, 2, 5, first_detected=datetime.now(timezone.utc)) == "Emerging"
        assert classify_confidence(0.55, 2, True) == "Moderate confidence"

        record("Growth, decline, stable, emerging, insufficient data & confidence levels")
    except Exception as e:
        record("Growth, decline, stable, emerging, insufficient data & confidence levels", e)

    # 4. End-to-End Pipeline, Partial Failures, Deduplication & API Integration
    print("\n--- 4. End-to-End Pipeline, APIs, Auth & Module Integration ---")
    fake_db = FakeCIEDB()
    server.db = fake_db
    rate_limiter.reset()

    # Seed minimal catalog items for Margadarshak / Samarthya / SkillDetail
    await fake_db.skills.insert_one({
        "skill_id": 2,
        "skill_name": "Python",
        "category": "Programming / Data",
        "difficulty_level": "Beginner",
        "relevant_roles": ["Data Scientist"],
        "tools_related": ["Pandas"],
        "status": "published",
    })
    await fake_db.jobs.insert_one({
        "job_id": 1,
        "job_title": "Data Scientist",
        "category": "Data Science / Analytics",
        "avg_salary": 1350000,
        "skills_required": ["Python", "SQL", "Machine Learning", "Docker"],
        "city": ["Pune", "Mumbai"],
        "demand_level": "High",
        "status": "published",
    })

    # Pre-seed an earlier day's snapshot in trend_history for Python to verify multi-day comparison
    yesterday = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")
    await fake_db.trend_history.insert_one({
        "snapshot_id": f"skill-python-{yesterday}",
        "entity_type": "skill",
        "entity_id": "python",
        "entity_name": "Python",
        "score": 52.0,
        "mention_count": 4,
        "measurement_date": yesterday,
        "confidence_score": 0.6,
        "confidence_level": "Moderate confidence",
        "trend_status": "Stable",
    })

    try:
        run_res = await run_career_intelligence_ingestion(
            db=fake_db,
            trigger="test",
            actor="test_runner",
            sources_override=[
                StubHealthyJobsSource(),
                StubHealthySignalsAndResourcesSource(),
                StubFailingSource(),
            ],
        )
        assert run_res["status"] == "partial_success", f"Expected partial_success, got {run_res['status']}"
        # 5 valid opps (j4_dup deduplicated to 4 stored) + 2 invalid opps + 1 valid resource + 1 invalid resource
        assert run_res["records_rejected"] == 3, f"Expected 3 rejected, got {run_res['records_rejected']}"
        assert len(fake_db.career_opportunities.docs) == 4  # j1, j2, j3, j5_expired (j4_dup skipped)
        assert len(fake_db.learning_resources.docs) == 1
        assert len(fake_db.skill_trends.docs) >= 3

        # Re-running same ingestion without resume must be idempotent (updates rather than creating duplicates)
        run_res2 = await run_career_intelligence_ingestion(
            db=fake_db,
            trigger="test_repeat",
            actor="test_runner",
            sources_override=[
                StubHealthyJobsSource(),
                StubHealthySignalsAndResourcesSource(),
                StubFailingSource(),
            ],
        )
        assert len(fake_db.career_opportunities.docs) == 4
        assert run_res2["records_added"] == 0
        assert "phase_timings" in run_res2 and "total_duration_ms" in run_res2["phase_timings"]
        assert all("fetch_duration_ms" in sa and "db_write_duration_ms" in sa for sa in run_res2["sources_attempted"])

        record("Partial source failure tolerance, deduplication & idempotent re-runs")
    except Exception as e:
        record("Partial source failure tolerance, deduplication & idempotent re-runs", e)

    # 4b. Bulk Upserts & Resumable Source Checkpoints
    try:
        from cie.db_ops import bulk_write_ops

        class MockBulkResult:
            inserted_count = 1
            upserted_count = 2
            modified_count = 1

        class MockBulkCollection:
            def __init__(self):
                self.batch_sizes = []

            async def bulk_write(self, ops, ordered=False):
                self.batch_sizes.append(len(ops))
                return MockBulkResult()

        mcol = MockBulkCollection()
        bstats = await bulk_write_ops(
            mcol,
            [
                {"type": "insert", "doc": {"id": 1}},
                {"type": "upsert", "filter": {"id": 2}, "set": {"x": 2}, "set_on_insert": {"y": 1}},
                {"type": "upsert", "filter": {"id": 3}, "set": {"x": 3}},
                {"type": "update", "filter": {"id": 4}, "set": {"x": 4}},
            ],
            batch_size=2,
        )
        assert mcol.batch_sizes == [2, 2] and bstats["batches"] == 2

        # Checkpoint resume test: run 1 fails stub_fail_3, run 2 recovers stub_fail_3 & skips already-persisted sources
        class StubRecoverableSource(BaseIntelligenceSource):
            metadata = StubFailingSource.metadata
            fail_mode = True

            async def collect(self, client):
                if self.fail_mode:
                    return SourceFetchResult(
                        source_id=self.metadata.source_id,
                        source_name=self.metadata.source_name,
                        source_type=self.metadata.source_type,
                        status="failed",
                        error_message="HTTP 503",
                        http_status=503,
                    )
                return SourceFetchResult(
                    source_id=self.metadata.source_id,
                    source_name=self.metadata.source_name,
                    source_type=self.metadata.source_type,
                    status="success",
                    skill_signals=[{"skill_name": "Docker", "weight": 2, "source_id": self.metadata.source_id}],
                )

        cp_db = FakeCIEDB()
        rec_src = StubRecoverableSource()
        res_p1 = await run_career_intelligence_ingestion(
            db=cp_db,
            trigger="worker:all",
            source_filter=None,
            sources_override=[StubHealthyJobsSource(), StubHealthySignalsAndResourcesSource(), rec_src],
            resume=True,
            checkpoint_key="test_resume_cp",
        )
        assert res_p1["status"] == "partial_success"
        cp_saved = await cp_db.cie_checkpoints.find_one({"checkpoint_id": "test_resume_cp"})
        assert cp_saved and cp_saved["status"] == "partial_failure"
        assert "stub_jobs_1" in cp_saved["completed_sources"] and "stub_failing_3" in cp_saved["failed_sources"]

        # Recover failing source and resume: stub_jobs_1 & stub_signals_2 must be resumed_skipped, stub_failing_3 runs!
        rec_src.fail_mode = False
        res_p2 = await run_career_intelligence_ingestion(
            db=cp_db,
            trigger="worker:all",
            source_filter=None,
            sources_override=[StubHealthyJobsSource(), StubHealthySignalsAndResourcesSource(), rec_src],
            resume=True,
            checkpoint_key="test_resume_cp",
        )
        assert res_p2["status"] == "completed"
        statuses_by_id = {s["source_id"]: s["status"] for s in res_p2["sources_attempted"]}
        assert statuses_by_id["stub_jobs_1"] == "resumed_skipped"
        assert statuses_by_id["stub_signals_2"] == "resumed_skipped"
        assert statuses_by_id["stub_failing_3"] == "success"
        assert len(cp_db.career_opportunities.docs) == 4  # zero duplicates on resume
        cp_cleared = await cp_db.cie_checkpoints.find_one({"checkpoint_id": "test_resume_cp"})
        assert cp_cleared["status"] == "completed" and cp_cleared["completed_sources"] == []

        record("Bulk upserts batching & resumable source checkpoint recovery")
    except Exception as e:
        import traceback
        traceback.print_exc()
        record("Bulk upserts batching & resumable source checkpoint recovery", repr(e))

    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app), base_url="http://test") as client:
        try:
            r_ov = await client.get("/api/intelligence/overview")
            assert r_ov.status_code == 200
            ov = r_ov.json()
            assert ov["available"] is True
            # j2 (Bengaluru) and j3 (Pune) are India-eligible; j1 is bare "Remote" (unverified); j5 expired
            assert ov["summary"]["active_opportunities_count"] == 2
            assert ov["geographic_summary"]["pune"] == 1
            assert ov["geographic_summary"]["bengaluru"] == 1
            assert len(ov["top_trending_skills"]) >= 1

            r_ts = await client.get("/api/intelligence/trending-skills?page=1&limit=2&search=py")
            assert r_ts.status_code == 200
            assert len(r_ts.json()["items"]) == 1
            assert r_ts.json()["items"][0]["skill_name"] == "Python"

            # Skill detail works by slug AND numeric catalog id
            r_sd_slug = await client.get("/api/intelligence/skills/python")
            r_sd_id = await client.get("/api/intelligence/skills/2")
            assert r_sd_slug.status_code == 200 and r_sd_id.status_code == 200
            assert r_sd_slug.json()["skill_name"] == "Python"
            assert len(r_sd_slug.json()["trend_history"]) == 2  # yesterday + today

            # Opportunities endpoint defaults to Pune ONLY (+ eligible India-wide remote), never mixing Bengaluru/Mumbai/Hyderabad
            r_opps = await client.get("/api/intelligence/opportunities?skill=Python")
            assert r_opps.status_code == 200
            opps_data = r_opps.json()
            assert opps_data["location_filter"] == "pune"
            assert opps_data["total"] == 1
            assert opps_data["items"][0]["city"] == "Pune"
            assert all(o["expiration_status"] != "expired" and o["india_eligible"] is True for o in opps_data["items"])

            # Explicit secondary city & legacy/unverified filters do not cross-mix cities
            r_pune = await client.get("/api/intelligence/opportunities?location_filter=pune")
            assert r_pune.status_code == 200 and r_pune.json()["total"] == 1
            r_mum = await client.get("/api/intelligence/opportunities?location_filter=mumbai")
            assert r_mum.status_code == 200 and r_mum.json()["total"] == 0
            r_blr = await client.get("/api/intelligence/opportunities?location_filter=bengaluru")
            assert r_blr.status_code == 200 and r_blr.json()["total"] == 1
            assert r_blr.json()["items"][0]["city"] == "Bengaluru"
            r_hyd = await client.get("/api/intelligence/opportunities?location_filter=hyderabad")
            assert r_hyd.status_code == 200 and r_hyd.json()["total"] == 0
            r_all_in = await client.get("/api/intelligence/opportunities?location_filter=all_india")
            assert r_all_in.status_code == 200 and r_all_in.json()["total"] == 2
            r_unv = await client.get("/api/intelligence/opportunities?location_filter=include_unverified")
            assert r_unv.status_code == 200 and r_unv.json()["total"] == 3

            # Resources & Sources status (no credentials leaked)
            r_res = await client.get("/api/intelligence/resources?free_only=true")
            assert r_res.status_code == 200 and r_res.json()["total"] == 1
            r_src = await client.get("/api/intelligence/sources/status")
            assert r_src.status_code == 200
            assert "TEST_JWT_SECRET" not in r_src.text

            # Drishtikon includes genuine 2-day history
            r_dris = await client.get("/api/drishtikon/insights?days=30")
            assert r_dris.status_code == 200
            dris = r_dris.json()
            assert dris["cie_analytics"]["history"]["has_sufficient_history"] is True
            assert dris["cie_analytics"]["history"]["measurement_dates_count"] == 2

            record("CIE public APIs, pagination, filtering, skill detail & Drishtikon genuine history")
        except Exception as e:
            import traceback
            traceback.print_exc()
            record("CIE public APIs, pagination, filtering, skill detail & Drishtikon genuine history", repr(e))

        try:
            # Guest/unauth cannot hit admin CIE endpoints or cron without secret
            assert (await client.post("/api/admin/intelligence/refresh")).status_code == 401
            assert (await client.get("/api/admin/intelligence/status")).status_code == 401
            assert (await client.post("/api/cron/intelligence")).status_code == 401
            assert (await client.post("/api/cron/intelligence", headers={"Authorization": "Bearer wrong"})).status_code == 401

            r_guest = await client.post("/api/auth/guest")
            g_csrf = r_guest.json()["csrf_token"]
            g_jwt = client.cookies.get("sankalp_token")
            assert (await client.post("/api/admin/intelligence/refresh", headers={"X-CSRF-Token": g_csrf})).status_code == 401
            assert (await client.post("/api/admin/intelligence/refresh", headers={"Authorization": f"Bearer {g_jwt}"})).status_code == 403

            # Margadarshak & Samarthya integrate with live CIE signals in guest/user session
            r_marg = await client.post(
                "/api/margadarshak/recommend",
                json={
                    "marks_10th": 88,
                    "marks_12th": 84,
                    "gpa": 8.4,
                    "backlogs": 0,
                    "domain": "Data Science",
                    "budget": 50000,
                    "skills": ["Python", "PostgreSQL"],
                },
                headers={"X-CSRF-Token": g_csrf},
            )
            assert r_marg.status_code == 200
            mdata = r_marg.json()
            assert mdata["market_intelligence_available"] is True
            top_rec = mdata["recommendations"][0]
            assert "explanation" in top_rec and "market_demand" in top_rec
            assert "SQL" in top_rec["explanation"]["possessed_skills"]  # PostgreSQL normalized to SQL!

            r_sam = await client.post(
                "/api/samarthya/match",
                json=["Python", "PostgreSQL"],
                headers={"X-CSRF-Token": g_csrf},
            )
            assert r_sam.status_code == 200
            sdata = r_sam.json()
            top_sam = sdata["matches"][0]
            assert top_sam["match_percentage"] == 40.0  # 2/5 skills matched explainably (PostgreSQL -> SQL)
            assert "SQL" in top_sam["matching_skills"] and "Python" in top_sam["matching_skills"]
            assert len(top_sam["priority_gaps"]) == 3

            # Admin auth can inspect CIE status
            client.cookies.clear()
            r_adm = await client.post("/api/admin/login", json={"email": TEST_ADMIN_EMAIL, "password": TEST_ADMIN_PW})
            assert r_adm.status_code == 200
            r_astat = await client.get("/api/admin/intelligence/status")
            assert r_astat.status_code == 200
            assert r_astat.json()["counts"]["active_opportunities"] == 3
            assert len(r_astat.json()["failed_sources"]) == 1

            record("Auth protection (admin/guest/cron), Margadarshak & Samarthya CIE integration")
        except Exception as e:
            import traceback
            traceback.print_exc()
            record("Auth protection (admin/guest/cron), Margadarshak & Samarthya CIE integration", repr(e))

    # 5. Unreachable / Failing Database Graceful Degradation
    try:
        class FailingCollection:
            def find(self, *a, **kw):
                raise RuntimeError("Simulated ServerSelectionTimeoutError")
            async def find_one(self, *a, **kw):
                raise RuntimeError("Simulated ServerSelectionTimeoutError")

        class FailingDB:
            def __getattr__(self, name):
                return FailingCollection()

        server.db = FailingDB()
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app), base_url="http://test") as fcli:
            for ep in [
                "/api/intelligence/health",
                "/api/intelligence/overview",
                "/api/intelligence/trending-skills",
                "/api/intelligence/skills/python",
                "/api/intelligence/roles",
                "/api/intelligence/opportunities",
                "/api/intelligence/resources",
                "/api/intelligence/trends/history",
                "/api/intelligence/sources/status",
            ]:
                resp = await fcli.get(ep)
                assert resp.status_code == 200, f"{ep} returned {resp.status_code} on failing DB"
        record("Unreachable DB graceful 200 fallback across all public CIE endpoints")
    except Exception as e:
        record("Unreachable DB graceful 200 fallback across all public CIE endpoints", repr(e))

    print("\n" + "=" * 75)
    print(f"CIE TEST RESULTS: {passed} PASSED, {failed} FAILED")
    print("=" * 75)
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(run_cie_tests()))
