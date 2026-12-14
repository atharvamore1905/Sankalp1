"""
Geographic Relevance, Normalization & India Eligibility Classifier for Sankalp CIE.

Priority Hierarchy:
  Tier 1 (Primary): Pune (100), Bengaluru (95), Mumbai (90)
  Tier 2 (Secondary): Other Maharashtra (75), Other Major Indian Cities / Pan-India (65)
  Tier 3 (Remote): Explicit India Remote (55), Explicit Worldwide/Anywhere without country restrictions (45)
  Excluded: International-only (0), Unverified / bare 'Remote' (0)

Never treats bare "Remote" or "APAC" without India as proof of India eligibility.
Preserves raw_location for auditing.
"""

import re
from typing import Dict, Any, List, Optional, Tuple

# Primary Tier 1 cities & normalized variants
_PRIMARY_CITY_VARIANTS: List[Tuple[re.Pattern, str, str, int]] = [
    (
        re.compile(r"\b(pune|poona|hinjewadi|kharadi|magarpatta|baner|wakad|pimpri[\s-]?chinchwad|pcmc)\b", re.IGNORECASE),
        "Pune",
        "Maharashtra",
        100,
    ),
    (
        re.compile(r"\b(bengaluru|bangalore|blr|whitefield|electronic city|koramangala|indiranagar)\b", re.IGNORECASE),
        "Bengaluru",
        "Karnataka",
        95,
    ),
    (
        re.compile(r"\b(mumbai|bombay|navi mumbai|thane|bandra|andheri|lower parel|powai|worli|bkc)\b", re.IGNORECASE),
        "Mumbai",
        "Maharashtra",
        90,
    ),
]

FOCUS_CITY_ORDER = ("Pune", "Mumbai", "Bengaluru", "Hyderabad")

# Tier 2a: Other Maharashtra cities
_OTHER_MAHARASHTRA_PATTERNS: List[Tuple[re.Pattern, str]] = [
    (re.compile(r"\bnagpur\b", re.IGNORECASE), "Nagpur"),
    (re.compile(r"\bnashik\b", re.IGNORECASE), "Nashik"),
    (re.compile(r"\b(aurangabad|chhatrapati sambhajinagar)\b", re.IGNORECASE), "Chhatrapati Sambhajinagar"),
    (re.compile(r"\bkolhapur\b", re.IGNORECASE), "Kolhapur"),
    (re.compile(r"\bsolapur\b", re.IGNORECASE), "Solapur"),
    (re.compile(r"\bamravati\b", re.IGNORECASE), "Amravati"),
    (re.compile(r"\bjalgaon\b", re.IGNORECASE), "Jalgaon"),
    (re.compile(r"\bsangli\b", re.IGNORECASE), "Sangli"),
    (re.compile(r"\bsatara\b", re.IGNORECASE), "Satara"),
    (re.compile(r"\bmaharashtra\b", re.IGNORECASE), "Maharashtra"),
]

# Tier 2b: Other major Indian cities & states
_OTHER_INDIA_CITY_PATTERNS: List[Tuple[re.Pattern, str, str]] = [
    (re.compile(r"\b(hyderabad|secunderabad)\b", re.IGNORECASE), "Hyderabad", "Telangana"),
    (re.compile(r"\bchennai\b", re.IGNORECASE), "Chennai", "Tamil Nadu"),
    (re.compile(r"\bcoimbatore\b", re.IGNORECASE), "Coimbatore", "Tamil Nadu"),
    (re.compile(r"\b(new delhi|delhi[\s-]?ncr|delhi)\b", re.IGNORECASE), "Delhi NCR", "Delhi"),
    (re.compile(r"\b(gurugram|gurgaon)\b", re.IGNORECASE), "Gurugram", "Haryana"),
    (re.compile(r"\b(greater noida|noida)\b", re.IGNORECASE), "Noida", "Uttar Pradesh"),
    (re.compile(r"\bghaziabad\b", re.IGNORECASE), "Ghaziabad", "Uttar Pradesh"),
    (re.compile(r"\bfaridabad\b", re.IGNORECASE), "Faridabad", "Haryana"),
    (re.compile(r"\bkolkata\b", re.IGNORECASE), "Kolkata", "West Bengal"),
    (re.compile(r"\bahmedabad\b", re.IGNORECASE), "Ahmedabad", "Gujarat"),
    (re.compile(r"\bgandhinagar\b", re.IGNORECASE), "Gandhinagar", "Gujarat"),
    (re.compile(r"\bsurat\b", re.IGNORECASE), "Surat", "Gujarat"),
    (re.compile(r"\bvadodara\b", re.IGNORECASE), "Vadodara", "Gujarat"),
    (re.compile(r"\bjaipur\b", re.IGNORECASE), "Jaipur", "Rajasthan"),
    (re.compile(r"\bkochi\b", re.IGNORECASE), "Kochi", "Kerala"),
    (re.compile(r"\bthiruvananthapuram\b", re.IGNORECASE), "Thiruvananthapuram", "Kerala"),
    (re.compile(r"\bindore\b", re.IGNORECASE), "Indore", "Madhya Pradesh"),
    (re.compile(r"\bbhopal\b", re.IGNORECASE), "Bhopal", "Madhya Pradesh"),
    (re.compile(r"\bchandigarh\b", re.IGNORECASE), "Chandigarh", "Chandigarh"),
    (re.compile(r"\bmohali\b", re.IGNORECASE), "Mohali", "Punjab"),
    (re.compile(r"\bbhubaneswar\b", re.IGNORECASE), "Bhubaneswar", "Odisha"),
    (re.compile(r"\bvisakhapatnam\b", re.IGNORECASE), "Visakhapatnam", "Andhra Pradesh"),
    (re.compile(r"\blucknow\b", re.IGNORECASE), "Lucknow", "Uttar Pradesh"),
    (re.compile(r"\bkarnataka\b", re.IGNORECASE), "Karnataka", "Karnataka"),
    (re.compile(r"\btelangana\b", re.IGNORECASE), "Telangana", "Telangana"),
    (re.compile(r"\btamil nadu\b", re.IGNORECASE), "Tamil Nadu", "Tamil Nadu"),
]

# Explicit non-India countries/regions/cities (must NOT confuse 'Indiana' with 'India')
_INDIA_TOKEN_RE = re.compile(r"(?:\bindia\b|,\s*in\b|\(\s*in\s*\))", re.IGNORECASE)

_INTERNATIONAL_PATTERNS: List[Tuple[re.Pattern, str]] = [
    (re.compile(r"\b(usa|u\.s\.a\.|united states|u\.s\.|california|new york|texas|seattle|san francisco|austin|boston|chicago|atlanta|denver|indiana|florida|virginia|north carolina|washington,\s*dc)\b", re.IGNORECASE), "US"),
    (re.compile(r"\b(germany|deutschland|berlin|munich|münchen|hamburg|frankfurt|cologne|köln|stuttgart|düsseldorf|bergisch gladbach|karlsruhe|leipzig|dresden)\b|\(m/w/d\)|\(f/m/d\)|\(w/m/d\)|\(m/f/d\)", re.IGNORECASE), "DE"),
    (re.compile(r"\b(united kingdom|uk|london|manchester|edinburgh|bristol|england|scotland)\b", re.IGNORECASE), "UK"),
    (re.compile(r"\b(canada|toronto|vancouver|montreal|ottawa|calgary)\b", re.IGNORECASE), "CA"),
    (re.compile(r"\b(emea|europe|european union|eu only|dach|france|paris|spain|madrid|barcelona|netherlands|amsterdam|italy|milan|ireland|dublin|poland|warsaw|switzerland|zurich|austria|vienna|sweden|stockholm)\b", re.IGNORECASE), "EU"),
    (re.compile(r"\b(australia|sydney|melbourne|new zealand|singapore|japan|tokyo|korea|china|brazil|latam|mexico|uae|dubai|israel)\b", re.IGNORECASE), "INTL"),
]

_WORLDWIDE_EXPLICIT_RE = re.compile(r"\b(worldwide|anywhere|global remote|work from anywhere)\b", re.IGNORECASE)
_REMOTE_RE = re.compile(r"\b(remote|wfh|work from home|telecommute)\b", re.IGNORECASE)
_HYBRID_RE = re.compile(r"\bhybrid\b", re.IGNORECASE)
_ONSITE_RE = re.compile(r"\b(onsite|on-site|in-office|in office)\b", re.IGNORECASE)


def infer_work_mode(
    raw_location: Optional[str] = None,
    workplace_type: Optional[str] = None,
    remote_flag: Optional[bool] = None,
    title: Optional[str] = None,
) -> str:
    wtype = (workplace_type or "").strip().lower()
    if wtype == "hybrid":
        return "Hybrid"
    if wtype == "remote":
        return "Remote"
    if wtype in ("onsite", "on-site"):
        return "Onsite"

    loc_blob = f"{raw_location or ''} {title or ''}"
    if _HYBRID_RE.search(loc_blob):
        return "Hybrid"
    if remote_flag is True or _REMOTE_RE.search(loc_blob) or _WORLDWIDE_EXPLICIT_RE.search(raw_location or ""):
        return "Remote"
    if _ONSITE_RE.search(loc_blob):
        return "Onsite"
    if raw_location and raw_location.strip():
        return "Onsite"
    return "Unspecified"


def classify_location(
    raw_location: Optional[str],
    raw_country: Optional[str] = None,
    workplace_type: Optional[str] = None,
    remote_flag: Optional[bool] = None,
    title: Optional[str] = None,
    description: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Classify an opportunity's geographic location and India eligibility.

    Uses structured location/country fields first; uses title/description only
    for corroborating work_mode or explicit India restrictions, never treating
    bare 'Remote' as India-eligible.
    """
    loc_clean = (raw_location or "").strip()
    country_hint = (raw_country or "").strip().upper()
    title_clean = (title or "").strip()

    work_mode = infer_work_mode(
        raw_location=loc_clean,
        workplace_type=workplace_type,
        remote_flag=remote_flag,
        title=title_clean,
    )

    # Multi-location strings can be separated by ';' or '|' (e.g. "Remote, Canada; Remote, India")
    segments = [seg.strip() for seg in re.split(r"[;|]", loc_clean) if seg.strip()]
    if not segments and loc_clean:
        segments = [loc_clean]

    matched_primary: List[Tuple[str, str, int]] = []
    matched_mh: List[str] = []
    matched_other_in: List[Tuple[str, str]] = []
    has_india_country = country_hint == "IN" or bool(_INDIA_TOKEN_RE.search(loc_clean))
    has_worldwide = bool(_WORLDWIDE_EXPLICIT_RE.search(loc_clean))
    intl_codes: List[str] = []

    for seg in segments:
        seg_primary = False
        for pat, city_name, state_name, score in _PRIMARY_CITY_VARIANTS:
            if pat.search(seg):
                matched_primary.append((city_name, state_name, score))
                seg_primary = True
        if not seg_primary:
            for pat, mh_city in _OTHER_MAHARASHTRA_PATTERNS:
                if pat.search(seg):
                    matched_mh.append(mh_city)
            for pat, in_city, in_state in _OTHER_INDIA_CITY_PATTERNS:
                if pat.search(seg):
                    matched_other_in.append((in_city, in_state))

        for pat, code in _INTERNATIONAL_PATTERNS:
            if pat.search(seg):
                intl_codes.append(code)

    # Also check title for explicit Indian city or German (m/w/d) marker when structured location is generic
    if not matched_primary and not matched_mh and not matched_other_in:
        for pat, city_name, state_name, score in _PRIMARY_CITY_VARIANTS:
            if pat.search(title_clean):
                matched_primary.append((city_name, state_name, score))
        for pat, in_city, in_state in _OTHER_INDIA_CITY_PATTERNS:
            if pat.search(title_clean):
                matched_other_in.append((in_city, in_state))
        if not intl_codes:
            for pat, code in _INTERNATIONAL_PATTERNS:
                if pat.search(title_clean):
                    intl_codes.append(code)

    # Track all target focus cities present across segments (Pune, Mumbai, Bengaluru, Hyderabad)
    tracked_cities: List[str] = []
    for cname, _, _ in matched_primary:
        if cname not in tracked_cities:
            tracked_cities.append(cname)
    for in_city, _ in matched_other_in:
        if in_city == "Hyderabad" and "Hyderabad" not in tracked_cities:
            tracked_cities.append("Hyderabad")

    # Case 1: Tier 1 Primary Cities (Pune > Bengaluru > Mumbai)
    if matched_primary:
        # Pick highest-priority Tier 1 city if multiple (Pune=100, Bengaluru=95, Mumbai=90)
        matched_primary.sort(key=lambda x: x[2], reverse=True)
        top_city, top_state, top_score = matched_primary[0]
        cities_list = list(dict.fromkeys([c for c, _, _ in matched_primary]))
        display_cities = tracked_cities if tracked_cities else cities_list
        display_loc = f"{top_city}, {top_state}" if len(display_cities) == 1 else f"{', '.join(display_cities)}, India"
        if work_mode == "Remote":
            display_loc = f"{top_city} (Remote)"
        elif work_mode == "Hybrid":
            display_loc = f"{top_city} (Hybrid)"
        return {
            "raw_location": loc_clean or "Unspecified",
            "location": display_loc,
            "city": top_city,
            "primary_cities": cities_list,
            "tracked_cities": tracked_cities,
            "state": top_state,
            "country": "India",
            "country_code": "IN",
            "work_mode": work_mode,
            "india_eligible": True,
            "geo_tier": "tier_1_primary",
            "geo_score": top_score,
            "location_verified": True,
        }

    # Case 2: Tier 2a Other Maharashtra
    if matched_mh:
        mh_city = matched_mh[0]
        return {
            "raw_location": loc_clean or "Maharashtra, India",
            "location": f"{mh_city}, Maharashtra" if mh_city != "Maharashtra" else "Maharashtra, India",
            "city": mh_city if mh_city != "Maharashtra" else None,
            "primary_cities": [],
            "tracked_cities": tracked_cities,
            "state": "Maharashtra",
            "country": "India",
            "country_code": "IN",
            "work_mode": work_mode,
            "india_eligible": True,
            "geo_tier": "tier_2_maharashtra",
            "geo_score": 75,
            "location_verified": True,
        }

    # Case 2b: Tier 2b Other Major Indian Cities
    if matched_other_in:
        in_city, in_state = matched_other_in[0]
        return {
            "raw_location": loc_clean or f"{in_city}, India",
            "location": f"{in_city}, {in_state}",
            "city": in_city,
            "primary_cities": [],
            "tracked_cities": tracked_cities,
            "state": in_state,
            "country": "India",
            "country_code": "IN",
            "work_mode": work_mode,
            "india_eligible": True,
            "geo_tier": "tier_2_india",
            "geo_score": 65,
            "location_verified": True,
        }

    # Case 3a: Explicit India country / India-Remote (e.g. "Remote - India", "India", "Remote, Canada; Remote, India")
    if has_india_country:
        is_remote = work_mode == "Remote"
        return {
            "raw_location": loc_clean or "India",
            "location": "Remote (India)" if is_remote else ("Hybrid (India)" if work_mode == "Hybrid" else "India"),
            "city": None,
            "primary_cities": [],
            "tracked_cities": [],
            "state": None,
            "country": "India",
            "country_code": "IN",
            "work_mode": work_mode if work_mode != "Unspecified" else ("Remote" if is_remote else "Unspecified"),
            "india_eligible": True,
            "geo_tier": "tier_3_india_remote" if is_remote else "tier_2_india",
            "geo_score": 55 if is_remote else 65,
            "location_verified": True,
        }

    # Case 3b: Explicit Worldwide / Anywhere WITHOUT non-India country restrictions
    if has_worldwide and not intl_codes:
        # Check description doesn't restrict to US-only / EU-only
        desc_low = (description or "").lower()
        restricted_phrases = ("us only", "usa only", "united states only", "uk only", "eu only", "must be located in the us", "authorized to work in the us", "residents of canada")
        if not any(rp in desc_low for rp in restricted_phrases):
            return {
                "raw_location": loc_clean or "Worldwide",
                "location": "Remote (India-Eligible / Global)",
                "city": None,
                "primary_cities": [],
                "tracked_cities": [],
                "state": None,
                "country": "Global",
                "country_code": "GLOBAL",
                "work_mode": "Remote",
                "india_eligible": True,
                "geo_tier": "tier_3_india_remote",
                "geo_score": 45,
                "location_verified": True,
            }

    # Case 4: International-only (Germany, USA, Canada, UK, EMEA, etc.)
    if intl_codes:
        return {
            "raw_location": loc_clean or intl_codes[0],
            "location": loc_clean or intl_codes[0],
            "city": None,
            "primary_cities": [],
            "tracked_cities": [],
            "state": None,
            "country": "International",
            "country_code": intl_codes[0],
            "work_mode": work_mode,
            "india_eligible": False,
            "geo_tier": "international",
            "geo_score": 0,
            "location_verified": True,
        }

    # Case 5: Bare "Remote" / "APAC" / empty / ambiguous -> unverified, NOT India-eligible
    return {
        "raw_location": loc_clean or "Unspecified",
        "location": loc_clean or "Location Unverified",
        "city": None,
        "primary_cities": [],
        "tracked_cities": [],
        "state": None,
        "country": "Unknown",
        "country_code": None,
        "work_mode": work_mode,
        "india_eligible": False,
        "geo_tier": "unverified",
        "geo_score": 0,
        "location_verified": False,
    }


def matches_city(opp: Dict[str, Any], city_name: str) -> bool:
    """Return True if opportunity is genuinely located in the requested Indian city."""
    target = city_name.strip().lower()
    tracked = {c.lower() for c in (opp.get("tracked_cities") or [])}
    primary = {c.lower() for c in (opp.get("primary_cities") or [])}
    direct = (opp.get("city") or "").strip().lower()
    return target in tracked or target in primary or direct == target


def is_india_wide_remote(opp: Dict[str, Any]) -> bool:
    """
    True only for remote roles explicitly open across India (or India-eligible global remote)
    without being pinned exclusively to a non-Pune Indian city.
    """
    return (
        opp.get("india_eligible") is True
        and opp.get("geo_tier") == "tier_3_india_remote"
        and opp.get("work_mode") == "Remote"
        and opp.get("city") is None
    )


def is_pune_default_eligible(opp: Dict[str, Any]) -> bool:
    """
    Pune default feed eligibility:
    1) Pune-based opportunities (Onsite, Hybrid, or Remote in Pune)
    2) India-wide remote opportunities explicitly open to Pune / India candidates.
    Never mixes Mumbai, Bengaluru, Hyderabad, or other non-Pune city jobs.
    """
    return matches_city(opp, "Pune") or is_india_wide_remote(opp)


_TARGET_TRACK_INDUSTRIES = {
    "Artificial Intelligence": 12.0,
    "AI Product & Operations": 12.0,
    "Data Science / Analytics": 12.0,
    "Product & Business Analysis": 12.0,
    "Software Engineering": 9.0,
    "Web Development": 8.0,
    "Cloud / Infrastructure": 7.0,
    "Mobile Development": 7.0,
}

_TARGET_EARLY_CAREER_RE = re.compile(
    r"\b(ai|ml|genai|llm|machine learning|software|developer|engineer|data|analytics|analyst|product|business analyst|intern|internship|junior|graduate|entry|fresher|associate)\b",
    re.IGNORECASE,
)


def compute_opportunity_rank_score(
    opp: Dict[str, Any],
    search_query: Optional[str] = None,
    skill_query: Optional[str] = None,
    target_city: Optional[str] = "pune",
) -> float:
    """
    Composite ranking score balancing geographic priority (Pune-first default,
    onsite/hybrid above remote within city), early-career/domain relevance,
    freshness, and source quality.
    """
    tcity = (target_city or "pune").strip().lower()
    wmode = opp.get("work_mode") or "Unspecified"

    # 1. Geographic priority component (0-100)
    if tcity == "pune":
        if matches_city(opp, "Pune"):
            if wmode == "Onsite":
                geo_score = 100.0
            elif wmode == "Hybrid":
                geo_score = 98.0
            elif wmode == "Remote":
                geo_score = 88.0
            else:
                geo_score = 95.0
        elif is_india_wide_remote(opp):
            geo_score = 52.0 if opp.get("country") == "India" else 44.0
        else:
            geo_score = float(opp.get("geo_score") or 0.0) * 0.4
    elif tcity in ("mumbai", "bengaluru", "hyderabad"):
        canon_city = tcity.title()
        if matches_city(opp, canon_city):
            geo_score = 100.0 if wmode == "Onsite" else (98.0 if wmode == "Hybrid" else 90.0)
        else:
            geo_score = float(opp.get("geo_score") or 0.0)
    else:
        geo_score = float(opp.get("geo_score") or 0.0)

    quality_score = float(opp.get("data_quality_score") or 0.5) * 100.0
    skills = opp.get("required_skills") or []

    # 2. Domain, skill & early-career relevance (0-100)
    relevance = min(76.0, 32.0 + len(skills) * 10.0)
    ind = opp.get("industry") or ""
    relevance += _TARGET_TRACK_INDUSTRIES.get(ind, 2.0)

    title_str = opp.get("title") or ""
    if _TARGET_EARLY_CAREER_RE.search(title_str):
        relevance += 8.0

    exp_level = opp.get("experience_level") or "Unspecified"
    if exp_level == "Entry":
        relevance += 16.0
    elif exp_level == "Unspecified":
        relevance += 6.0
    elif exp_level == "Mid":
        relevance += 3.0

    relevance = min(100.0, relevance)

    if skill_query:
        sq = skill_query.strip().lower()
        if any(sq in s.lower() for s in skills):
            relevance = 100.0
        else:
            relevance = 20.0
    if search_query:
        q = search_query.strip().lower()
        title_low = title_str.lower()
        if q in title_low:
            relevance = 100.0
        elif any(q in s.lower() for s in skills) or q in (opp.get("organization") or "").lower():
            relevance = 85.0
        else:
            relevance = max(25.0, relevance * 0.5)

    exp_status = opp.get("expiration_status", "active")
    freshness = 95.0 if exp_status == "active" else (55.0 if exp_status == "expiring_soon" else 10.0)

    composite = (0.38 * geo_score) + (0.32 * relevance) + (0.18 * freshness) + (0.12 * quality_score)
    return round(composite, 2)
