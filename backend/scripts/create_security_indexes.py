"""
Manual Database Security Index Inspection & Creation Script (NOT Auto-Executed)

Run explicitly by an administrator after verifying existing data:
    python backend/scripts/create_security_indexes.py          # Dry-run duplicate check only
    python backend/scripts/create_security_indexes.py --apply  # Create indexes after passing checks

Why these indexes are recommended:
1. users.email (unique): Prevents concurrent signup race conditions creating duplicate accounts.
2. users.id (unique): Guarantees fast user lookup and uniqueness of UUID user IDs.
3. user_profiles.user_id (unique): Enforces one-to-one user profile ownership and fast retrieval.
4. progress_items.user_id (index): Speeds up owner-scoped Unnati queries.
5. demo_sessions.session_id (unique) & demo_sessions.expires_at (TTL): Automatic cleanup of expired guest sessions.
6. revoked_tokens.jti (unique) & revoked_tokens.expires_at (TTL): Automatic cleanup of logged-out JWT revocations.
"""

import argparse
import asyncio
import os
import sys
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))
load_dotenv(BACKEND_DIR / ".env")

from db import get_db


async def inspect_duplicates(db):
    print("Inspecting collections for duplicate keys before index creation...")
    dup_emails = await db.users.aggregate([
        {"$group": {"_id": {"$toLower": "$email"}, "count": {"$sum": 1}}},
        {"$match": {"count": {"$gt": 1}}}
    ]).to_list(50)
    print(f"  Duplicate users.email groups: {len(dup_emails)}")

    dup_ids = await db.users.aggregate([
        {"$group": {"_id": "$id", "count": {"$sum": 1}}},
        {"$match": {"count": {"$gt": 1}}}
    ]).to_list(50)
    print(f"  Duplicate users.id groups: {len(dup_ids)}")

    dup_profiles = await db.user_profiles.aggregate([
        {"$group": {"_id": "$user_id", "count": {"$sum": 1}}},
        {"$match": {"count": {"$gt": 1}}}
    ]).to_list(50)
    print(f"  Duplicate user_profiles.user_id groups: {len(dup_profiles)}")

    return len(dup_emails) == 0 and len(dup_ids) == 0 and len(dup_profiles) == 0


async def main(apply_changes: bool):
    db = get_db()
    if db is None:
        print("ERROR: Database is not configured (set MONGO_URL or LOCAL_DEV=true).")
        return 1

    clean = await inspect_duplicates(db)
    if not apply_changes:
        print("\nDry-run complete. Re-run with --apply to create recommended indexes.")
        return 0

    if not clean:
        print("\nABORTED: Duplicates detected. Resolve duplicates manually before applying unique indexes.")
        return 1

    print("\nApplying security & performance indexes...")
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.user_profiles.create_index("user_id", unique=True)
    await db.progress_items.create_index([("user_id", 1), ("id", 1)])
    await db.demo_sessions.create_index("session_id", unique=True)
    await db.demo_sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.revoked_tokens.create_index("jti", unique=True)
    await db.revoked_tokens.create_index("expires_at", expireAfterSeconds=0)
    print("Indexes created successfully.")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Safe MongoDB security index helper")
    parser.add_argument("--apply", action="store_true", help="Actually create indexes after duplicate check")
    args = parser.parse_args()
    sys.exit(asyncio.run(main(args.apply)))
