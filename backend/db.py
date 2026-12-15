import os
import json
import logging
import time
from pathlib import Path
from typing import Dict, Any, List, Optional
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
try:
    import certifi
except ImportError:
    certifi = None

logger = logging.getLogger("sankalp.db")
ROOT_DIR = Path(__file__).parent

# ----------------- In-Memory Cache with TTL -----------------

class CacheManager:
    def __init__(self, default_ttl_seconds: int = 300):
        self._cache: Dict[str, Any] = {}
        self._expiry: Dict[str, float] = {}
        self.default_ttl = default_ttl_seconds

    def get(self, key: str) -> Optional[Any]:
        now = time.time()
        if key in self._cache:
            if now < self._expiry.get(key, 0):
                return self._cache[key]
            else:
                self.delete(key)
        return None

    def set(self, key: str, value: Any, ttl_seconds: Optional[int] = None):
        ttl = ttl_seconds if ttl_seconds is not None else self.default_ttl
        self._cache[key] = value
        self._expiry[key] = time.time() + ttl

    def delete(self, key: str):
        self._cache.pop(key, None)
        self._expiry.pop(key, None)

    def invalidate(self, prefix: Optional[str] = None):
        if prefix is None:
            self._cache.clear()
            self._expiry.clear()
            logger.info("Global cache cleared.")
        else:
            keys_to_delete = [k for k in self._cache.keys() if k.startswith(prefix)]
            for k in keys_to_delete:
                self.delete(k)
            logger.info(f"Invalidated cache keys matching prefix '{prefix}': {len(keys_to_delete)} removed.")

# Global cache instance
cache = CacheManager(default_ttl_seconds=300)


# ----------------- MongoDB Client & Accessors -----------------

_client: Optional[AsyncIOMotorClient] = None
_db: Optional[AsyncIOMotorDatabase] = None

def get_mongo_client() -> Optional[AsyncIOMotorClient]:
    global _client
    if _client is not None:
        return _client

    mongo_url = os.environ.get('MONGO_URL')
    if mongo_url:
        try:
            client_kwargs: Dict[str, Any] = {
                "serverSelectionTimeoutMS": 8000,
                "connectTimeoutMS": 8000,
                "socketTimeoutMS": 30000,
                "maxIdleTimeMS": 45000,
                "maxPoolSize": 10,
            }
            if certifi is not None and ("mongodb+srv://" in mongo_url or "tls=true" in mongo_url.lower() or "ssl=true" in mongo_url.lower()):
                client_kwargs["tlsCAFile"] = certifi.where()
            _client = AsyncIOMotorClient(mongo_url, **client_kwargs)
            return _client
        except Exception as e:
            logger.error(f"Failed to initialize MongoDB Atlas client: {type(e).__name__}")
            return None
    elif os.environ.get('LOCAL_DEV') == 'true':
        try:
            _client = AsyncIOMotorClient(
                'mongodb://localhost:27017',
                serverSelectionTimeoutMS=2000,
                connectTimeoutMS=2000,
                socketTimeoutMS=10000,
                maxPoolSize=10
            )
            return _client
        except Exception as e:
            logger.error(f"Failed to initialize local MongoDB client: {type(e).__name__}")
            return None
    return None

def get_db() -> Optional[AsyncIOMotorDatabase]:
    global _db
    if _db is not None:
        return _db

    client = get_mongo_client()
    if client is not None:
        db_name = os.environ.get('DB_NAME', 'sankalp')
        _db = client[db_name]
        return _db
    return None

async def init_db_indexes(database: AsyncIOMotorDatabase):
    """Safely initialize essential indexes for query performance and data integrity."""
    if database is None:
        return
    try:
        # Jobs collection indexes
        await database.jobs.create_index("job_id", unique=True)
        await database.jobs.create_index("status")
        await database.jobs.create_index("category")
        await database.jobs.create_index("demand_level")

        # Skills collection indexes
        await database.skills.create_index("skill_id", unique=True)
        await database.skills.create_index("skill_name")
        await database.skills.create_index("status")
        await database.skills.create_index("category")

        # Courses collection indexes
        await database.courses.create_index("course_id", unique=True)
        await database.courses.create_index("status")
        await database.courses.create_index("type")

        # Colleges collection indexes
        await database.colleges.create_index("college_id", unique=True)
        await database.colleges.create_index("status")

        # Interest mappings indexes
        await database.interest_mappings.create_index("domain", unique=True)

        # Ingestion & Audit indexes
        await database.sync_runs.create_index("run_id", unique=True)
        await database.sync_runs.create_index("started_at")
        await database.audit_logs.create_index("timestamp")
        await database.audit_logs.create_index([("collection_name", 1), ("entity_id", 1)])

        # Career Intelligence Engine (CIE) indexes
        await database.intelligence_sources.create_index("source_id", unique=True)
        await database.intelligence_sources.create_index("source_status")

        await database.career_skills.create_index("skill_id", unique=True)
        await database.career_skills.create_index("normalized_name")
        await database.career_skills.create_index("category")

        await database.career_roles.create_index("role_id", unique=True)
        await database.career_roles.create_index("normalized_name")
        await database.career_roles.create_index("industry")

        await database.skill_trends.create_index("skill_id", unique=True)
        await database.skill_trends.create_index([("current_score", -1), ("confidence_score", -1)])
        await database.skill_trends.create_index("trend_status")

        await database.career_opportunities.create_index("opportunity_id", unique=True)
        await database.career_opportunities.create_index("dedupe_key")
        await database.career_opportunities.create_index([("expiration_status", 1), ("published_at", -1)])
        await database.career_opportunities.create_index([("india_eligible", 1), ("geo_score", -1), ("published_at", -1)])
        await database.career_opportunities.create_index("geo_tier")
        await database.career_opportunities.create_index("city")
        await database.career_opportunities.create_index("required_skills")
        await database.career_opportunities.create_index("industry")

        await database.learning_resources.create_index("resource_id", unique=True)
        await database.learning_resources.create_index("skills_covered")
        await database.learning_resources.create_index("source_id")

        await database.trend_history.create_index(
            [("entity_type", 1), ("entity_id", 1), ("measurement_date", 1)],
            unique=True
        )
        await database.trend_history.create_index([("measurement_date", -1)])

        await database.emerging_signals.create_index("signal_id", unique=True)
        await database.emerging_signals.create_index([("detected_at", -1)])

        await database.ingestion_runs.create_index("run_id", unique=True)
        await database.ingestion_runs.create_index([("started_at", -1)])
        await database.cie_checkpoints.create_index("checkpoint_id", unique=True)

        logger.info("Successfully initialized MongoDB indexes.")
    except Exception as e:
        logger.warning(f"Could not create database indexes (non-fatal): {type(e).__name__}")


# ----------------- Fallback JSON Loaders -----------------

def load_seed_json(filename: str) -> Any:
    file_path = ROOT_DIR / filename
    if file_path.exists():
        with open(file_path, "r", encoding="utf-8") as f:
            return json.load(f)
    return []

# ----------------- Database Catalog Query Helpers -----------------

async def fetch_jobs_from_db(include_unpublished: bool = False) -> List[Dict[str, Any]]:
    cached = cache.get("jobs_published" if not include_unpublished else "jobs_all")
    if cached is not None:
        return cached

    db = get_db()
    if db is not None:
        try:
            query = {} if include_unpublished else {"status": "published"}
            cursor = db.jobs.find(query, {"_id": 0}).sort("job_id", 1)
            jobs = await cursor.to_list(1000)
            if jobs:
                cache_key = "jobs_all" if include_unpublished else "jobs_published"
                cache.set(cache_key, jobs, 300)
                return jobs
        except Exception as e:
            logger.warning(f"Error fetching jobs from MongoDB, using fallback: {type(e).__name__}")

    # Fallback to seed JSON
    jobs = load_seed_json("data_jobs.json")
    return jobs

async def fetch_skills_from_db(include_unpublished: bool = False) -> List[Dict[str, Any]]:
    cached = cache.get("skills_published" if not include_unpublished else "skills_all")
    if cached is not None:
        return cached

    db = get_db()
    if db is not None:
        try:
            query = {} if include_unpublished else {"status": "published"}
            cursor = db.skills.find(query, {"_id": 0}).sort("skill_id", 1)
            skills = await cursor.to_list(1000)
            if skills:
                cache_key = "skills_all" if include_unpublished else "skills_published"
                cache.set(cache_key, skills, 300)
                return skills
        except Exception as e:
            logger.warning(f"Error fetching skills from MongoDB, using fallback: {type(e).__name__}")

    # Fallback to seed JSON
    skills = load_seed_json("data_skills.json")
    return skills

async def fetch_courses_from_db(include_unpublished: bool = False) -> List[Dict[str, Any]]:
    cached = cache.get("courses_published" if not include_unpublished else "courses_all")
    if cached is not None:
        return cached

    db = get_db()
    if db is not None:
        try:
            query = {} if include_unpublished else {"status": "published"}
            cursor = db.courses.find(query, {"_id": 0}).sort("course_id", 1)
            courses = await cursor.to_list(1000)
            if courses:
                cache_key = "courses_all" if include_unpublished else "courses_published"
                cache.set(cache_key, courses, 300)
                return courses
        except Exception as e:
            logger.warning(f"Error fetching courses from MongoDB, using fallback: {type(e).__name__}")

    # Fallback to seed JSON
    courses = load_seed_json("data_courses.json")
    return courses

async def fetch_colleges_from_db(include_unpublished: bool = False) -> List[Dict[str, Any]]:
    cached = cache.get("colleges_published" if not include_unpublished else "colleges_all")
    if cached is not None:
        return cached

    db = get_db()
    if db is not None:
        try:
            query = {} if include_unpublished else {"status": "published"}
            cursor = db.colleges.find(query, {"_id": 0}).sort("college_id", 1)
            colleges = await cursor.to_list(1000)
            if colleges:
                cache_key = "colleges_all" if include_unpublished else "colleges_published"
                cache.set(cache_key, colleges, 300)
                return colleges
        except Exception as e:
            logger.warning(f"Error fetching colleges from MongoDB, using fallback: {type(e).__name__}")

    # If colleges collection not populated yet, derive from courses with type UG/PG
    all_courses = await fetch_courses_from_db(include_unpublished)
    colleges = [c for c in all_courses if c.get('type') in ['UG', 'PG', 'Degree']]
    return colleges

async def fetch_interest_mappings_from_db() -> Dict[str, List[str]]:
    cached = cache.get("interest_mappings")
    if cached is not None:
        return cached

    db = get_db()
    if db is not None:
        try:
            cursor = db.interest_mappings.find({"status": "published"}, {"_id": 0})
            docs = await cursor.to_list(100)
            if docs:
                mappings = {doc["domain"]: doc.get("mapped_roles", []) for doc in docs}
                cache.set("interest_mappings", mappings, 300)
                return mappings
        except Exception as e:
            logger.warning(f"Error fetching interest mappings from MongoDB, using fallback: {type(e).__name__}")

    # Fallback to seed JSON
    mappings = load_seed_json("data_interest_matrix.json")
    return mappings if isinstance(mappings, dict) else {}


# ----------------- Career Intelligence Engine (CIE) Query Helpers -----------------

async def fetch_intelligence_sources_from_db(database: Optional[AsyncIOMotorDatabase] = None) -> List[Dict[str, Any]]:
    db = database if database is not None else get_db()
    if db is None:
        return []
    cached = cache.get("cie_sources")
    if cached is not None and database is None:
        return cached
    try:
        docs = await db.intelligence_sources.find({}, {"_id": 0}).sort("source_id", 1).to_list(100)
        if database is None and docs:
            cache.set("cie_sources", docs, 120)
        return docs
    except Exception as e:
        logger.warning(f"Error fetching intelligence_sources: {type(e).__name__}")
        return []


async def fetch_skill_trends_from_db(database: Optional[AsyncIOMotorDatabase] = None) -> List[Dict[str, Any]]:
    db = database if database is not None else get_db()
    if db is None:
        return []
    cached = cache.get("cie_skill_trends")
    if cached is not None and database is None:
        return cached
    try:
        docs = await db.skill_trends.find({}, {"_id": 0}).sort("current_score", -1).to_list(500)
        if database is None and docs:
            cache.set("cie_skill_trends", docs, 180)
        return docs
    except Exception as e:
        logger.warning(f"Error fetching skill_trends: {type(e).__name__}")
        return []


async def fetch_career_skills_from_db(database: Optional[AsyncIOMotorDatabase] = None) -> List[Dict[str, Any]]:
    db = database if database is not None else get_db()
    if db is None:
        return []
    cached = cache.get("cie_career_skills")
    if cached is not None and database is None:
        return cached
    try:
        docs = await db.career_skills.find({}, {"_id": 0}).sort("skill_name", 1).to_list(500)
        if database is None and docs:
            cache.set("cie_career_skills", docs, 180)
        return docs
    except Exception as e:
        logger.warning(f"Error fetching career_skills: {type(e).__name__}")
        return []


async def fetch_career_roles_from_db(database: Optional[AsyncIOMotorDatabase] = None) -> List[Dict[str, Any]]:
    db = database if database is not None else get_db()
    if db is None:
        return []
    cached = cache.get("cie_career_roles")
    if cached is not None and database is None:
        return cached
    try:
        docs = await db.career_roles.find({}, {"_id": 0}).sort("opportunity_count", -1).to_list(300)
        if database is None and docs:
            cache.set("cie_career_roles", docs, 180)
        return docs
    except Exception as e:
        logger.warning(f"Error fetching career_roles: {type(e).__name__}")
        return []


async def fetch_career_opportunities_from_db(
    database: Optional[AsyncIOMotorDatabase] = None,
    include_expired: bool = False,
    limit: int = 500
) -> List[Dict[str, Any]]:
    db = database if database is not None else get_db()
    if db is None:
        return []
    cache_key = "cie_opportunities_all" if include_expired else "cie_opportunities_active"
    cached = cache.get(cache_key)
    if cached is not None and database is None:
        return cached[:limit]
    try:
        query = {} if include_expired else {"expiration_status": {"$ne": "expired"}}
        docs = await db.career_opportunities.find(query, {"_id": 0}).sort("published_at", -1).to_list(limit)
        if database is None and docs:
            cache.set(cache_key, docs, 180)
        return docs
    except Exception as e:
        logger.warning(f"Error fetching career_opportunities: {type(e).__name__}")
        return []


async def fetch_learning_resources_from_db(
    database: Optional[AsyncIOMotorDatabase] = None,
    limit: int = 500
) -> List[Dict[str, Any]]:
    db = database if database is not None else get_db()
    if db is None:
        return []
    cached = cache.get("cie_learning_resources")
    if cached is not None and database is None:
        return cached[:limit]
    try:
        docs = await db.learning_resources.find({}, {"_id": 0}).sort("last_verified", -1).to_list(limit)
        if database is None and docs:
            cache.set("cie_learning_resources", docs, 300)
        return docs
    except Exception as e:
        logger.warning(f"Error fetching learning_resources: {type(e).__name__}")
        return []


async def fetch_trend_history_from_db(
    database: Optional[AsyncIOMotorDatabase] = None,
    entity_type: Optional[str] = None,
    entity_id: Optional[str] = None,
    days: int = 90
) -> List[Dict[str, Any]]:
    db = database if database is not None else get_db()
    if db is None:
        return []
    try:
        query: Dict[str, Any] = {}
        if entity_type:
            query["entity_type"] = entity_type
        if entity_id:
            query["entity_id"] = entity_id
        docs = await db.trend_history.find(query, {"_id": 0}).sort("measurement_date", 1).to_list(2000)
        return docs
    except Exception as e:
        logger.warning(f"Error fetching trend_history: {type(e).__name__}")
        return []


async def fetch_emerging_signals_from_db(
    database: Optional[AsyncIOMotorDatabase] = None,
    limit: int = 50
) -> List[Dict[str, Any]]:
    db = database if database is not None else get_db()
    if db is None:
        return []
    cached = cache.get("cie_emerging_signals")
    if cached is not None and database is None:
        return cached[:limit]
    try:
        docs = await db.emerging_signals.find({}, {"_id": 0}).sort("detected_at", -1).to_list(limit)
        if database is None and docs:
            cache.set("cie_emerging_signals", docs, 180)
        return docs
    except Exception as e:
        logger.warning(f"Error fetching emerging_signals: {type(e).__name__}")
        return []


async def fetch_ingestion_runs_from_db(
    database: Optional[AsyncIOMotorDatabase] = None,
    limit: int = 20
) -> List[Dict[str, Any]]:
    db = database if database is not None else get_db()
    if db is None:
        return []
    try:
        docs = await db.ingestion_runs.find({}, {"_id": 0}).sort("started_at", -1).to_list(limit)
        return docs
    except Exception as e:
        logger.warning(f"Error fetching ingestion_runs: {type(e).__name__}")
        return []
