#!/usr/bin/env python3
"""
Comprehensive automated test suite for Project Sankalp Demo Mode (Hardened).
Uses ephemeral runtime-generated test secrets (zero hardcoded credentials).
Verifies all 11 Demo Mode & security boundary scenarios:
1. Guest demo authentication via HttpOnly cookie + CSRF without credentials
2. Full access across all 6 modules (Jigyasa, Margadarshak, Samarthya, Unnati, Sahyog, Drishtikon)
3. Margadarshak deterministic scoring & 4-stage roadmap generation in demo mode
4. Unnati goal creation, progress update, roadmap import, and deletion in isolated session
5. Samarthya demo profile inspection and temporary edit
6. Guest session expiration and JWT claim validation (PyJWT + iss/aud/jti)
7. Admin endpoint access rejection with guest token (403 Forbidden)
8. Attempt to read or modify another user's private data (403 Forbidden)
9. Attempt to mutate shared career datasets (403 Forbidden)
10. AI counselor queries with catalog fallback (no key leakage) & 5-query guest rate limit
11. Administrator login verification with bcrypt hash & health endpoint minimal exposure
"""

import sys
import os
import secrets
from pathlib import Path
import asyncio
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt as pyjwt

# Ephemeral test-only secrets (set before importing server)
TEST_JWT_SECRET = secrets.token_hex(32)
TEST_ADMIN_EMAIL = "test-admin@example.com"
TEST_ADMIN_PW = f"TestAdm1n!{secrets.token_hex(6)}"
TEST_ADMIN_HASH = bcrypt.hashpw(TEST_ADMIN_PW.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

os.environ["JWT_SECRET_KEY"] = TEST_JWT_SECRET
os.environ["ADMIN_EMAIL"] = TEST_ADMIN_EMAIL
os.environ["ADMIN_PASSWORD_HASH"] = TEST_ADMIN_HASH
os.environ["COOKIE_SECURE"] = "false"

# Add backend directory to sys.path
backend_dir = Path(__file__).resolve().parent / "backend"
sys.path.insert(0, str(backend_dir))

from server import app, JWT_ALGORITHM, JWT_ISSUER, AUD_USER
from rate_limit import rate_limiter
import httpx


async def main():
    rate_limiter.reset()
    passed = 0
    failed = 0
    total = 11

    print("=" * 70)
    print("PROJECT SANKALP — DEMO MODE COMPREHENSIVE TEST SUITE")
    print("=" * 70)

    guest_id = None
    guest_csrf = None
    road_data = None

    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        # ---------------------------------------------------------
        # TEST 1: Entering demo mode via POST /api/auth/guest without credentials
        # ---------------------------------------------------------
        print("\n[TEST 1/11] Entering demo mode via POST /api/auth/guest without credentials...")
        try:
            res1 = await client.post("/api/auth/guest")
            assert res1.status_code == 200, f"Expected 200, got {res1.status_code}: {res1.text}"
            data1 = res1.json()
            assert "token" not in data1, "JWT must NOT be exposed in JSON response body"
            assert "sankalp_token" in res1.cookies, "HttpOnly sankalp_token cookie missing"
            assert "sankalp_csrf" in res1.cookies, "CSRF cookie missing"
            assert data1["user"]["is_guest"] is True, "User is_guest flag not True"
            assert data1["user"]["name"] == "Guest User", f"Unexpected demo name: {data1['user']['name']}"
            assert str(data1["user"]["id"]).startswith("guest_"), "User ID does not start with guest_"
            guest_id = data1["user"]["id"]
            guest_csrf = data1["csrf_token"]
            csrf_headers = {"X-CSRF-Token": guest_csrf}
            print(f"  -> PASSED: Guest HttpOnly cookie session generated: {guest_id}")
            passed += 1
        except Exception as e:
            import traceback
            traceback.print_exc()
            print(f"  -> FAILED: {e}")
            failed += 1

        # ---------------------------------------------------------
        # TEST 2: Accessing all 6 modules as guest
        # ---------------------------------------------------------
        print("\n[TEST 2/11] Verifying guest access across all 6 Sankalp modules...")
        try:
            res_jig = await client.get("/api/jigyasa/colleges")
            assert res_jig.status_code == 200, f"Jigyasa colleges failed: {res_jig.status_code}"

            res_marg = await client.post("/api/margadarshak/recommend", json={
                "marks_10th": 88, "marks_12th": 84, "gpa": 8.2, "backlogs": 0,
                "domain": "Data Science", "budget": 50000, "time_availability": "6 months", "future_goals": "ML"
            }, headers=csrf_headers)
            assert res_marg.status_code == 200, f"Margadarshak recommend failed: {res_marg.status_code}"

            res_sam = await client.get("/api/samarthya/profile")
            assert res_sam.status_code == 200, f"Samarthya profile failed: {res_sam.status_code}"

            res_un = await client.get(f"/api/unnati/{guest_id}")
            assert res_un.status_code == 200, f"Unnati progress failed: {res_un.status_code}"

            res_sah = await client.get("/api/sahyog/posts")
            assert res_sah.status_code == 200, f"Sahyog posts failed: {res_sah.status_code}"

            res_dris = await client.get("/api/drishtikon/insights")
            assert res_dris.status_code == 200, f"Drishtikon insights failed: {res_dris.status_code}"

            print("  -> PASSED: Guest accessed all 6 modules (Jigyasa, Margadarshak, Samarthya, Unnati, Sahyog, Drishtikon)")
            passed += 1
        except Exception as e:
            import traceback
            traceback.print_exc()
            print(f"  -> FAILED: {e}")
            failed += 1

        # ---------------------------------------------------------
        # TEST 3: Margadarshak scoring & 4-stage roadmap generation in demo mode
        # ---------------------------------------------------------
        print("\n[TEST 3/11] Margadarshak deterministic scoring & 4-stage roadmap generation...")
        try:
            req_payload = {
                "marks_10th": 88.0,
                "marks_12th": 84.0,
                "gpa": 8.2,
                "backlogs": 0,
                "domain": "Data Science / Analytics",
                "budget": 50000,
                "time_availability": "6 months",
                "future_goals": "AI/ML Engineer"
            }
            res_rec = await client.post("/api/margadarshak/recommend", json=req_payload, headers=csrf_headers)
            assert res_rec.status_code == 200
            rec_data = res_rec.json()
            assert len(rec_data["recommendations"]) > 0
            top_rec = rec_data["recommendations"][0]
            assert "job" in top_rec and "skills_required" in top_rec["job"]
            print(f"  -> Top match: {top_rec['job']['job_title']} ({top_rec['match_percentage']}% match)")

            res_road = await client.post("/api/margadarshak/roadmap", json=req_payload, headers=csrf_headers)
            assert res_road.status_code == 200
            road_data = res_road.json()
            assert len(road_data["levels"]) == 4, f"Expected 4 roadmap levels, got {len(road_data['levels'])}"
            print(f"  -> Generated 4-stage roadmap for '{road_data['career']}' ({road_data['total_duration_months']} months)")
            passed += 1
        except Exception as e:
            import traceback
            traceback.print_exc()
            print(f"  -> FAILED: {e}")
            failed += 1

        # ---------------------------------------------------------
        # TEST 4: Unnati goal creation, progress update, roadmap import, deletion (isolated)
        # ---------------------------------------------------------
        print("\n[TEST 4/11] Unnati goal creation, progress update, roadmap import, and deletion...")
        try:
            res_u1 = await client.get(f"/api/unnati/{guest_id}")
            initial_count = len(res_u1.json().get("items", []))
            assert initial_count > 0

            new_goal = {
                "title": "Complete LeetCode 75 Roadmap",
                "description": "Daily DSA practice",
                "start_date": "2026-03-01",
                "due_date": "2026-04-15"
            }
            res_add = await client.post(f"/api/unnati/{guest_id}/add-goal", json=new_goal, headers=csrf_headers)
            assert res_add.status_code == 200
            goal_id = res_add.json()["goal_id"]

            res_upd = await client.post(f"/api/unnati/{guest_id}/update", json={
                "item_id": goal_id,
                "status": "completed",
                "percent_complete": 100
            }, headers=csrf_headers)
            assert res_upd.status_code == 200

            assert road_data is not None
            res_imp = await client.post(f"/api/unnati/{guest_id}/import-roadmap", json={"roadmap": road_data}, headers=csrf_headers)
            assert res_imp.status_code == 200
            imported_count = res_imp.json()["count"]
            assert imported_count > 0

            res_u2 = await client.get(f"/api/unnati/{guest_id}")
            assert len(res_u2.json().get("items", [])) == initial_count + 1 + imported_count

            res_del = await client.delete(f"/api/unnati/{guest_id}/delete-goal/{goal_id}", headers=csrf_headers)
            assert res_del.status_code == 200

            print(f"  -> PASSED: Full Unnati lifecycle verified in isolated session (initial: {initial_count}, imported: {imported_count})")
            passed += 1
        except Exception as e:
            import traceback
            traceback.print_exc()
            print(f"  -> FAILED: {e}")
            failed += 1

        # ---------------------------------------------------------
        # TEST 5: Samarthya demo profile inspection and temporary edit
        # ---------------------------------------------------------
        print("\n[TEST 5/11] Samarthya demo profile inspection and temporary edit...")
        try:
            res_prof = await client.get("/api/samarthya/profile")
            assert res_prof.status_code == 200
            prof_data = res_prof.json()
            assert prof_data["is_demo"] is True
            profile = prof_data["profile"]
            assert profile["name"] == "Guest User"
            assert "Python" in profile["skills"]

            updated_skills = profile["skills"] + ["Next.js"]
            res_edit = await client.post("/api/samarthya/profile", json={"skills": updated_skills}, headers=csrf_headers)
            assert res_edit.status_code == 200
            assert res_edit.json().get("is_demo") is True

            res_prof2 = await client.get("/api/samarthya/profile")
            assert "Next.js" in res_prof2.json()["profile"]["skills"]
            print("  -> PASSED: Samarthya demo profile inspected and modified temporarily in session")
            passed += 1
        except Exception as e:
            import traceback
            traceback.print_exc()
            print(f"  -> FAILED: {e}")
            failed += 1

        # ---------------------------------------------------------
        # TEST 6: Guest session expiration and token structure validation
        # ---------------------------------------------------------
        print("\n[TEST 6/11] Guest session expiration and token structure validation...")
        try:
            raw_guest_cookie = client.cookies.get("sankalp_token")
            payload = pyjwt.decode(
                raw_guest_cookie,
                TEST_JWT_SECRET,
                algorithms=[JWT_ALGORITHM],
                issuer=JWT_ISSUER,
                audience=AUD_USER,
            )
            assert payload.get("is_guest") is True
            assert payload.get("token_type") == "guest"
            assert str(payload.get("sub")).startswith("guest_")
            assert "jti" in payload and "exp" in payload and "iat" in payload

            expired_payload = {
                "sub": guest_id,
                "is_guest": True,
                "token_type": "guest",
                "iss": JWT_ISSUER,
                "aud": AUD_USER,
                "jti": "expired-jti-1",
                "iat": int((datetime.now(timezone.utc) - timedelta(hours=2)).timestamp()),
                "exp": int((datetime.now(timezone.utc) - timedelta(hours=1)).timestamp())
            }
            expired_token = pyjwt.encode(expired_payload, TEST_JWT_SECRET, algorithm=JWT_ALGORITHM)
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as clean_client:
                res_exp = await clean_client.get(f"/api/unnati/{guest_id}", headers={"Authorization": f"Bearer {expired_token}"})
            assert res_exp.status_code == 401, f"Expired token should return 401, got {res_exp.status_code}"
            print("  -> PASSED: Token claims verified and expired guest token rejected with 401")
            passed += 1
        except Exception as e:
            import traceback
            traceback.print_exc()
            print(f"  -> FAILED: {e}")
            failed += 1

        # ---------------------------------------------------------
        # TEST 7: Admin endpoint access rejection with guest token
        # ---------------------------------------------------------
        print("\n[TEST 7/11] Admin endpoint access rejection with guest token (403 Forbidden)...")
        try:
            raw_guest_cookie = client.cookies.get("sankalp_token")
            guest_bearer = {"Authorization": f"Bearer {raw_guest_cookie}"}
            admin_endpoints = [
                "/api/admin/me",
                "/api/admin/statistics",
                "/api/admin/colleges",
                "/api/admin/skills",
                "/api/admin/jobs"
            ]
            for ep in admin_endpoints:
                res = await client.get(ep, headers=guest_bearer)
                assert res.status_code == 403, f"Endpoint {ep} returned {res.status_code}"
            print("  -> PASSED: All 5 admin endpoints strictly rejected guest token with 403 Forbidden")
            passed += 1
        except Exception as e:
            import traceback
            traceback.print_exc()
            print(f"  -> FAILED: {e}")
            failed += 1

        # ---------------------------------------------------------
        # TEST 8: Attempting to access another user's private data
        # ---------------------------------------------------------
        print("\n[TEST 8/11] Attempt to access another user's private data (403 Forbidden)...")
        try:
            target_user = "real_production_user_9999"
            res_hijack = await client.get(f"/api/unnati/{target_user}")
            assert res_hijack.status_code == 403
            print("  -> PASSED: Cross-user Unnati read blocked with 403")
            passed += 1
        except Exception as e:
            import traceback
            traceback.print_exc()
            print(f"  -> FAILED: {e}")
            failed += 1

        # ---------------------------------------------------------
        # TEST 9: Attempt to mutate shared career datasets
        # ---------------------------------------------------------
        print("\n[TEST 9/11] Attempt to mutate shared career datasets with guest token (403 Forbidden)...")
        try:
            raw_guest_cookie = client.cookies.get("sankalp_token")
            fake_job = {
                "job_title": "Malicious Job Insertion",
                "category": "Technology",
                "demand_level": "High",
                "avg_salary": 9999999,
                "skills_required": ["None"]
            }
            res_mut = await client.post("/api/admin/jobs", json=fake_job, headers={"Authorization": f"Bearer {raw_guest_cookie}"})
            assert res_mut.status_code == 403
            print("  -> PASSED: Catalog mutation strictly blocked with 403")
            passed += 1
        except Exception as e:
            import traceback
            traceback.print_exc()
            print(f"  -> FAILED: {e}")
            failed += 1

        # ---------------------------------------------------------
        # TEST 10: AI Counselor fallback (no key leakage) & 5-query rate limit
        # ---------------------------------------------------------
        print("\n[TEST 10/11] AI counselor queries & guest 5-query rate limit...")
        try:
            for q_idx in range(1, 6):
                chat_res = await client.post("/api/margadarshak/chat", json={
                    "message": f"Career question {q_idx}: What are good skills for data engineering?",
                    "session_id": f"test_chat_{guest_id}"
                }, headers=csrf_headers)
                assert chat_res.status_code == 200, f"Query {q_idx} failed: {chat_res.status_code} {chat_res.text}"
                chat_data = chat_res.json()
                assert "GROK_API_KEY" not in chat_data.get("response", ""), "Internal key config leaked in chat response"
                assert "Not Configured" not in chat_data.get("provider", ""), "Internal key config leaked in provider field"

            limit_res = await client.post("/api/margadarshak/chat", json={
                "message": "Query 6: Should be blocked by rate limit",
                "session_id": f"test_chat_{guest_id}"
            }, headers=csrf_headers)
            assert limit_res.status_code == 200
            limit_data = limit_res.json()
            assert limit_data.get("limit_reached") is True
            print("  -> PASSED: 5 guest queries succeeded without config leakage; 6th query blocked by rate limit")
            passed += 1
        except Exception as e:
            import traceback
            traceback.print_exc()
            print(f"  -> FAILED: {e}")
            failed += 1

        # ---------------------------------------------------------
        # TEST 11: Administrator login verification & minimal health endpoint
        # ---------------------------------------------------------
        print("\n[TEST 11/11] Administrator login verification & minimal health check...")
        try:
            admin_login_res = await client.post("/api/admin/login", json={
                "email": TEST_ADMIN_EMAIL,
                "password": TEST_ADMIN_PW
            })
            assert admin_login_res.status_code == 200, f"Admin login failed: {admin_login_res.status_code}"
            admin_data = admin_login_res.json()
            assert "token" not in admin_data, "Admin JWT must NOT be exposed in JSON body"
            assert "sankalp_admin_token" in admin_login_res.cookies

            admin_me_res = await client.get("/api/admin/me")
            assert admin_me_res.status_code == 200
            assert admin_me_res.json()["admin"]["email"] == TEST_ADMIN_EMAIL

            health_res = await client.get("/api/health")
            assert health_res.status_code == 200
            hdata = health_res.json()
            assert set(hdata.keys()) == {"status", "database"}, f"Health endpoint exposes excessive fields: {hdata}"
            print("  -> PASSED: Admin bcrypt auth & minimal /api/health verified")
            passed += 1
        except Exception as e:
            import traceback
            traceback.print_exc()
            print(f"  -> FAILED: {e}")
            failed += 1

    print("\n" + "=" * 70)
    print(f"TEST RESULTS: {passed}/{total} PASSED ({failed} FAILED)")
    print("=" * 70)
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
