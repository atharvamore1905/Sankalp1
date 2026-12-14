from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone
import uuid

def utc_now() -> datetime:
    return datetime.now(timezone.utc)

# ----------------- Core Catalog Models -----------------

class JobModel(BaseModel):
    job_id: int
    job_title: str
    city: List[str] = Field(default_factory=list)
    category: str
    avg_salary: int
    skills_required: List[str] = Field(default_factory=list)
    entry_requirements: Optional[str] = None
    career_path_summary: Optional[str] = None
    top_companies: List[str] = Field(default_factory=list)
    demand_level: str = "Medium"  # High, Medium, Low-Medium, Low
    duration_to_employable: Optional[str] = None
    image_url: Optional[str] = None
    status: str = "published"  # published, draft, pending_review, archived
    source: str = "curated_catalog"
    confidence_score: float = 1.0
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)


class SkillModel(BaseModel):
    skill_id: int
    skill_name: str
    category: str
    difficulty_level: str = "Intermediate"  # Beginner, Intermediate, Advanced
    relevant_roles: List[str] = Field(default_factory=list)
    certification_available: bool = False
    description: Optional[str] = None
    avg_learning_duration: Optional[str] = None
    tools_related: List[str] = Field(default_factory=list)
    source_links: List[str] = Field(default_factory=list)
    status: str = "published"  # published, draft, pending_review, archived
    source: str = "curated_catalog"
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)


class CourseModel(BaseModel):
    course_id: int
    course_name: str
    type: str  # Certificate, Certification, UG, PG
    institution: str
    mode: str = "Online"  # Online, Offline, Online/Exam
    duration: Optional[str] = None
    fees: Optional[float] = 0.0
    skills_covered: List[str] = Field(default_factory=list)
    career_roles: List[str] = Field(default_factory=list)
    city: Optional[str] = None
    link: Optional[str] = None
    rating: Optional[float] = 4.0
    description: Optional[str] = None
    status: str = "published"  # published, draft, pending_review, archived
    source: str = "curated_catalog"
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)


class CollegeModel(BaseModel):
    college_id: int
    college_name: str
    institution: str
    degree_type: str  # UG, PG, Diploma
    program_name: str
    mode: str = "Offline"
    duration: Optional[str] = None
    annual_fees: Optional[float] = 0.0
    city: Optional[str] = "All"
    skills_covered: List[str] = Field(default_factory=list)
    relevant_roles: List[str] = Field(default_factory=list)
    rating: Optional[float] = 4.0
    description: Optional[str] = None
    status: str = "published"
    source: str = "curated_catalog"
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)


class InterestMappingModel(BaseModel):
    domain: str
    mapped_roles: List[str] = Field(default_factory=list)
    category_keywords: List[str] = Field(default_factory=list)
    status: str = "published"
    updated_at: datetime = Field(default_factory=utc_now)


# ----------------- Market Insights & Analytics -----------------

class MarketInsightsModel(BaseModel):
    insight_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    trending_domains: List[Dict[str, Any]] = Field(default_factory=list)
    salary_insights: Dict[str, Any] = Field(default_factory=dict)
    high_demand_count: int = 0
    top_emerging_skills: List[Dict[str, Any]] = Field(default_factory=list)
    total_jobs_analyzed: int = 0
    generated_at: datetime = Field(default_factory=utc_now)
    source: str = "mongodb_aggregation"


# ----------------- Ingestion & Audit Pipeline Models -----------------

class DataSourceModel(BaseModel):
    source_id: str
    name: str
    type: str  # public_api, manual_upload, curated_feed
    refresh_frequency: str = "daily"  # manual, hourly, daily, weekly
    enabled: bool = True
    trust_level: float = 1.0  # 0.0 - 1.0
    auto_publish: bool = True
    last_sync_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=utc_now)


class SyncRunModel(BaseModel):
    run_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    source_id: str
    source_name: str
    status: str = "running"  # running, completed, failed, skipped
    fetched_count: int = 0
    created_count: int = 0
    updated_count: int = 0
    skipped_count: int = 0
    flagged_review_count: int = 0
    error_message: Optional[str] = None
    started_at: datetime = Field(default_factory=utc_now)
    completed_at: Optional[datetime] = None


class AuditLogModel(BaseModel):
    audit_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    action: str  # create, update, delete, status_change, ingest, rollback
    collection_name: str
    entity_id: str
    actor: str  # admin email or system:pipeline
    changes: Dict[str, Any] = Field(default_factory=dict)
    timestamp: datetime = Field(default_factory=utc_now)


# ----------------- Career Intelligence Engine (CIE) Models -----------------

class IntelligenceSourceModel(BaseModel):
    source_id: str
    source_name: str
    source_type: str  # job_market, skill_intelligence, learning_resource, emerging_tech
    source_url: str
    collection_method: str = "rest_json"  # rest_json, rss_xml, curated_seed
    source_status: str = "pending"  # healthy, degraded, failing, unconfigured, disabled, pending
    auth_required: bool = False
    env_var_names: List[str] = Field(default_factory=list)
    rate_limit_info: Optional[str] = None
    license_notes: Optional[str] = None
    refresh_frequency: str = "daily"  # 6h, 12h, daily, weekly
    enabled: bool = True
    last_successful_fetch: Optional[datetime] = None
    last_attempted_fetch: Optional[datetime] = None
    reliability_score: float = 0.85  # 0.0 - 1.0
    consecutive_failures: int = 0
    records_last_run: int = 0
    error_message: Optional[str] = None
    fields_available: List[str] = Field(default_factory=list)
    updated_at: datetime = Field(default_factory=utc_now)


class CareerSkillModel(BaseModel):
    skill_id: str  # normalized slug e.g. "python", "kubernetes"
    skill_name: str
    normalized_name: str
    category: str = "General Technology"
    description: Optional[str] = None
    related_skills: List[str] = Field(default_factory=list)
    aliases: List[str] = Field(default_factory=list)
    catalog_skill_id: Optional[int] = None
    source_ids: List[str] = Field(default_factory=list)
    first_detected: datetime = Field(default_factory=utc_now)
    last_updated: datetime = Field(default_factory=utc_now)


class CareerRoleModel(BaseModel):
    role_id: str  # normalized slug e.g. "data-analyst"
    role_name: str
    normalized_name: str
    category: str = "Technology"
    description: Optional[str] = None
    required_skills: List[str] = Field(default_factory=list)
    experience_level: str = "Entry-Mid"
    industry: str = "Technology"
    avg_salary: Optional[int] = None
    demand_level: str = "Medium"
    opportunity_count: int = 0
    catalog_job_id: Optional[int] = None
    source_ids: List[str] = Field(default_factory=list)
    last_updated: datetime = Field(default_factory=utc_now)


class SkillTrendModel(BaseModel):
    skill_id: str
    skill_name: str
    category: str = "General Technology"
    current_score: Optional[float] = None  # 0-100 only when sufficient evidence exists
    previous_score: Optional[float] = None
    growth_rate: Optional[float] = None  # percentage change vs previous window
    demand_signals: Dict[str, Any] = Field(default_factory=dict)
    confidence_score: float = 0.0  # 0.0 - 1.0
    confidence_level: str = "Insufficient evidence"  # High confidence, Moderate confidence, Low confidence, Insufficient evidence
    trend_status: str = "Insufficient data"  # Growing, Stable, Declining, Emerging, Insufficient data
    source_attribution: List[Dict[str, Any]] = Field(default_factory=list)
    calculation_date: str  # YYYY-MM-DD
    last_updated: datetime = Field(default_factory=utc_now)


class CareerOpportunityModel(BaseModel):
    opportunity_id: str
    title: str
    normalized_title: str
    organization: str
    location: str = "Remote"
    raw_location: Optional[str] = None
    city: Optional[str] = None
    primary_cities: List[str] = Field(default_factory=list)
    tracked_cities: List[str] = Field(default_factory=list)
    state: Optional[str] = None
    country: str = "Unknown"
    country_code: Optional[str] = None
    work_mode: str = "Unspecified"
    india_eligible: bool = False
    geo_tier: str = "unverified"
    geo_score: int = 0
    location_verified: bool = False
    job_type: str = "Full-time"
    required_skills: List[str] = Field(default_factory=list)
    experience_level: str = "Unspecified"
    industry: str = "Technology"
    salary_info: Optional[str] = None
    description_excerpt: Optional[str] = None
    source_id: str
    source_name: str
    original_url: str
    published_at: datetime
    collected_at: datetime = Field(default_factory=utc_now)
    expires_at: Optional[datetime] = None
    expiration_status: str = "active"  # active, expiring_soon, expired
    data_quality_score: float = 0.0
    dedupe_key: str


class LearningResourceModel(BaseModel):
    resource_id: str
    title: str
    provider: str
    skills_covered: List[str] = Field(default_factory=list)
    resource_type: str = "Course"  # Course, Certification, Learning Path, Documentation, Guide
    experience_level: Optional[str] = None
    duration: Optional[str] = None
    original_url: str
    cost_information: Optional[str] = None  # populated ONLY when verified from source
    is_free: Optional[bool] = None
    source_id: str
    source_name: str
    last_verified: datetime = Field(default_factory=utc_now)


class TrendHistoryModel(BaseModel):
    snapshot_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    entity_id: str
    entity_type: str  # skill, role, industry, market_summary
    entity_name: str
    score: Optional[float] = None
    mention_count: int = 0
    measurement_date: str  # YYYY-MM-DD
    measured_at: datetime = Field(default_factory=utc_now)
    supporting_data: Dict[str, Any] = Field(default_factory=dict)
    confidence_score: float = 0.0
    confidence_level: str = "Insufficient evidence"
    trend_status: str = "Insufficient data"


class EmergingSignalModel(BaseModel):
    signal_id: str
    title: str
    signal_type: str  # rising_skill, new_role, declining_skill, emerging_tech, market_shift
    summary: str
    related_skills: List[str] = Field(default_factory=list)
    evidence: Dict[str, Any] = Field(default_factory=dict)
    source_id: str
    source_name: str
    original_url: Optional[str] = None
    detected_at: datetime = Field(default_factory=utc_now)


class IngestionRunModel(BaseModel):
    run_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    trigger: str = "manual"  # scheduled, manual, startup
    actor: str = "system:cie"
    started_at: datetime = Field(default_factory=utc_now)
    completed_at: Optional[datetime] = None
    status: str = "running"  # running, completed, partial_success, failed, skipped
    sources_attempted: List[Dict[str, Any]] = Field(default_factory=list)
    records_collected: int = 0
    records_added: int = 0
    records_updated: int = 0
    records_rejected: int = 0
    rejected_samples: List[Dict[str, Any]] = Field(default_factory=list)
    errors: List[Dict[str, Any]] = Field(default_factory=list)
    trend_calculation_status: str = "pending"
    duration_ms: Optional[int] = None
