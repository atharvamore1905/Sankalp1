"""
Career Intelligence Engine (CIE) Orchestrator & Query Layer.

Coordinates:
- Distributed + in-process locking (idempotent, duplicate-run safe)
- Multi-source collection with partial failure isolation
- Normalization, validation, deduplication, and expiration sweeps
- Trend scoring, historical snapshots, and cache invalidation
- Freshness & stale-data detection
- Distribution to Jigyasa, Drishtikon, Margadarshak, Samarthya, and Admin
"""

import asyncio
import logging
import os
import time
import uuid
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List, Optional

import httpx

from db import (
    get_db,
    cache,
    fetch_jobs_from_db,
    fetch_skills_from_db,
    fetch_courses_from_db,
)
from models import utc_now
from cie.normalization import (
    validate_and_normalize_opportunity,
    validate_and_normalize_learning_resource,
    compute_expiration_status,
    parse_verified_date,
    normalize_skill_name,
    SKILL_ONTOLOGY,
)
from cie.sources import get_registered_sources, BaseIntelligenceSource, SourceFetchResult
from cie.scoring_engine import recalculate_trends_and_history
from cie.db_ops import bulk_write_ops
from cie.geo import (
    classify_location,
    compute_opportunity_rank_score,
    matches_city,
    is_india_wide_remote,
    is_pune_default_eligible,
)

logger = logging.getLogger("sankalp.cie.engine")


def ensure_opp_geo(opp: Dict[str, Any]) -> Dict[str, Any]:
    """Ensure opportunity document has normalized geo metadata without losing raw location."""
    if (
        "geo_tier" in opp
        and "india_eligible" in opp
        and "geo_score" in opp
        and "tracked_cities" in opp
    ):
        return opp
    geo = classify_location(
        raw_location=opp.get("raw_location") or opp.get("location"),
        raw_country=opp.get("country"),
        workplace_type=opp.get("work_mode") if opp.get("work_mode") in ("Onsite", "Hybrid", "Remote") else None,
        title=opp.get("title"),
        description=opp.get("description_excerpt"),
    )
    return {**opp, **geo}


def compute_geographic_summary(opps: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Compute counts across Pune (primary), Mumbai, Bengaluru, Hyderabad, India markets, and excluded listings."""
    counts = {
        "pune": 0,
        "mumbai": 0,
        "bengaluru": 0,
        "hyderabad": 0,
        "maharashtra_other": 0,
        "india_other": 0,
        "remote_india": 0,
        "eligible_remote": 0,
        "pune_default_total": 0,
        "tier_1_total": 0,
        "india_eligible_total": 0,
        "excluded_international": 0,
        "excluded_unverified": 0,
    }
    for raw_o in opps:
        o = ensure_opp_geo(raw_o)
        tier = o.get("geo_tier", "unverified")
        if matches_city(o, "Pune"):
            counts["pune"] += 1
        if matches_city(o, "Mumbai"):
            counts["mumbai"] += 1
        if matches_city(o, "Bengaluru"):
            counts["bengaluru"] += 1
        if matches_city(o, "Hyderabad"):
            counts["hyderabad"] += 1
        if is_india_wide_remote(o):
            counts["eligible_remote"] += 1
        if is_pune_default_eligible(o):
            counts["pune_default_total"] += 1

        if o.get("india_eligible"):
            counts["india_eligible_total"] += 1
            if tier == "tier_1_primary":
                counts["tier_1_total"] += 1
            elif tier == "tier_2_maharashtra":
                counts["maharashtra_other"] += 1
            elif tier == "tier_2_india":
                counts["india_other"] += 1
            elif tier == "tier_3_india_remote":
                counts["remote_india"] += 1
        elif tier == "international":
            counts["excluded_international"] += 1
        else:
            counts["excluded_unverified"] += 1
    return counts

_cie_local_lock = asyncio.Lock()
LEASE_ID = "cie_ingestion_lease"
DEFAULT_LEASE_SECONDS = 900  # 15 min safe recovery window


async def _acquire_distributed_lease(db: Any, owner_id: str) -> bool:
    if db is None:
        return True
    now = utc_now()
    expires = now + timedelta(seconds=DEFAULT_LEASE_SECONDS)
    try:
        existing = await db.cie_locks.find_one({"lock_id": LEASE_ID})
        if existing:
            exp_dt = parse_verified_date(existing.get("expires_at"))
            # Check if existing lock is still active and owned by someone else
            if exp_dt and exp_dt > now and existing.get("owner_id") != owner_id:
                return False
        await db.cie_locks.update_one(
            {"lock_id": LEASE_ID},
            {
                "$set": {
                    "lock_id": LEASE_ID,
                    "owner_id": owner_id,
                    "acquired_at": now.isoformat(),
                    "expires_at": expires.isoformat(),
                }
            },
            upsert=True,
        )
        return True
    except Exception as exc:
        logger.warning(f"Lease check fallback ({type(exc).__name__})")
        return True


async def _release_distributed_lease(db: Any, owner_id: str) -> None:
    if db is None:
        return
    try:
        await db.cie_locks.delete_one({"lock_id": LEASE_ID, "owner_id": owner_id})
    except Exception:
        pass


async def sync_source_registry(db: Any, sources: Optional[List[BaseIntelligenceSource]] = None) -> Dict[str, Dict[str, Any]]:
    """Ensure all documented sources exist in intelligence_sources collection."""
    srcs = sources or get_registered_sources()
    existing_map: Dict[str, Dict[str, Any]] = {}
    if db is not None:
        existing_docs = await db.intelligence_sources.find({}, {"_id": 0}).to_list(100)
        existing_map = {d["source_id"]: d for d in existing_docs if "source_id" in d}

    result_map: Dict[str, Dict[str, Any]] = {}
    upsert_ops: List[Dict[str, Any]] = []
    now_iso = utc_now().isoformat()
    for src in srcs:
        m = src.metadata
        prev = existing_map.get(m.source_id, {})
        configured = src.is_configured()
        status = prev.get("source_status") or ("pending" if configured else "unconfigured")
        if not configured:
            status = "unconfigured"

        doc = {
            "source_id": m.source_id,
            "source_name": m.source_name,
            "source_type": m.source_type,
            "source_url": m.source_url,
            "collection_method": m.collection_method,
            "auth_required": m.auth_required,
            "env_var_names": m.env_var_names,
            "rate_limit_info": m.rate_limit_info,
            "license_notes": m.license_notes,
            "refresh_frequency": m.refresh_frequency,
            "fields_available": m.fields_available,
            "enabled": prev.get("enabled", True),
            "source_status": status,
            "last_successful_fetch": prev.get("last_successful_fetch"),
            "last_attempted_fetch": prev.get("last_attempted_fetch"),
            "reliability_score": prev.get("reliability_score", m.baseline_reliability),
            "consecutive_failures": prev.get("consecutive_failures", 0),
            "records_last_run": prev.get("records_last_run", 0),
            "error_message": prev.get("error_message"),
            "updated_at": now_iso,
        }
        result_map[m.source_id] = doc
        upsert_ops.append({
            "type": "upsert",
            "filter": {"source_id": m.source_id},
            "set": doc,
        })
    if db is not None and upsert_ops:
        await bulk_write_ops(db.intelligence_sources, upsert_ops)
    return result_map


async def _load_incomplete_checkpoint(db: Any, checkpoint_id: str, max_age_hours: int = 6) -> Optional[Dict[str, Any]]:
    if db is None or getattr(db, "cie_checkpoints", None) is None:
        return None
    try:
        cp = await db.cie_checkpoints.find_one({"checkpoint_id": checkpoint_id}, {"_id": 0})
        if not cp or cp.get("status") not in ("in_progress", "partial_failure"):
            return None
        started_dt = parse_verified_date(cp.get("started_at"))
        if not started_dt or (utc_now() - started_dt) > timedelta(hours=max_age_hours):
            return None
        return cp
    except Exception:
        return None


async def _save_checkpoint(db: Any, checkpoint_id: str, doc: Dict[str, Any]) -> None:
    if db is None or getattr(db, "cie_checkpoints", None) is None:
        return
    try:
        await db.cie_checkpoints.update_one(
            {"checkpoint_id": checkpoint_id},
            {"$set": {**doc, "checkpoint_id": checkpoint_id}},
            upsert=True,
        )
    except Exception:
        pass


async def run_career_intelligence_ingestion(
    db: Any = None,
    trigger: str = "manual",
    actor: str = "system:cie",
    source_filter: Optional[List[str]] = None,
    sources_override: Optional[List[BaseIntelligenceSource]] = None,
    resume: bool = False,
    checkpoint_key: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Execute an end-to-end idempotent CIE ingestion + trend scoring run.
    Safe against concurrent runs, partial source failures, and malformed records.
    Uses single-pass pre-loading + batched MongoDB bulk_write + per-source checkpoints.
    """
    database = db if db is not None else get_db()
    if database is None:
        return {
            "run_id": str(uuid.uuid4()),
            "status": "failed",
            "errors": [{"scope": "database", "error": "Database connection unavailable"}],
        }

    if _cie_local_lock.locked():
        return {
            "run_id": str(uuid.uuid4()),
            "status": "skipped",
            "errors": [{"scope": "concurrency", "error": "An ingestion run is already in progress"}],
        }

    async with _cie_local_lock:
        run_id = str(uuid.uuid4())
        started_at = utc_now()
        t0 = time.monotonic()

        lease_ok = await _acquire_distributed_lease(database, run_id)
        if not lease_ok:
            return {
                "run_id": run_id,
                "status": "skipped",
                "errors": [{"scope": "concurrency", "error": "Active ingestion lease held by another worker"}],
            }

        cp_id = checkpoint_key or ("cie_all" if not source_filter else f"cie_{trigger}")
        completed_checkpoint_sources: set = set()
        cp_skill_signals_by_source: Dict[str, List[Dict[str, Any]]] = {}
        if resume:
            prev_cp = await _load_incomplete_checkpoint(database, cp_id)
            if prev_cp:
                completed_checkpoint_sources = set(prev_cp.get("completed_sources") or [])
                if isinstance(prev_cp.get("skill_signals_by_source"), dict):
                    cp_skill_signals_by_source = prev_cp["skill_signals_by_source"]
                if completed_checkpoint_sources:
                    logger.info(
                        f"[CIE_CHECKPOINT] Resuming checkpoint={cp_id} from run={prev_cp.get('run_id')}; "
                        f"skipping already-persisted sources={sorted(completed_checkpoint_sources)}"
                    )

        run_doc: Dict[str, Any] = {
            "run_id": run_id,
            "trigger": trigger,
            "actor": actor,
            "started_at": started_at.isoformat(),
            "completed_at": None,
            "status": "running",
            "resumed": bool(completed_checkpoint_sources),
            "sources_attempted": [],
            "records_collected": 0,
            "records_added": 0,
            "records_updated": 0,
            "records_rejected": 0,
            "rejected_samples": [],
            "errors": [],
            "trend_calculation_status": "pending",
            "phase_timings": {},
            "duration_ms": None,
        }
        try:
            await database.ingestion_runs.insert_one(dict(run_doc))
        except Exception as e:
            logger.warning(f"Could not insert initial ingestion_run: {type(e).__name__}")

        await _save_checkpoint(
            database,
            cp_id,
            {
                "run_id": run_id,
                "status": "in_progress",
                "started_at": started_at.isoformat(),
                "completed_sources": sorted(completed_checkpoint_sources),
                "failed_sources": [],
                "updated_at": started_at.isoformat(),
            },
        )

        try:
            all_sources = sources_override if sources_override is not None else get_registered_sources()
            if source_filter:
                allowed = set(source_filter)
                all_sources = [s for s in all_sources if s.metadata.source_id in allowed]

            source_docs = await sync_source_registry(database, all_sources)

            # Bounded concurrent fetching across sources reusing one pooled HTTP client
            sem = asyncio.Semaphore(5)

            async def _fetch_one(src: BaseIntelligenceSource, client: httpx.AsyncClient) -> SourceFetchResult:
                sid = src.metadata.source_id
                src_doc = source_docs.get(sid, {})
                f_start_iso = utc_now().isoformat()
                if sid in completed_checkpoint_sources:
                    return SourceFetchResult(
                        source_id=sid,
                        source_name=src.metadata.source_name,
                        source_type=src.metadata.source_type,
                        status="resumed_skipped",
                        error_message="Already persisted in active checkpoint",
                        fetch_started_at=f_start_iso,
                        fetch_ended_at=f_start_iso,
                    )
                if not src_doc.get("enabled", True):
                    return SourceFetchResult(
                        source_id=sid,
                        source_name=src.metadata.source_name,
                        source_type=src.metadata.source_type,
                        status="disabled",
                        error_message="Source disabled by administrator",
                        fetch_started_at=f_start_iso,
                        fetch_ended_at=f_start_iso,
                    )
                async with sem:
                    s_t0 = time.monotonic()
                    f_start_iso = utc_now().isoformat()
                    try:
                        res = await asyncio.wait_for(src.collect(client), timeout=45.0)
                        res.fetch_started_at = res.fetch_started_at or f_start_iso
                        res.fetch_ended_at = res.fetch_ended_at or utc_now().isoformat()
                        if not res.latency_ms:
                            res.latency_ms = int((time.monotonic() - s_t0) * 1000)
                        return res
                    except Exception as exc:
                        return SourceFetchResult(
                            source_id=sid,
                            source_name=src.metadata.source_name,
                            source_type=src.metadata.source_type,
                            status="failed",
                            error_message=f"Collection error ({type(exc).__name__})",
                            latency_ms=int((time.monotonic() - s_t0) * 1000),
                            fetch_started_at=f_start_iso,
                            fetch_ended_at=utc_now().isoformat(),
                        )

            t_fetch_start = time.monotonic()
            http_limits = httpx.Limits(max_connections=25, max_keepalive_connections=12)
            http_timeout = httpx.Timeout(20.0, connect=8.0)

            # Preload existing DB IDs & sweep projection concurrently while fetching external APIs
            async def _fetch_all_sources():
                async with httpx.AsyncClient(limits=http_limits, timeout=http_timeout) as http_client:
                    return await asyncio.gather(*[_fetch_one(src, http_client) for src in all_sources])

            opp_proj = {
                "_id": 0,
                "opportunity_id": 1,
                "dedupe_key": 1,
                "published_at": 1,
                "expires_at": 1,
                "expiration_status": 1,
                "geo_tier": 1,
                "india_eligible": 1,
                "geo_score": 1,
                "tracked_cities": 1,
                "location": 1,
                "raw_location": 1,
                "country": 1,
                "work_mode": 1,
                "title": 1,
                "description_excerpt": 1,
            }

            fetch_results, existing_opps_list, existing_res_list, existing_sig_list = await asyncio.gather(
                _fetch_all_sources(),
                database.career_opportunities.find({}, opp_proj).to_list(3000),
                database.learning_resources.find({}, {"_id": 0, "resource_id": 1}).to_list(1500),
                database.emerging_signals.find({}, {"_id": 0, "signal_id": 1}).to_list(500),
            )
            fetch_phase_ms = int((time.monotonic() - t_fetch_start) * 1000)

            # In-memory lookup maps eliminate ~1,600 sequential find_one queries
            opp_by_id: Dict[str, str] = {}
            opp_by_dedupe: Dict[str, str] = {}
            for eopp in existing_opps_list:
                oid = eopp.get("opportunity_id")
                dk = eopp.get("dedupe_key")
                if oid:
                    opp_by_id[oid] = oid
                    if dk:
                        opp_by_dedupe[dk] = oid
            existing_res_ids = {r.get("resource_id") for r in existing_res_list if r.get("resource_id")}
            existing_sig_ids = {s.get("signal_id") for s in existing_sig_list if s.get("signal_id")}

            records_collected = 0
            records_added = 0
            records_updated = 0
            records_rejected = 0
            rejected_samples: List[Dict[str, Any]] = []
            errors: List[Dict[str, Any]] = []
            all_skill_signals: List[Dict[str, Any]] = []

            seen_opp_dedupe_keys = set()
            touched_opp_ids = set()
            active_by_oid: Dict[str, Dict[str, Any]] = {}
            source_reliability_map: Dict[str, float] = {}
            source_name_map: Dict[str, str] = {}
            sources_attempted: List[Dict[str, Any]] = []
            cp_completed_sources = set(completed_checkpoint_sources)
            cp_failed_sources: List[str] = []
            total_db_write_ms = 0

            now_iso = utc_now().isoformat()
            meta_by_id = {s.metadata.source_id: s.metadata for s in all_sources}
            t_proc_start = time.monotonic()

            for res in fetch_results:
                sid = res.source_id
                sname = res.source_name
                source_name_map[sid] = sname
                prev_doc = source_docs.get(sid, {})
                prev_rel = float(prev_doc.get("reliability_score", 0.9))
                prev_fail = int(prev_doc.get("consecutive_failures", 0))
                base_rel = meta_by_id[sid].baseline_reliability if sid in meta_by_id else 0.9

                src_raw = (
                    len(res.opportunities)
                    + len(res.skill_signals)
                    + len(res.learning_resources)
                    + len(res.emerging_signals)
                )
                src_norm = 0
                src_rej = 0
                src_rej_reasons: Dict[str, int] = {}
                src_added = 0
                src_updated = 0

                opp_ops: List[Dict[str, Any]] = []
                res_ops: List[Dict[str, Any]] = []
                sig_ops: List[Dict[str, Any]] = []
                src_status_patch: Dict[str, Any] = {}

                if res.status == "resumed_skipped":
                    source_reliability_map[sid] = prev_rel
                    saved_sigs = cp_skill_signals_by_source.get(sid) or []
                    if saved_sigs:
                        all_skill_signals.extend(saved_sigs)
                elif res.status == "unconfigured":
                    source_reliability_map[sid] = prev_rel
                    src_status_patch = {
                        "source_status": "unconfigured",
                        "error_message": res.error_message,
                        "updated_at": now_iso,
                    }
                elif res.status == "disabled":
                    source_reliability_map[sid] = prev_rel
                    src_status_patch = {"source_status": "disabled", "updated_at": now_iso}
                elif res.status == "failed":
                    new_fail = prev_fail + 1
                    new_rel = round(max(0.2, prev_rel - 0.15), 2)
                    new_status = "failing" if new_fail >= 3 else "degraded"
                    source_reliability_map[sid] = new_rel
                    errors.append({"source_id": sid, "error": res.error_message or "Unknown error"})
                    cp_failed_sources.append(sid)
                    src_status_patch = {
                        "source_status": new_status,
                        "last_attempted_fetch": now_iso,
                        "consecutive_failures": new_fail,
                        "reliability_score": new_rel,
                        "error_message": res.error_message,
                        "updated_at": now_iso,
                    }
                else:
                    # Success or partial
                    new_rel = round(min(base_rel, prev_rel + 0.05), 2)
                    source_reliability_map[sid] = new_rel
                    src_status_patch = {
                        "source_status": "healthy",
                        "last_attempted_fetch": now_iso,
                        "last_successful_fetch": now_iso,
                        "consecutive_failures": 0,
                        "reliability_score": new_rel,
                        "records_last_run": src_raw,
                        "error_message": None,
                        "updated_at": now_iso,
                    }

                # Process opportunities safely (isolated per record, zero DB round-trips per record)
                for raw_opp in res.opportunities:
                    records_collected += 1
                    try:
                        norm_opp, rej_reason = validate_and_normalize_opportunity(raw_opp, sid, sname)
                        if rej_reason or norm_opp is None:
                            reason_key = rej_reason or "validation_failed"
                            records_rejected += 1
                            src_rej += 1
                            src_rej_reasons[reason_key] = src_rej_reasons.get(reason_key, 0) + 1
                            if len(rejected_samples) < 15:
                                rejected_samples.append({
                                    "source_id": sid,
                                    "type": "opportunity",
                                    "reason": reason_key,
                                    "title": str(raw_opp.get("title", ""))[:80],
                                })
                            continue

                        src_norm += 1
                        dkey = norm_opp["dedupe_key"]
                        if dkey in seen_opp_dedupe_keys:
                            src_rej_reasons["in_run_duplicate"] = src_rej_reasons.get("in_run_duplicate", 0) + 1
                            continue
                        seen_opp_dedupe_keys.add(dkey)

                        existing_oid = opp_by_id.get(norm_opp["opportunity_id"]) or opp_by_dedupe.get(dkey)
                        if existing_oid:
                            norm_opp["opportunity_id"] = existing_oid
                            opp_ops.append({
                                "type": "update",
                                "filter": {"opportunity_id": existing_oid},
                                "set": norm_opp,
                            })
                            touched_opp_ids.add(existing_oid)
                            if norm_opp.get("expiration_status") != "expired":
                                active_by_oid[existing_oid] = norm_opp
                            records_updated += 1
                            src_updated += 1
                        else:
                            new_oid = norm_opp["opportunity_id"]
                            opp_ops.append({"type": "insert", "doc": norm_opp})
                            opp_by_id[new_oid] = new_oid
                            opp_by_dedupe[dkey] = new_oid
                            touched_opp_ids.add(new_oid)
                            if norm_opp.get("expiration_status") != "expired":
                                active_by_oid[new_oid] = norm_opp
                            records_added += 1
                            src_added += 1
                    except Exception as rec_exc:
                        reason_key = f"exception:{type(rec_exc).__name__}"
                        records_rejected += 1
                        src_rej += 1
                        src_rej_reasons[reason_key] = src_rej_reasons.get(reason_key, 0) + 1
                        if len(rejected_samples) < 15:
                            rejected_samples.append({
                                "source_id": sid,
                                "type": "opportunity",
                                "reason": reason_key,
                            })

                # Process learning resources safely
                for raw_res in res.learning_resources:
                    records_collected += 1
                    try:
                        norm_res, rej_reason = validate_and_normalize_learning_resource(raw_res, sid, sname)
                        if rej_reason or norm_res is None:
                            reason_key = rej_reason or "validation_failed"
                            records_rejected += 1
                            src_rej += 1
                            src_rej_reasons[reason_key] = src_rej_reasons.get(reason_key, 0) + 1
                            if len(rejected_samples) < 15:
                                rejected_samples.append({
                                    "source_id": sid,
                                    "type": "learning_resource",
                                    "reason": reason_key,
                                    "title": str(raw_res.get("title", ""))[:80],
                                })
                            continue

                        src_norm += 1
                        rid = norm_res["resource_id"]
                        if rid in existing_res_ids:
                            res_ops.append({
                                "type": "update",
                                "filter": {"resource_id": rid},
                                "set": norm_res,
                            })
                            records_updated += 1
                            src_updated += 1
                        else:
                            res_ops.append({"type": "insert", "doc": norm_res})
                            existing_res_ids.add(rid)
                            records_added += 1
                            src_added += 1
                    except Exception as rec_exc:
                        reason_key = f"exception:{type(rec_exc).__name__}"
                        records_rejected += 1
                        src_rej += 1
                        src_rej_reasons[reason_key] = src_rej_reasons.get(reason_key, 0) + 1
                        if len(rejected_samples) < 15:
                            rejected_samples.append({
                                "source_id": sid,
                                "type": "learning_resource",
                                "reason": reason_key,
                            })

                # Process emerging signals safely
                for raw_sig in res.emerging_signals:
                    records_collected += 1
                    try:
                        sig_id = str(raw_sig.get("signal_id") or "")
                        if not sig_id or not raw_sig.get("title"):
                            records_rejected += 1
                            src_rej += 1
                            src_rej_reasons["missing_signal_id_or_title"] = src_rej_reasons.get("missing_signal_id_or_title", 0) + 1
                            continue
                        src_norm += 1
                        sig_ops.append({
                            "type": "upsert",
                            "filter": {"signal_id": sig_id},
                            "set": raw_sig,
                        })
                        if sig_id in existing_sig_ids:
                            records_updated += 1
                            src_updated += 1
                        else:
                            existing_sig_ids.add(sig_id)
                            records_added += 1
                            src_added += 1
                    except Exception as sig_exc:
                        reason_key = f"exception:{type(sig_exc).__name__}"
                        records_rejected += 1
                        src_rej += 1
                        src_rej_reasons[reason_key] = src_rej_reasons.get(reason_key, 0) + 1

                # Accumulate skill signals
                if res.skill_signals:
                    records_collected += len(res.skill_signals)
                    src_norm += len(res.skill_signals)
                    all_skill_signals.extend(res.skill_signals)
                    cp_skill_signals_by_source[sid] = res.skill_signals

                # Batch-persist this source's records & update source status in parallel
                t_src_write = time.monotonic()
                write_coros = []
                if src_status_patch:
                    write_coros.append(
                        database.intelligence_sources.update_one(
                            {"source_id": sid},
                            {"$set": src_status_patch},
                        )
                    )
                if opp_ops:
                    write_coros.append(bulk_write_ops(database.career_opportunities, opp_ops))
                if res_ops:
                    write_coros.append(bulk_write_ops(database.learning_resources, res_ops))
                if sig_ops:
                    write_coros.append(bulk_write_ops(database.emerging_signals, sig_ops))

                src_persist_ok = True
                if write_coros:
                    try:
                        await asyncio.gather(*write_coros)
                    except Exception as w_exc:
                        src_persist_ok = False
                        errors.append({"source_id": sid, "error": f"DB batch write failed ({type(w_exc).__name__})"})
                        cp_failed_sources.append(sid)

                src_write_ms = int((time.monotonic() - t_src_write) * 1000)
                total_db_write_ms += src_write_ms

                if res.status in ("success", "partial") and src_persist_ok:
                    cp_completed_sources.add(sid)

                # Incremental checkpoint save so completed sources survive mid-run interruption
                if res.status != "resumed_skipped":
                    await _save_checkpoint(
                        database,
                        cp_id,
                        {
                            "run_id": run_id,
                            "status": "in_progress",
                            "started_at": started_at.isoformat(),
                            "completed_sources": sorted(cp_completed_sources),
                            "failed_sources": sorted(set(cp_failed_sources)),
                            "skill_signals_by_source": cp_skill_signals_by_source,
                            "updated_at": utc_now().isoformat(),
                        },
                    )

                logger.info(
                    f"[CIE_SOURCE] source_id={sid} source_name={sname!r} status={res.status} "
                    f"fetch_start={res.fetch_started_at} fetch_end={res.fetch_ended_at} "
                    f"fetch_ms={res.latency_ms} raw={src_raw} normalized={src_norm} "
                    f"rejected={src_rej} rejection_reasons={src_rej_reasons} "
                    f"inserted={src_added} updated={src_updated} db_write_ms={src_write_ms}"
                )

                sources_attempted.append({
                    "source_id": sid,
                    "source_name": sname,
                    "source_type": res.source_type,
                    "status": res.status,
                    "fetch_start": res.fetch_started_at,
                    "fetch_end": res.fetch_ended_at,
                    "fetch_duration_ms": res.latency_ms,
                    "latency_ms": res.latency_ms,
                    "raw_records": src_raw,
                    "records": src_raw,
                    "normalized_records": src_norm,
                    "rejected_records": src_rej,
                    "rejection_reasons": src_rej_reasons,
                    "inserted": src_added,
                    "updated": src_updated,
                    "db_write_duration_ms": src_write_ms,
                    "error": res.error_message,
                })

            # Legacy expiration + geo classification sweep using pre-fetched list + single bulk_write
            legacy_patch_ops: List[Dict[str, Any]] = []
            for sopp in existing_opps_list:
                oid = sopp.get("opportunity_id")
                if not oid or oid in touched_opp_ids:
                    continue
                patch_fields: Dict[str, Any] = {}
                pub_dt = parse_verified_date(sopp.get("published_at"))
                exp_dt = parse_verified_date(sopp.get("expires_at"))
                new_exp_status = sopp.get("expiration_status")
                if pub_dt:
                    new_exp_status = compute_expiration_status(pub_dt, exp_dt)
                    if new_exp_status != sopp.get("expiration_status"):
                        patch_fields["expiration_status"] = new_exp_status
                if "geo_tier" not in sopp or "india_eligible" not in sopp or "geo_score" not in sopp or "tracked_cities" not in sopp:
                    geo = classify_location(
                        raw_location=sopp.get("raw_location") or sopp.get("location"),
                        raw_country=sopp.get("country"),
                        workplace_type=sopp.get("work_mode") if sopp.get("work_mode") in ("Onsite", "Hybrid", "Remote") else None,
                        title=sopp.get("title"),
                        description=sopp.get("description_excerpt"),
                    )
                    patch_fields.update(geo)
                    sopp = {**sopp, **geo}
                if patch_fields:
                    legacy_patch_ops.append({
                        "type": "update",
                        "filter": {"opportunity_id": oid},
                        "set": patch_fields,
                    })
                if new_exp_status != "expired":
                    active_by_oid[oid] = sopp

            if legacy_patch_ops:
                t_leg = time.monotonic()
                await bulk_write_ops(database.career_opportunities, legacy_patch_ops)
                total_db_write_ms += int((time.monotonic() - t_leg) * 1000)

            process_persist_ms = int((time.monotonic() - t_proc_start) * 1000)
            geo_distribution = compute_geographic_summary(list(active_by_oid.values()))

            # Recalculate explainable trend scores & daily history snapshots
            try:
                trend_summary = await recalculate_trends_and_history(
                    db=database,
                    skill_signals=all_skill_signals,
                    source_reliability_map=source_reliability_map,
                    source_name_map=source_name_map,
                )
            except Exception as sc_exc:
                logger.error(f"Trend calculation failed: {type(sc_exc).__name__}", exc_info=True)
                errors.append({"scope": "scoring", "error": f"Trend calculation failed ({type(sc_exc).__name__})"})
                trend_summary = {"status": "failed", "scoring_duration_ms": 0, "db_write_duration_ms": 0}

            # Determine honest overall run status
            succeeded = [s for s in sources_attempted if s["status"] in ("success", "partial", "resumed_skipped")]
            failed = [s for s in sources_attempted if s["status"] == "failed"]
            scoring_ok = trend_summary.get("status") != "failed"
            if not scoring_ok:
                overall_status = "failed"
            elif succeeded and not failed:
                overall_status = "completed"
            elif succeeded and failed:
                overall_status = "partial_success"
            elif not succeeded and failed:
                overall_status = "failed"
            else:
                overall_status = "completed"

            # Finalize checkpoint: clear on clean completion so next scheduled run refreshes everything;
            # retain failed/completed sets if partial_success or failed for safe --resume.
            if overall_status == "completed":
                await _save_checkpoint(
                    database,
                    cp_id,
                    {
                        "run_id": run_id,
                        "status": "completed",
                        "started_at": started_at.isoformat(),
                        "completed_at": utc_now().isoformat(),
                        "completed_sources": [],
                        "failed_sources": [],
                        "updated_at": utc_now().isoformat(),
                    },
                )
            else:
                await _save_checkpoint(
                    database,
                    cp_id,
                    {
                        "run_id": run_id,
                        "status": "partial_failure",
                        "started_at": started_at.isoformat(),
                        "completed_sources": sorted(cp_completed_sources),
                        "failed_sources": sorted(set(cp_failed_sources)),
                        "updated_at": utc_now().isoformat(),
                    },
                )

            completed_at = utc_now()
            duration_ms = int((time.monotonic() - t0) * 1000)
            phase_timings = {
                "fetch_phase_ms": fetch_phase_ms,
                "process_and_persist_ms": process_persist_ms,
                "db_write_ingestion_ms": total_db_write_ms,
                "scoring_compute_ms": trend_summary.get("scoring_duration_ms", 0),
                "scoring_db_write_ms": trend_summary.get("db_write_duration_ms", 0),
                "total_duration_ms": duration_ms,
            }

            run_update = {
                "completed_at": completed_at.isoformat(),
                "status": overall_status,
                "sources_attempted": sources_attempted,
                "records_collected": records_collected,
                "records_added": records_added,
                "records_updated": records_updated,
                "records_rejected": records_rejected,
                "rejected_samples": rejected_samples,
                "errors": errors,
                "trend_calculation_status": trend_summary.get("status", "completed"),
                "trend_summary": trend_summary,
                "geo_distribution": geo_distribution,
                "phase_timings": phase_timings,
                "duration_ms": duration_ms,
            }
            run_doc.update(run_update)

            await database.ingestion_runs.update_one(
                {"run_id": run_id},
                {"$set": run_update},
                upsert=True,
            )

            # Mirror summary into sync_runs for backwards-compatible admin history tab
            try:
                await database.sync_runs.update_one(
                    {"run_id": run_id},
                    {
                        "$set": {
                            "run_id": run_id,
                            "source_id": "cie_pipeline",
                            "source_name": f"Career Intelligence Engine ({len(succeeded)}/{len(sources_attempted)} sources)",
                            "status": overall_status,
                            "fetched_count": records_collected,
                            "created_count": records_added,
                            "updated_count": records_updated,
                            "skipped_count": records_rejected,
                            "flagged_review_count": 0,
                            "error_message": errors[0]["error"] if errors else None,
                            "started_at": started_at.isoformat(),
                            "completed_at": completed_at.isoformat(),
                        }
                    },
                    upsert=True,
                )
            except Exception:
                pass

            # Invalidate in-memory caches so fresh intelligence surfaces immediately
            cache.invalidate()
            logger.info(
                f"[CIE_PIPELINE] run_id={run_id} status={overall_status} "
                f"fetch_ms={fetch_phase_ms} process_persist_ms={process_persist_ms} "
                f"db_write_ms={total_db_write_ms} scoring_ms={phase_timings['scoring_compute_ms']} "
                f"scoring_db_write_ms={phase_timings['scoring_db_write_ms']} total_ms={duration_ms} "
                f"collected={records_collected} added={records_added} updated={records_updated} rejected={records_rejected}"
            )
            return run_doc

        except Exception as exc:
            logger.error(f"CIE ingestion run {run_id} failed: {type(exc).__name__}", exc_info=True)
            fail_update = {
                "completed_at": utc_now().isoformat(),
                "status": "failed",
                "errors": [{"scope": "pipeline", "error": f"Pipeline failed ({type(exc).__name__})"}],
                "trend_calculation_status": "failed",
                "duration_ms": int((time.monotonic() - t0) * 1000),
            }
            run_doc.update(fail_update)
            try:
                await database.ingestion_runs.update_one({"run_id": run_id}, {"$set": fail_update}, upsert=True)
            except Exception:
                pass
            return run_doc
        finally:
            await _release_distributed_lease(database, run_id)


def compute_freshness_metadata(
    sources: List[Dict[str, Any]],
    latest_runs: List[Dict[str, Any]],
) -> Dict[str, Any]:
    stale_hours = int(os.environ.get("CIE_STALE_HOURS", "24"))
    now = utc_now()

    last_success_run = next(
        (r for r in latest_runs if r.get("status") in ("completed", "partial_success") and r.get("completed_at")),
        None,
    )
    last_success_iso = last_success_run.get("completed_at") if last_success_run else None
    if not last_success_iso:
        # Check source-level timestamps
        ts_list = [s.get("last_successful_fetch") for s in sources if s.get("last_successful_fetch")]
        if ts_list:
            last_success_iso = max(ts_list)

    hours_since: Optional[float] = None
    is_stale = True
    stale_reason = "No live career intelligence ingestion run has completed yet."

    if last_success_iso:
        dt = parse_verified_date(last_success_iso)
        if dt:
            hours_since = round(max(0.0, (now - dt).total_seconds() / 3600.0), 1)
            is_stale = hours_since > stale_hours
            stale_reason = (
                f"Market intelligence was last refreshed {hours_since} hours ago (threshold: {stale_hours}h)."
                if is_stale
                else None
            )

    healthy_count = len([s for s in sources if s.get("source_status") == "healthy"])
    degraded_count = len([s for s in sources if s.get("source_status") in ("degraded", "failing")])
    unconfigured_count = len([s for s in sources if s.get("source_status") == "unconfigured"])

    return {
        "is_stale": is_stale,
        "stale_reason": stale_reason,
        "stale_threshold_hours": stale_hours,
        "last_successful_update": last_success_iso,
        "hours_since_update": hours_since,
        "sources_total": len(sources),
        "sources_healthy": healthy_count,
        "sources_degraded_or_failing": degraded_count,
        "sources_unconfigured": unconfigured_count,
    }


async def get_intelligence_overview(db: Any = None) -> Dict[str, Any]:
    database = db if db is not None else get_db()
    empty_resp = {
        "available": False,
        "freshness": compute_freshness_metadata([], []),
        "summary": {
            "trending_skills_count": 0,
            "active_opportunities_count": 0,
            "learning_resources_count": 0,
            "emerging_roles_count": 0,
            "highlights_count": 0,
        },
        "top_trending_skills": [],
        "emerging_roles": [],
        "recent_opportunities": [],
        "highlights": [],
    }
    if database is None:
        return empty_resp

    try:
        sources = await database.intelligence_sources.find({}, {"_id": 0}).to_list(100)
        runs = await database.ingestion_runs.find({}, {"_id": 0}).sort("started_at", -1).limit(10).to_list(10)
        trends = await database.skill_trends.find({}, {"_id": 0}).to_list(500)
        opps = await database.career_opportunities.find({}, {"_id": 0}).sort("published_at", -1).to_list(500)
        active_opps = [o for o in opps if o.get("expiration_status") != "expired"]
        resources = await database.learning_resources.find({}, {"_id": 0}).to_list(500)
        roles = await database.career_roles.find({}, {"_id": 0}).sort("opportunity_count", -1).to_list(100)
        highlights = await database.emerging_signals.find({}, {"_id": 0}).sort("detected_at", -1).limit(12).to_list(12)
    except Exception as exc:
        logger.warning(f"Overview DB fallback triggered ({type(exc).__name__})")
        return empty_resp

    # Sort scored skills first, then insufficient_data
    trends_sorted = sorted(
        trends,
        key=lambda t: (
            1 if t.get("current_score") is not None else 0,
            float(t.get("current_score") or 0),
            float(t.get("confidence_score") or 0),
        ),
        reverse=True,
    )

    enriched_active = [ensure_opp_geo(o) for o in active_opps]
    geo_summary = compute_geographic_summary(enriched_active)
    indian_opps = [o for o in enriched_active if o.get("india_eligible")]
    pune_default_opps = [o for o in enriched_active if is_pune_default_eligible(o)]
    pune_default_opps.sort(
        key=lambda o: compute_opportunity_rank_score(o, target_city="pune"),
        reverse=True,
    )
    recent_opps = pune_default_opps[:9]

    freshness = compute_freshness_metadata(sources, runs)

    return {
        "available": True,
        "freshness": freshness,
        "summary": {
            "trending_skills_count": len([t for t in trends if t.get("current_score") is not None]),
            "tracked_skills_total": len(trends),
            "active_opportunities_count": len(indian_opps),
            "pune_opportunities_count": geo_summary["pune"],
            "hyderabad_opportunities_count": geo_summary["hyderabad"],
            "eligible_remote_count": geo_summary["eligible_remote"],
            "primary_cities_count": geo_summary["tier_1_total"],
            "learning_resources_count": len(resources),
            "emerging_roles_count": len(roles),
            "highlights_count": len(highlights),
        },
        "geographic_summary": geo_summary,
        "top_trending_skills": trends_sorted[:12],
        "emerging_roles": roles[:10],
        "recent_opportunities": recent_opps,
        "highlights": highlights[:8],
    }


async def get_skill_intelligence_detail(skill_identifier: str, db: Any = None) -> Optional[Dict[str, Any]]:
    """
    Resolve a skill by slug (e.g. 'python'), numeric catalog skill_id (e.g. '1'), or display name.
    Returns unified overview, demand signals, related roles, complementary skills,
    active opportunities, learning resources, trend history, and source attribution.
    """
    database = db if db is not None else get_db()

    catalog_skills = await fetch_skills_from_db(include_unpublished=False)
    catalog_jobs = await fetch_jobs_from_db(include_unpublished=False)
    catalog_courses = await fetch_courses_from_db(include_unpublished=False)

    catalog_skill = None
    ident_clean = skill_identifier.strip()
    if ident_clean.isdigit():
        sid_int = int(ident_clean)
        catalog_skill = next((s for s in catalog_skills if s.get("skill_id") == sid_int), None)

    if catalog_skill:
        slug, canon_name, canon_cat = normalize_skill_name(catalog_skill["skill_name"])
    else:
        slug, canon_name, canon_cat = normalize_skill_name(ident_clean)
        # Check if catalog skill matches canonical name
        catalog_skill = next(
            (s for s in catalog_skills if normalize_skill_name(s.get("skill_name", ""))[0] == slug),
            None,
        )

    trend_doc = None
    career_skill_doc = None
    matching_opps: List[Dict[str, Any]] = []
    matching_resources: List[Dict[str, Any]] = []
    history_points: List[Dict[str, Any]] = []
    related_roles: List[Dict[str, Any]] = []

    if database is not None:
        try:
            trend_doc = await database.skill_trends.find_one({"skill_id": slug}, {"_id": 0})
            career_skill_doc = await database.career_skills.find_one({"skill_id": slug}, {"_id": 0})
            all_opps = await database.career_opportunities.find({}, {"_id": 0}).sort("published_at", -1).to_list(500)
            skill_opps = [
                ensure_opp_geo(o) for o in all_opps
                if o.get("expiration_status") != "expired"
                and any(normalize_skill_name(rs)[0] == slug for rs in o.get("required_skills", []))
            ]
            india_skill_opps = [o for o in skill_opps if o.get("india_eligible")]
            selected_skill_opps = india_skill_opps if india_skill_opps else [o for o in skill_opps if o.get("geo_tier") != "international"]
            selected_skill_opps.sort(key=lambda o: compute_opportunity_rank_score(o, skill_query=canon_name), reverse=True)
            matching_opps = selected_skill_opps[:12]

            all_res = await database.learning_resources.find({}, {"_id": 0}).to_list(300)
            matching_resources = [
                r for r in all_res
                if any(normalize_skill_name(sk)[0] == slug for sk in r.get("skills_covered", []))
            ][:10]

            history_points = await database.trend_history.find(
                {"entity_type": "skill", "entity_id": slug},
                {"_id": 0},
            ).sort("measurement_date", 1).to_list(180)

            all_roles = await database.career_roles.find({}, {"_id": 0}).sort("opportunity_count", -1).to_list(200)
            related_roles = [
                r for r in all_roles
                if any(normalize_skill_name(sk)[0] == slug for sk in r.get("required_skills", []))
            ][:10]
        except Exception as exc:
            logger.warning(f"Skill detail DB fallback triggered ({type(exc).__name__})")

    if not catalog_skill and not trend_doc and not career_skill_doc and slug not in SKILL_ONTOLOGY:
        return None

    # Merge catalog courses if live resources are few
    for c in catalog_courses:
        if len(matching_resources) >= 12:
            break
        if any(normalize_skill_name(sk)[0] == slug for sk in c.get("skills_covered", [])):
            if c.get("link"):
                matching_resources.append({
                    "resource_id": f"catalog-course-{c.get('course_id')}",
                    "title": c.get("course_name"),
                    "provider": c.get("institution"),
                    "skills_covered": c.get("skills_covered", []),
                    "resource_type": c.get("type", "Course"),
                    "duration": c.get("duration"),
                    "original_url": c.get("link"),
                    "cost_information": f"₹{int(c['fees']):,}" if c.get("fees") else None,
                    "is_free": True if c.get("fees") == 0 else None,
                    "source_id": "sankalp_catalog",
                    "source_name": "Sankalp Verified Catalog",
                    "last_verified": c.get("updated_at"),
                })

    # Merge catalog roles if live roles are sparse
    seen_role_names = {r.get("role_name", "").lower() for r in related_roles}
    for j in catalog_jobs:
        if any(normalize_skill_name(sk)[0] == slug for sk in j.get("skills_required", [])):
            jtitle = j.get("job_title", "")
            if jtitle.lower() not in seen_role_names:
                seen_role_names.add(jtitle.lower())
                related_roles.append({
                    "role_id": str(j.get("job_id")),
                    "role_name": jtitle,
                    "category": j.get("category"),
                    "demand_level": j.get("demand_level", "Medium"),
                    "required_skills": j.get("skills_required", []),
                    "catalog_job_id": j.get("job_id"),
                })

    ont = SKILL_ONTOLOGY.get(slug, {})
    complementary_skills = (
        (career_skill_doc or {}).get("related_skills")
        or ont.get("related")
        or (catalog_skill or {}).get("tools_related")
        or []
    )

    display_name = (
        (trend_doc or {}).get("skill_name")
        or (catalog_skill or {}).get("skill_name")
        or canon_name
    )

    return {
        "skill_id": (catalog_skill or {}).get("skill_id") or slug,
        "slug": slug,
        "skill_name": display_name,
        "category": (trend_doc or {}).get("category") or (catalog_skill or {}).get("category") or canon_cat,
        "difficulty_level": (catalog_skill or {}).get("difficulty_level"),
        "avg_learning_duration": (catalog_skill or {}).get("avg_learning_duration"),
        "certification_available": (catalog_skill or {}).get("certification_available"),
        "description": (catalog_skill or {}).get("description") or (career_skill_doc or {}).get("description") or f"{display_name} is tracked across live employer job listings and developer ecosystem feeds.",
        "complementary_skills": complementary_skills,
        "tools_related": (catalog_skill or {}).get("tools_related", []),
        "trend": trend_doc or {
            "skill_id": slug,
            "skill_name": display_name,
            "current_score": None,
            "previous_score": None,
            "growth_rate": None,
            "demand_signals": {"job_mentions": 0, "ecosystem_mentions": 0, "source_count": 0, "total_signals": 0},
            "confidence_score": 0.0,
            "confidence_level": "Insufficient evidence",
            "trend_status": "Insufficient data",
            "source_attribution": [],
            "calculation_date": None,
        },
        "relevant_roles": [r.get("role_name") for r in related_roles],
        "role_details": related_roles[:10],
        "opportunities": matching_opps,
        "learning_resources": matching_resources,
        "source_links": (catalog_skill or {}).get("source_links", []),
        "trend_history": history_points,
        "last_updated": (trend_doc or {}).get("last_updated") or (career_skill_doc or {}).get("last_updated"),
    }


async def get_market_signal_lookup(db: Any = None) -> Dict[str, Any]:
    """
    Lightweight snapshot of live market skill trends and role counts
    for Margadarshak and Samarthya without triggering external HTTP calls.
    """
    database = db if db is not None else get_db()
    if database is None:
        return {"available": False, "skills": {}, "roles": {}, "is_stale": True}

    try:
        trends = await database.skill_trends.find({}, {"_id": 0}).to_list(500)
        roles = await database.career_roles.find({}, {"_id": 0}).to_list(300)
        sources = await database.intelligence_sources.find({}, {"_id": 0}).to_list(50)
        runs = await database.ingestion_runs.find({}, {"_id": 0}).sort("started_at", -1).limit(5).to_list(5)
        freshness = compute_freshness_metadata(sources, runs)

        skills_map = {}
        for t in trends:
            skills_map[t["skill_id"]] = t
            skills_map[t["skill_name"].lower()] = t

        roles_map = {}
        for r in roles:
            roles_map[r["role_name"].lower()] = r

        return {
            "available": len(trends) > 0 or len(roles) > 0,
            "skills": skills_map,
            "roles": roles_map,
            "freshness": freshness,
            "is_stale": freshness["is_stale"],
        }
    except Exception as exc:
        logger.warning(f"Market signal lookup failed ({type(exc).__name__})")
        return {"available": False, "skills": {}, "roles": {}, "is_stale": True}
