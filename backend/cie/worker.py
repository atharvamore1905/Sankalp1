"""
Automated Background Worker & Scheduler for Sankalp Career Intelligence Engine (CIE).

Supports two production execution modes:
1. One-shot execution (recommended for GitHub Actions / system cron / container jobs):
     python backend/cie/worker.py --once [--category all|jobs|skills|resources|emerging]
2. Persistent daemon scheduler (compatible with Railway / Render / Fly / VM worker):
     python backend/cie/worker.py --schedule

Schedules (configurable via env):
- Job opportunities: every CIE_JOB_INTERVAL_HOURS (default: 6h)
- Full intelligence & daily trend snapshots: every CIE_DAILY_INTERVAL_HOURS (default: 24h)
- Data quality & expiration checks run automatically on every pass.
"""

import argparse
import asyncio
import logging
import os
import signal
import sys
from pathlib import Path
from typing import List, Optional

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

load_dotenv(BACKEND_DIR / ".env")

from db import get_db, init_db_indexes, get_mongo_client
from cie.engine import run_career_intelligence_ingestion
from cie.sources import get_registered_sources

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("sankalp.cie.worker")


def _sources_for_category(category: str) -> Optional[List[str]]:
    if category == "all":
        return None
    mapping = {
        "jobs": "job_market",
        "skills": "skill_intelligence",
        "resources": "learning_resource",
        "emerging": "emerging_tech",
    }
    target_type = mapping.get(category)
    if not target_type:
        return None
    return [s.metadata.source_id for s in get_registered_sources() if s.metadata.source_type == target_type]


async def execute_once(category: str = "all", resume: bool = True) -> int:
    db = get_db()
    if db is None:
        logger.error("Database unavailable: set MONGO_URL (or LOCAL_DEV=true) before running worker.")
        return 1

    await init_db_indexes(db)
    source_filter = _sources_for_category(category)
    logger.info(f"Starting CIE ingestion pass (category={category}, resume={resume})...")
    result = await run_career_intelligence_ingestion(
        db=db,
        trigger=f"worker:{category}",
        actor="system:cie_worker",
        source_filter=source_filter,
        resume=resume,
        checkpoint_key=f"cie_worker_{category}",
    )
    status = result.get("status")
    timings = result.get("phase_timings") or {}
    logger.info(
        f"CIE worker pass finished: status={status}, collected={result.get('records_collected')}, "
        f"added={result.get('records_added')}, updated={result.get('records_updated')}, "
        f"rejected={result.get('records_rejected')}, duration_ms={result.get('duration_ms')}, "
        f"timings={timings}"
    )
    client = get_mongo_client()
    if client is not None:
        client.close()
    return 0 if status in ("completed", "partial_success", "skipped") else 1


async def run_scheduler_loop() -> int:
    db = get_db()
    if db is None:
        logger.error("Database unavailable: set MONGO_URL (or LOCAL_DEV=true) before starting scheduler.")
        return 1

    await init_db_indexes(db)

    job_interval_sec = max(3600, int(os.environ.get("CIE_JOB_INTERVAL_HOURS", "6")) * 3600)
    daily_interval_sec = max(3600, int(os.environ.get("CIE_DAILY_INTERVAL_HOURS", "24")) * 3600)

    stop_event = asyncio.Event()

    def _handle_signal(*_):
        logger.info("Shutdown signal received; stopping CIE scheduler...")
        stop_event.set()

    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            signal.signal(sig, _handle_signal)
        except Exception:
            pass

    last_full_run = 0.0
    last_job_run = 0.0

    logger.info(
        f"CIE scheduler started (job_interval={job_interval_sec // 3600}h, daily_interval={daily_interval_sec // 3600}h)"
    )

    while not stop_event.is_set():
        now_mono = asyncio.get_running_loop().time()
        try:
            if last_full_run == 0.0 or (now_mono - last_full_run) >= daily_interval_sec:
                await run_career_intelligence_ingestion(
                    db=db,
                    trigger="scheduled_daily",
                    actor="system:cie_scheduler",
                )
                last_full_run = now_mono
                last_job_run = now_mono
            elif (now_mono - last_job_run) >= job_interval_sec:
                await run_career_intelligence_ingestion(
                    db=db,
                    trigger="scheduled_jobs",
                    actor="system:cie_scheduler",
                    source_filter=_sources_for_category("jobs"),
                )
                last_job_run = now_mono
        except Exception as exc:
            logger.error(f"Scheduler iteration error: {type(exc).__name__}", exc_info=True)

        try:
            await asyncio.wait_for(stop_event.wait(), timeout=300.0)
        except asyncio.TimeoutError:
            continue

    client = get_mongo_client()
    if client is not None:
        client.close()
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Sankalp Career Intelligence Engine Worker")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--once", action="store_true", help="Run a single idempotent ingestion & scoring pass")
    group.add_argument("--schedule", action="store_true", help="Run continuous scheduled background loop")
    parser.add_argument(
        "--category",
        choices=["all", "jobs", "skills", "resources", "emerging"],
        default="all",
        help="Source category filter for --once mode",
    )
    parser.add_argument(
        "--no-resume",
        action="store_true",
        help="Force fresh fetch of all sources instead of resuming an incomplete checkpoint",
    )
    args = parser.parse_args()

    if args.once:
        return asyncio.run(execute_once(category=args.category, resume=(not args.no_resume)))
    return asyncio.run(run_scheduler_loop())


if __name__ == "__main__":
    sys.exit(main())
