import logging
from typing import Dict, Any, List, Optional
from db import (
    fetch_jobs_from_db,
    fetch_skills_from_db,
    fetch_courses_from_db,
    fetch_interest_mappings_from_db,
    get_db,
)
from cie.normalization import normalize_skill_name
from cie.engine import get_market_signal_lookup

logger = logging.getLogger("sankalp.scoring")

def calculate_academic_eligibility(
    marks_10th: float = 75.0,
    marks_12th: float = 75.0,
    gpa: float = 7.0,
    backlogs: int = 0
) -> float:
    """
    Calculate deterministic academic eligibility score E on a 0-10 scale.
    """
    if marks_12th >= 80:
        base_score = 7.5
    elif marks_12th >= 60:
        base_score = 6.0
    elif marks_12th >= 40:
        base_score = 4.0
    else:
        base_score = 2.0

    # 10th standard weight
    if marks_10th >= 85:
        base_score += 1.0
    elif marks_10th >= 65:
        base_score += 0.5

    # GPA weight
    if gpa >= 8.5:
        base_score += 1.5
    elif gpa >= 7.0:
        base_score += 1.0
    elif gpa >= 6.0:
        base_score += 0.5

    # Backlogs penalty
    if backlogs > 3:
        base_score -= 2.0
    elif backlogs > 0:
        base_score -= 1.0

    return max(0.0, min(10.0, round(base_score, 2)))


def calculate_interest_score(
    domain: str,
    job: Dict[str, Any],
    interest_mappings: Dict[str, List[str]]
) -> float:
    """
    Calculate interest alignment score I (0-10) using MongoDB interest mappings.
    """
    domain_clean = (domain or "").strip().lower()
    job_title = job.get("job_title", "").lower()
    job_category = job.get("category", "").lower()

    if not domain_clean:
        return 5.0

    # 1. Direct match in interest mappings
    for mapped_domain, roles in interest_mappings.items():
        if domain_clean in mapped_domain.lower() or mapped_domain.lower() in domain_clean:
            for role in roles:
                if role.lower() == job_title or role.lower() in job_title or job_title in role.lower():
                    return 10.0
            if any(domain_clean in r.lower() for r in roles):
                return 8.5

    # 2. Category match
    if domain_clean in job_category or any(w in job_category for w in domain_clean.split()):
        return 8.0

    # 3. Title keyword match
    if any(w in job_title for w in domain_clean.split() if len(w) > 3):
        return 7.0

    return 3.5


def _canonical_skill_set(skills: List[str]) -> set:
    result = set()
    for s in skills or []:
        if not s:
            continue
        slug, canon, _ = normalize_skill_name(str(s))
        if slug:
            result.add(slug)
        if canon:
            result.add(canon.lower())
        result.add(str(s).strip().lower())
    return result


def calculate_skill_possession_score(
    user_skills: List[str],
    job_required_skills: List[str]
) -> float:
    """
    Calculate skill possession score S_pos (0-10) using canonical alias matching.
    """
    if not job_required_skills:
        return 6.0
    if not user_skills:
        # Neutral baseline when user hasn't declared skills in recommendation form
        return 5.0

    user_skills_norm = _canonical_skill_set(user_skills)
    matched = 0
    valid_req = [s for s in job_required_skills if s and str(s).strip()]
    for js in valid_req:
        slug, canon, _ = normalize_skill_name(str(js))
        if str(js).strip().lower() in user_skills_norm or slug in user_skills_norm or canon.lower() in user_skills_norm:
            matched += 1
    ratio = matched / len(valid_req) if valid_req else 0.0
    return round(ratio * 10.0, 2)


def calculate_course_coverage_score(
    missing_skills: List[str],
    available_courses: List[Dict[str, Any]]
) -> float:
    """
    Calculate course coverage score S_course (0-10) based on MongoDB courses.
    """
    if not missing_skills:
        return 10.0

    missing_lower = {s.lower() for s in missing_skills}
    covered_skills = set()

    for c in available_courses:
        skills_covered = [s.lower() for s in c.get("skills_covered", [])]
        for sk in skills_covered:
            if sk in missing_lower:
                covered_skills.add(sk)

    ratio = len(covered_skills) / len(missing_lower) if missing_lower else 1.0
    return round(ratio * 10.0, 2)


def calculate_location_score(
    preferred_city: Optional[str],
    job_cities: List[str]
) -> float:
    """
    Calculate location / remote compatibility score L (0-10).
    """
    if not preferred_city or not job_cities:
        return 8.0  # Flexible default
    
    city_clean = preferred_city.strip().lower()
    if city_clean in ["any", "all", "remote", "flexible"]:
        return 10.0

    for jc in job_cities:
        if city_clean in jc.lower() or jc.lower() in city_clean:
            return 10.0

    return 6.5


async def evaluate_career_recommendations(
    marks_10th: float,
    marks_12th: float,
    gpa: float,
    backlogs: int,
    domain: str,
    user_skills: Optional[List[str]] = None,
    preferred_city: Optional[str] = None,
    budget: Optional[float] = None,
    time_availability: Optional[str] = None,
    future_goals: Optional[str] = None,
    db: Any = None,
) -> Dict[str, Any]:
    """
    Execute deterministic career evaluation according to Sankalp Margadarshak specification:
    career_score = 0.45 * S_pos + 0.15 * S_course + 0.15 * E + 0.15 * I + 0.10 * L

    Enriches recommendations with live Career Intelligence Engine (CIE) market signals
    while keeping personal suitability distinct from market demand.
    Gracefully falls back to catalog intelligence if live CIE data is unavailable.
    """
    jobs = await fetch_jobs_from_db(include_unpublished=False)
    courses = await fetch_courses_from_db(include_unpublished=False)
    interest_mappings = await fetch_interest_mappings_from_db()
    market_lookup = await get_market_signal_lookup(db=db)

    E = calculate_academic_eligibility(marks_10th, marks_12th, gpa, backlogs)
    effective_preferred_city = preferred_city.strip() if preferred_city and preferred_city.strip() else "Pune"
    user_skills_list = user_skills or []
    user_skills_norm = _canonical_skill_set(user_skills_list)

    # Filter courses by budget if specified
    budget_courses = courses
    if budget is not None:
        affordable = [c for c in courses if (c.get("fees") or 0) <= budget]
        if affordable:
            budget_courses = affordable

    scored_careers = []
    market_available = bool(market_lookup.get("available"))
    skills_signals_map = market_lookup.get("skills", {})
    roles_signals_map = market_lookup.get("roles", {})

    for job in jobs:
        req_skills = job.get("skills_required", [])
        possessed = []
        missing = []
        if user_skills_list:
            for s in req_skills:
                slug, canon, _ = normalize_skill_name(str(s))
                if str(s).strip().lower() in user_skills_norm or slug in user_skills_norm or canon.lower() in user_skills_norm:
                    possessed.append(s)
                else:
                    missing.append(s)
        else:
            missing = list(req_skills)

        S_pos = calculate_skill_possession_score(user_skills_list, req_skills)
        S_course = calculate_course_coverage_score(missing, budget_courses)
        I = calculate_interest_score(domain, job, interest_mappings)
        L = calculate_location_score(effective_preferred_city, job.get("city", []))

        # Margadarshak deterministic personal suitability formula (preserved)
        career_score = (0.45 * S_pos) + (0.15 * S_course) + (0.15 * E) + (0.15 * I) + (0.10 * L)
        match_percentage = min(100.0, max(10.0, round(career_score * 10.0, 1)))

        # Gather live market evidence (kept separate from personal suitability score)
        in_demand_skills = []
        skill_scores_found = []
        for req in req_skills:
            slug, canon, _ = normalize_skill_name(str(req))
            sig = skills_signals_map.get(slug) or skills_signals_map.get(canon.lower())
            if sig and sig.get("current_score") is not None:
                in_demand_skills.append({
                    "skill": sig.get("skill_name", req),
                    "score": sig.get("current_score"),
                    "trend_status": sig.get("trend_status"),
                    "confidence_level": sig.get("confidence_level"),
                    "job_mentions": sig.get("demand_signals", {}).get("job_mentions", 0),
                })
                skill_scores_found.append(float(sig["current_score"]))

        role_sig = roles_signals_map.get(job.get("job_title", "").lower())
        live_opp_count = role_sig.get("opportunity_count", 0) if role_sig else 0
        primary_city_count = role_sig.get("primary_city_count", 0) if role_sig else 0
        top_role_cities = role_sig.get("top_cities", []) if role_sig else []
        avg_market_skill_score = round(sum(skill_scores_found) / len(skill_scores_found), 1) if skill_scores_found else None

        # Suggest learning sequence prioritizing missing skills with strongest market signals
        def _skill_priority(sk_name: str) -> float:
            slug, canon, _ = normalize_skill_name(str(sk_name))
            sig = skills_signals_map.get(slug) or skills_signals_map.get(canon.lower())
            return float(sig.get("current_score") or 0.0) if sig else 0.0

        ordered_missing = sorted(missing, key=_skill_priority, reverse=True)
        suggested_sequence = []
        for idx, msk in enumerate(ordered_missing[:4], start=1):
            slug, canon, _ = normalize_skill_name(str(msk))
            matching_course = next(
                (
                    c for c in budget_courses
                    if any(normalize_skill_name(cs)[0] == slug for cs in c.get("skills_covered", []))
                ),
                None,
            )
            step_item = {
                "step": idx,
                "skill": msk,
                "market_score": _skill_priority(msk) or None,
                "recommended_course": matching_course.get("course_name") if matching_course else None,
                "course_fees": matching_course.get("fees") if matching_course else None,
            }
            suggested_sequence.append(step_item)

        # Build concise, honest explanation
        reasons = []
        if I >= 8.0:
            reasons.append(f"Aligns strongly with your target domain ({domain})")
        elif I >= 6.5:
            reasons.append(f"Matches keywords in your career focus ({domain})")
        else:
            reasons.append(f"Offers transferable overlap with {job.get('category', 'technology')}")

        if user_skills_list:
            reasons.append(f"you already hold {len(possessed)}/{len(req_skills)} core skills")
        if E >= 7.5:
            reasons.append(f"your academic profile ({E}/10) meets eligibility expectations")
        if budget is not None:
            reasons.append(f"upskilling options fit within ₹{int(budget):,} budget")
        if time_availability:
            reasons.append(f"compatible with a {time_availability} preparation window")
        if future_goals and any(w in job.get("job_title", "").lower() for w in future_goals.lower().split() if len(w) > 3):
            reasons.append("directly reflects your stated aspirations")

        if market_available:
            city_note = ""
            if effective_preferred_city and top_role_cities and any(effective_preferred_city.lower() in c.lower() for c in top_role_cities):
                city_note = f" including active demand in {effective_preferred_city}"
            elif primary_city_count:
                city_note = f" ({primary_city_count} in Pune/Bengaluru/Mumbai)"
            evidence_summary = (
                f"{len(in_demand_skills)} required skills show active Indian CIE demand signals"
                + (f" (avg market score {avg_market_skill_score}/100)" if avg_market_skill_score else "")
                + (f"; {live_opp_count} matching Indian listings observed{city_note}." if live_opp_count else ".")
            )
        else:
            evidence_summary = (
                "Live Career Intelligence feed unavailable; evaluated using Sankalp's curated role catalog "
                f"({job.get('demand_level', 'Medium')} baseline demand)."
            )

        scored_careers.append({
            "job": job,
            "score": round(career_score, 2),
            "match_percentage": match_percentage,
            "metrics": {
                "S_pos": S_pos,
                "S_course": S_course,
                "E": E,
                "I": I,
                "L": L
            },
            "personal_suitability_score": match_percentage,
            "market_demand": {
                "market_data_available": market_available,
                "avg_skill_demand_score": avg_market_skill_score,
                "live_opportunity_count": live_opp_count,
                "catalog_demand_level": job.get("demand_level", "Medium"),
                "in_demand_skills": in_demand_skills,
                "supporting_evidence": evidence_summary,
            },
            "explanation": {
                "why_relevant": "; ".join(reasons) + ".",
                "possessed_skills": possessed,
                "missing_skills": missing,
                "suggested_learning_sequence": suggested_sequence,
            },
        })

    scored_careers.sort(key=lambda x: (x["score"], x["match_percentage"]), reverse=True)
    top_careers = scored_careers[:3]

    return {
        "academic_score": E,
        "recommendations": top_careers,
        "total_analyzed": len(scored_careers),
        "market_intelligence_available": market_available,
        "market_intelligence_notice": (
            None
            if market_available
            else "Current external market intelligence could not be retrieved; using deterministic catalog baseline."
        ),
        "freshness": market_lookup.get("freshness"),
    }


async def generate_four_stage_roadmap(
    domain: str,
    target_job_id: Optional[int] = None,
    budget: Optional[float] = None,
    time_availability: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Generate the 4-Stage Margadarshak Career Roadmap:
    - Stage 1: Foundation (Prerequisites, core concepts, beginner tools)
    - Stage 2: Learning (Specialized courses, core languages & frameworks)
    - Stage 3: Projects (Hands-on portfolio projects, industry implementations)
    - Stage 4: Job Preparation (Interview prep, resume building, certifications, mock tests)
    """
    jobs = await fetch_jobs_from_db(include_unpublished=False)
    courses = await fetch_courses_from_db(include_unpublished=False)
    market_lookup = await get_market_signal_lookup()

    matching_job = None
    if target_job_id:
        matching_job = next((j for j in jobs if j.get("job_id") == target_job_id), None)

    if not matching_job and domain:
        domain_lower = domain.lower()
        matching_job = next(
            (j for j in jobs if domain_lower in j.get("category", "").lower() or domain_lower in j.get("job_title", "").lower()),
            None
        )

    if not matching_job:
        matching_job = jobs[0] if jobs else {
            "job_id": 1,
            "job_title": "Data Analyst",
            "category": "Data Science",
            "skills_required": ["SQL", "Python", "Excel"]
        }

    required_skills = list(matching_job.get("skills_required", ["Core Foundations"]))
    role_title = matching_job.get("job_title", "Professional")

    # Prioritize courses fitting optional budget, then covering required skills
    candidate_courses = courses
    if budget is not None:
        within_budget = [c for c in courses if (c.get("fees") or 0) <= budget]
        if within_budget:
            candidate_courses = within_budget

    relevant_courses = [
        c for c in candidate_courses
        if any(sk.lower() in [s.lower() for s in c.get("skills_covered", [])] for sk in required_skills)
    ]
    if not relevant_courses:
        relevant_courses = candidate_courses[:6]

    course_names = [c["course_name"] for c in relevant_courses]

    # Partition skills across 4 stages
    n = len(required_skills)
    s1_skills = required_skills[:max(1, n // 3)]
    s2_skills = required_skills[max(1, n // 3):max(2, 2 * n // 3)] or required_skills[:2]
    s3_skills = required_skills[max(2, 2 * n // 3):] or required_skills[-2:]
    s4_skills = ["Mock Interviews", "System Design & Portfolio", "Technical Assessment"]

    roadmap = {
        "career": role_title,
        "job_id": matching_job.get("job_id"),
        "total_duration_months": 12,
        "stages_count": 4,
        "market_intelligence_available": bool(market_lookup.get("available")),
        "time_availability": time_availability,
        "levels": [
            {
                "level": "Stage 1: Foundation",
                "stage_name": "Foundation",
                "duration_weeks": 8,
                "skills": s1_skills,
                "courses": course_names[:2] if len(course_names) >= 2 else ["Foundational Course"],
                "projects": [f"Basic {role_title} Starter Lab", "Environment & Tooling Setup"],
                "certifications": [course_names[0]] if course_names else ["Foundational Certificate"]
            },
            {
                "level": "Stage 2: Learning",
                "stage_name": "Learning",
                "duration_weeks": 12,
                "skills": s2_skills,
                "courses": course_names[2:4] if len(course_names) >= 4 else (course_names[:1] or ["Specialization Course"]),
                "projects": [f"Industry-standard {role_title} Module", "Real-world Dataset Pipeline"],
                "certifications": [course_names[1]] if len(course_names) > 1 else ["Specialized Certificate"]
            },
            {
                "level": "Stage 3: Projects",
                "stage_name": "Projects",
                "duration_weeks": 10,
                "skills": s3_skills,
                "courses": course_names[4:6] if len(course_names) >= 6 else (course_names[1:2] or ["Advanced Project Workshop"]),
                "projects": [f"Full-scale {role_title} Capstone Project", "Public Open-Source Showcase"],
                "certifications": ["Capstone Completion Certificate"]
            },
            {
                "level": "Stage 4: Job Preparation",
                "stage_name": "Job Preparation",
                "duration_weeks": 6,
                "skills": s4_skills,
                "courses": ["Resume & Portfolio Optimization", "Technical Interview Masterclass"],
                "projects": ["Portfolio Website Deployment", "Target Company Case Study"],
                "certifications": ["Verified Sankalp Career Readiness Badge"]
            }
        ]
    }

    return roadmap
