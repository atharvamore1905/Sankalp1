"""
Explainable Trend Scoring Engine for Sankalp Career Intelligence Engine (CIE).

Computes deterministic, evidence-backed 0-100 trend scores, confidence levels,
growth rates against comparable historical windows, and daily historical snapshots.
Never fabricates percentages or scores when evidence is insufficient.
"""

import asyncio
import logging
import math
import time
from collections import defaultdict
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List, Optional, Tuple

from models import utc_now
from cie.normalization import normalize_skill_name, parse_verified_date, SKILL_ONTOLOGY
from cie.geo import classify_location
from cie.db_ops import bulk_write_ops

logger = logging.getLogger("sankalp.cie.scoring")


def classify_confidence(confidence_score: float, source_count: int, has_score: bool) -> str:
    if not has_score or confidence_score < 0.25:
        return "Insufficient evidence"
    if confidence_score >= 0.70 and source_count >= 3:
        return "High confidence"
    if confidence_score >= 0.45 and source_count >= 2:
        return "Moderate confidence"
    return "Low confidence"


def classify_trend_status(
    current_score: Optional[float],
    previous_score: Optional[float],
    growth_rate: Optional[float],
    source_count: int,
    total_signals: int,
    first_detected: Optional[datetime] = None,
) -> str:
    if current_score is None or total_signals < 3:
        return "Insufficient data"

    if previous_score is not None and growth_rate is not None:
        if growth_rate >= 5.0 and total_signals >= 4:
            return "Growing"
        if growth_rate <= -5.0:
            return "Declining"
        return "Stable"

    # Without a prior historical baseline, never claim "Growing %" from a single window
    if first_detected is not None:
        age_days = (utc_now() - first_detected).total_seconds() / 86400.0
        if age_days <= 14 and source_count >= 2 and current_score >= 25.0:
            return "Emerging"

    if source_count >= 2:
        return "Stable"
    return "Insufficient data"


def compute_skill_trend_record(
    skill_id: str,
    skill_name: str,
    category: str,
    job_mentions: int,
    recent_job_mentions: int,
    weighted_job_mentions: float,
    ecosystem_mentions: int,
    stackoverflow_count: int,
    github_stars_sum: int,
    source_attribution: List[Dict[str, Any]],
    avg_reliability: float,
    max_job_mentions: int,
    max_ecosystem_mentions: int,
    previous_snapshot: Optional[Dict[str, Any]] = None,
    first_detected: Optional[datetime] = None,
    calculation_date: Optional[str] = None,
    indian_job_mentions: Optional[int] = None,
    primary_city_mentions: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Pure, deterministic scoring function for a single skill.
    Returns a complete SkillTrend document dict.
    """
    calc_date = calculation_date or utc_now().strftime("%Y-%m-%d")
    source_count = len(source_attribution)
    total_signals = job_mentions + ecosystem_mentions

    # Recency ratio over job mentions (or baseline from reliability if ecosystem-only)
    recency_ratio = (recent_job_mentions / job_mentions) if job_mentions > 0 else 0.7

    # Confidence calculation (always computed transparently)
    volume_factor = min(1.0, total_signals / 15.0)
    diversity_factor = min(1.0, source_count / 3.0)
    confidence_raw = (
        0.35 * volume_factor
        + 0.35 * diversity_factor
        + 0.15 * recency_ratio
        + 0.15 * max(0.0, min(1.0, avg_reliability))
    )
    confidence_score = round(min(1.0, max(0.0, confidence_raw)), 2)

    # Evidence sufficiency gate: require >= 3 total signals AND (>= 2 job mentions OR >= 2 independent sources)
    sufficient_evidence = total_signals >= 3 and (job_mentions >= 2 or source_count >= 2)

    current_score: Optional[float] = None
    if sufficient_evidence:
        job_denom = math.log1p(max(12, max_job_mentions))
        job_comp = 45.0 * min(1.0, math.log1p(weighted_job_mentions) / job_denom) if job_denom > 0 else 0.0

        eco_raw = ecosystem_mentions + math.log1p(stackoverflow_count) * 0.25 + math.log1p(github_stars_sum) * 0.2
        eco_denom = math.log1p(max(10, max_ecosystem_mentions + 6))
        eco_comp = 25.0 * min(1.0, math.log1p(eco_raw) / eco_denom) if eco_denom > 0 else 0.0

        diversity_comp = 15.0 * min(1.0, source_count / 4.0)
        recency_comp = 15.0 * recency_ratio

        reliability_multiplier = 0.85 + 0.15 * max(0.0, min(1.0, avg_reliability))
        raw_score = (job_comp + eco_comp + diversity_comp + recency_comp) * reliability_multiplier
        current_score = round(min(100.0, max(1.0, raw_score)), 1)

    previous_score: Optional[float] = None
    growth_rate: Optional[float] = None
    if previous_snapshot and previous_snapshot.get("score") is not None and current_score is not None:
        prev = float(previous_snapshot["score"])
        if prev > 0:
            previous_score = round(prev, 1)
            growth_rate = round(((current_score - prev) / prev) * 100.0, 1)

    trend_status = classify_trend_status(
        current_score=current_score,
        previous_score=previous_score,
        growth_rate=growth_rate,
        source_count=source_count,
        total_signals=total_signals,
        first_detected=first_detected,
    )
    confidence_level = classify_confidence(
        confidence_score=confidence_score,
        source_count=source_count,
        has_score=(current_score is not None),
    )

    return {
        "skill_id": skill_id,
        "skill_name": skill_name,
        "category": category,
        "current_score": current_score,
        "previous_score": previous_score,
        "growth_rate": growth_rate,
        "demand_signals": {
            "job_mentions": job_mentions,
            "indian_job_mentions": job_mentions if indian_job_mentions is None else indian_job_mentions,
            "primary_city_mentions": 0 if primary_city_mentions is None else primary_city_mentions,
            "recent_job_mentions_14d": recent_job_mentions,
            "ecosystem_mentions": ecosystem_mentions,
            "stackoverflow_questions": stackoverflow_count,
            "github_stars_sum": github_stars_sum,
            "source_count": source_count,
            "total_signals": total_signals,
        },
        "confidence_score": confidence_score,
        "confidence_level": confidence_level,
        "trend_status": trend_status,
        "source_attribution": source_attribution,
        "calculation_date": calc_date,
        "last_updated": utc_now().isoformat(),
    }


async def recalculate_trends_and_history(
    db: Any,
    skill_signals: List[Dict[str, Any]],
    source_reliability_map: Dict[str, float],
    source_name_map: Dict[str, str],
) -> Dict[str, Any]:
    """
    Aggregate active career_opportunities + skill_signals + historical snapshots
    to compute skill_trends, update career_skills/career_roles, and append
    daily trend_history records + data-backed emerging_signals highlights.
    """
    if db is None:
        return {"status": "skipped", "reason": "no_database"}

    now = utc_now()
    today_str = now.strftime("%Y-%m-%d")
    t_score_start = time.monotonic()

    # 1. Load active opportunities (projected fields only) and ensure geographic classification
    opp_projection = {
        "_id": 0,
        "source_id": 1,
        "published_at": 1,
        "expiration_status": 1,
        "normalized_title": 1,
        "title": 1,
        "industry": 1,
        "experience_level": 1,
        "required_skills": 1,
        "primary_cities": 1,
        "city": 1,
        "geo_tier": 1,
        "india_eligible": 1,
        "raw_location": 1,
        "location": 1,
        "country": 1,
        "work_mode": 1,
        "description_excerpt": 1,
    }
    all_opps = await db.career_opportunities.find({}, opp_projection).to_list(2500)
    active_opps = [o for o in all_opps if o.get("expiration_status") != "expired"]

    enriched_opps: List[Dict[str, Any]] = []
    for o in active_opps:
        if "geo_tier" not in o or "india_eligible" not in o:
            geo = classify_location(
                raw_location=o.get("raw_location") or o.get("location"),
                raw_country=o.get("country"),
                workplace_type=o.get("work_mode") if o.get("work_mode") in ("Onsite", "Hybrid", "Remote") else None,
                title=o.get("title"),
                description=o.get("description_excerpt"),
            )
            o_copy = {**o, **geo}
        else:
            o_copy = o
        enriched_opps.append(o_copy)

    indian_opps = [o for o in enriched_opps if o.get("india_eligible")]
    relevant_opps = indian_opps if indian_opps else [o for o in enriched_opps if o.get("geo_tier") != "international"]

    # Accumulators per canonical skill_id
    skill_acc: Dict[str, Dict[str, Any]] = {}

    def ensure_skill(raw_name: str) -> Optional[str]:
        slug, canon, cat = normalize_skill_name(raw_name)
        if not slug or not canon:
            return None
        if slug not in skill_acc:
            skill_acc[slug] = {
                "skill_id": slug,
                "skill_name": canon,
                "category": cat,
                "job_mentions": 0,
                "indian_job_mentions": 0,
                "primary_city_mentions": 0,
                "recent_job_mentions": 0,
                "weighted_job_mentions": 0.0,
                "ecosystem_mentions": 0,
                "stackoverflow_count": 0,
                "github_stars_sum": 0,
                "sources": defaultdict(int),
                "roles": defaultdict(int),
            }
        return slug

    # Role accumulator
    role_acc: Dict[str, Dict[str, Any]] = {}

    for opp in relevant_opps:
        src_id = opp.get("source_id", "unknown")
        rel = source_reliability_map.get(src_id, 0.85)
        pub_dt = parse_verified_date(opp.get("published_at")) or now
        age_days = max(0.0, (now - pub_dt).total_seconds() / 86400.0)
        is_recent = age_days <= 14.0
        recency_weight = 1.0 if age_days <= 7 else (0.85 if age_days <= 21 else 0.6)

        tier = opp.get("geo_tier", "unverified")
        if tier == "tier_1_primary":
            geo_weight = 1.5
        elif tier in ("tier_2_maharashtra", "tier_2_india"):
            geo_weight = 1.25
        elif opp.get("india_eligible"):
            geo_weight = 1.0
        else:
            geo_weight = 0.75

        norm_title = opp.get("normalized_title") or opp.get("title") or "Role"
        role_key = norm_title.lower().strip()
        if role_key not in role_acc:
            role_acc[role_key] = {
                "role_name": norm_title,
                "category": opp.get("industry") or "Technology",
                "industry": opp.get("industry") or "Technology",
                "experience_level": opp.get("experience_level") or "Unspecified",
                "skills": defaultdict(int),
                "count": 0,
                "primary_city_count": 0,
                "cities": defaultdict(int),
                "source_ids": set(),
            }
        role_acc[role_key]["count"] += 1
        if tier == "tier_1_primary":
            role_acc[role_key]["primary_city_count"] += 1
        for c in opp.get("primary_cities") or ([opp.get("city")] if opp.get("city") else []):
            if c:
                role_acc[role_key]["cities"][c] += 1
        role_acc[role_key]["source_ids"].add(src_id)

        for raw_sk in opp.get("required_skills", []):
            slug = ensure_skill(raw_sk)
            if not slug:
                continue
            acc = skill_acc[slug]
            acc["job_mentions"] += 1
            if opp.get("india_eligible"):
                acc["indian_job_mentions"] += 1
            if tier == "tier_1_primary":
                acc["primary_city_mentions"] += 1
            if is_recent:
                acc["recent_job_mentions"] += 1
            acc["weighted_job_mentions"] += rel * recency_weight * geo_weight
            acc["sources"][src_id] += 1
            acc["roles"][norm_title] += 1
            role_acc[role_key]["skills"][acc["skill_name"]] += 1

    # 2. Fold in non-job skill signals (GitHub, StackOverflow, Dev.to, HN)
    for sig in skill_signals:
        slug = ensure_skill(sig.get("skill_name", ""))
        if not slug:
            continue
        acc = skill_acc[slug]
        src_id = sig.get("source_id", "unknown")
        acc["ecosystem_mentions"] += int(sig.get("weight", 1))
        acc["stackoverflow_count"] = max(acc["stackoverflow_count"], int(sig.get("stackoverflow_questions", 0)))
        acc["github_stars_sum"] += int(sig.get("repo_stars", 0))
        acc["sources"][src_id] += 1

    # 3. Load existing career_skills & previous trend_history snapshots (projected fields only)
    existing_skills_docs = await db.career_skills.find({}, {"_id": 0, "skill_id": 1, "first_detected": 1}).to_list(1000)
    existing_skills_map = {d["skill_id"]: d for d in existing_skills_docs if "skill_id" in d}

    # Fetch most recent historical snapshot BEFORE today for comparable window
    all_hist = await db.trend_history.find(
        {"entity_type": "skill"},
        {"_id": 0, "entity_id": 1, "score": 1, "measurement_date": 1},
    ).sort("measurement_date", -1).to_list(3000)
    prev_snapshot_map: Dict[str, Dict[str, Any]] = {}
    for h in all_hist:
        eid = h.get("entity_id")
        mdate = h.get("measurement_date", "")
        if eid and mdate < today_str and eid not in prev_snapshot_map:
            prev_snapshot_map[eid] = h

    max_job_mentions = max((v["job_mentions"] for v in skill_acc.values()), default=1)
    max_eco_mentions = max((v["ecosystem_mentions"] for v in skill_acc.values()), default=1)

    computed_trends: List[Dict[str, Any]] = []
    skill_trend_ops: List[Dict[str, Any]] = []
    career_skill_ops: List[Dict[str, Any]] = []
    history_ops: List[Dict[str, Any]] = []
    role_ops: List[Dict[str, Any]] = []
    highlight_ops: List[Dict[str, Any]] = []

    for slug, acc in skill_acc.items():
        source_attr = [
            {
                "source_id": sid,
                "source_name": source_name_map.get(sid, sid),
                "signal_count": cnt,
            }
            for sid, cnt in sorted(acc["sources"].items(), key=lambda x: x[1], reverse=True)
        ]
        rels = [source_reliability_map.get(sid, 0.85) for sid in acc["sources"].keys()]
        avg_rel = sum(rels) / len(rels) if rels else 0.85

        existing_sk = existing_skills_map.get(slug)
        first_det = parse_verified_date(existing_sk.get("first_detected")) if existing_sk else now

        trend_doc = compute_skill_trend_record(
            skill_id=slug,
            skill_name=acc["skill_name"],
            category=acc["category"],
            job_mentions=acc["job_mentions"],
            recent_job_mentions=acc["recent_job_mentions"],
            weighted_job_mentions=acc["weighted_job_mentions"],
            ecosystem_mentions=acc["ecosystem_mentions"],
            stackoverflow_count=acc["stackoverflow_count"],
            github_stars_sum=acc["github_stars_sum"],
            source_attribution=source_attr,
            avg_reliability=avg_rel,
            max_job_mentions=max_job_mentions,
            max_ecosystem_mentions=max_eco_mentions,
            previous_snapshot=prev_snapshot_map.get(slug),
            first_detected=first_det,
            calculation_date=today_str,
            indian_job_mentions=acc["indian_job_mentions"],
            primary_city_mentions=acc["primary_city_mentions"],
        )
        computed_trends.append(trend_doc)

        skill_trend_ops.append({
            "type": "upsert",
            "filter": {"skill_id": slug},
            "set": trend_doc,
        })

        ont = SKILL_ONTOLOGY.get(slug, {})
        skill_doc = {
            "skill_id": slug,
            "skill_name": acc["skill_name"],
            "normalized_name": acc["skill_name"].lower(),
            "category": acc["category"],
            "related_skills": ont.get("related", []),
            "aliases": ont.get("aliases", []),
            "source_ids": list(acc["sources"].keys()),
            "last_updated": now.isoformat(),
        }
        career_skill_ops.append({
            "type": "upsert",
            "filter": {"skill_id": slug},
            "set": skill_doc,
            "set_on_insert": {"first_detected": now.isoformat()},
        })

        hist_doc = {
            "entity_id": slug,
            "entity_type": "skill",
            "entity_name": acc["skill_name"],
            "score": trend_doc["current_score"],
            "mention_count": trend_doc["demand_signals"]["total_signals"],
            "measurement_date": today_str,
            "measured_at": now.isoformat(),
            "supporting_data": trend_doc["demand_signals"],
            "confidence_score": trend_doc["confidence_score"],
            "confidence_level": trend_doc["confidence_level"],
            "trend_status": trend_doc["trend_status"],
        }
        history_ops.append({
            "type": "upsert",
            "filter": {"entity_type": "skill", "entity_id": slug, "measurement_date": today_str},
            "set": hist_doc,
            "set_on_insert": {"snapshot_id": f"skill-{slug}-{today_str}"},
        })

    # 4. Prepare CareerRoles derived from live Indian opportunities
    from cie.normalization import slugify
    top_roles = sorted(role_acc.values(), key=lambda r: (r["primary_city_count"], r["count"]), reverse=True)[:80]
    for r in top_roles:
        r_slug = slugify(r["role_name"])
        top_req_skills = [k for k, _ in sorted(r["skills"].items(), key=lambda x: x[1], reverse=True)[:8]]
        top_cities = [k for k, _ in sorted(r["cities"].items(), key=lambda x: x[1], reverse=True)[:4]]
        role_doc = {
            "role_id": r_slug,
            "role_name": r["role_name"],
            "normalized_name": r["role_name"].lower(),
            "category": r["category"],
            "industry": r["industry"],
            "experience_level": r["experience_level"],
            "required_skills": top_req_skills,
            "opportunity_count": r["count"],
            "primary_city_count": r["primary_city_count"],
            "top_cities": top_cities,
            "demand_level": "High" if r["count"] >= 3 else "Medium",
            "source_ids": list(r["source_ids"]),
            "last_updated": now.isoformat(),
        }
        role_ops.append({
            "type": "upsert",
            "filter": {"role_id": r_slug},
            "set": role_doc,
        })

    # 5. Prepare industry & geo daily history snapshots for Drishtikon
    industry_counts: Dict[str, int] = defaultdict(int)
    geo_counts: Dict[str, int] = defaultdict(int)
    for opp in relevant_opps:
        industry_counts[opp.get("industry") or "Software Engineering"] += 1
        for pc in opp.get("primary_cities") or []:
            geo_counts[pc] += 1
        if opp.get("geo_tier") == "tier_3_india_remote":
            geo_counts["Remote (India-Eligible)"] += 1
        elif opp.get("geo_tier") in ("tier_2_maharashtra", "tier_2_india"):
            geo_counts["Other India Cities"] += 1

    for ind, cnt in industry_counts.items():
        ind_id = slugify(ind)
        history_ops.append({
            "type": "upsert",
            "filter": {"entity_type": "industry", "entity_id": ind_id, "measurement_date": today_str},
            "set": {
                "entity_id": ind_id,
                "entity_type": "industry",
                "entity_name": ind,
                "score": float(cnt),
                "mention_count": cnt,
                "measurement_date": today_str,
                "measured_at": now.isoformat(),
                "supporting_data": {"active_opportunities": cnt},
                "confidence_score": 0.9 if cnt >= 3 else 0.5,
                "confidence_level": "High confidence" if cnt >= 3 else "Moderate confidence",
                "trend_status": "Stable",
            },
            "set_on_insert": {"snapshot_id": f"ind-{ind_id}-{today_str}"},
        })

    for geo_label, cnt in geo_counts.items():
        geo_id = slugify(geo_label)
        history_ops.append({
            "type": "upsert",
            "filter": {"entity_type": "market_geo", "entity_id": geo_id, "measurement_date": today_str},
            "set": {
                "entity_id": geo_id,
                "entity_type": "market_geo",
                "entity_name": geo_label,
                "score": float(cnt),
                "mention_count": cnt,
                "measurement_date": today_str,
                "measured_at": now.isoformat(),
                "supporting_data": {"active_opportunities": cnt},
                "confidence_score": 0.9 if cnt >= 3 else 0.6,
                "confidence_level": "High confidence" if cnt >= 3 else "Moderate confidence",
                "trend_status": "Stable",
            },
            "set_on_insert": {"snapshot_id": f"geo-{geo_id}-{today_str}"},
        })

    # 6. Generate data-backed Career Intelligence Highlights (derived strictly from stored counts)
    scored_trends = [t for t in computed_trends if t.get("current_score") is not None]
    scored_trends.sort(key=lambda t: t["current_score"], reverse=True)

    for t in scored_trends[:3]:
        sig_id = f"highlight-top-{t['skill_id']}-{today_str}"
        highlight_ops.append({
            "type": "upsert",
            "filter": {"signal_id": sig_id},
            "set": {
                "signal_id": sig_id,
                "title": f"{t['skill_name']} ranks among top demanded skills ({t['current_score']}/100)",
                "signal_type": "rising_skill" if t["trend_status"] in ("Growing", "Emerging") else "market_shift",
                "summary": (
                    f"Observed across {t['demand_signals']['source_count']} independent sources with "
                    f"{t['demand_signals']['job_mentions']} active job listings and "
                    f"{t['demand_signals']['ecosystem_mentions']} developer ecosystem signals ({t['confidence_level']})."
                ),
                "related_skills": [t["skill_name"]],
                "evidence": t["demand_signals"],
                "source_id": "cie_trend_engine",
                "source_name": "Sankalp Trend Scoring Engine",
                "original_url": None,
                "detected_at": now.isoformat(),
            },
        })

    scoring_compute_ms = int((time.monotonic() - t_score_start) * 1000)

    # Flush all scoring writes in parallel batches
    t_write_start = time.monotonic()
    await asyncio.gather(
        bulk_write_ops(db.skill_trends, skill_trend_ops),
        bulk_write_ops(db.career_skills, career_skill_ops),
        bulk_write_ops(db.trend_history, history_ops),
        bulk_write_ops(db.career_roles, role_ops),
        bulk_write_ops(db.emerging_signals, highlight_ops),
    )
    db_write_ms = int((time.monotonic() - t_write_start) * 1000)
    total_scoring_ms = int((time.monotonic() - t_score_start) * 1000)

    logger.info(
        f"CIE scoring complete: skills_scored={len(scored_trends)}, roles={len(top_roles)}, "
        f"history_ops={len(history_ops)}, compute_ms={scoring_compute_ms}, db_write_ms={db_write_ms}, total_ms={total_scoring_ms}"
    )

    return {
        "status": "completed",
        "calculation_date": today_str,
        "skills_scored": len(scored_trends),
        "skills_insufficient_data": len(computed_trends) - len(scored_trends),
        "history_snapshots_written": len(history_ops),
        "roles_updated": len(top_roles),
        "scoring_duration_ms": scoring_compute_ms,
        "db_write_duration_ms": db_write_ms,
        "total_duration_ms": total_scoring_ms,
    }
