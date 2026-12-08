#!/usr/bin/env python3
"""
Comprehensive Security Hardening Verification Suite for Project Sankalp.
Uses an isolated in-memory fake MongoDB collection set (zero production DB interaction)
and ephemeral runtime-generated credentials.
"""

import os
import sys
import copy
import secrets
import asyncio
from pathlib import Path
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt as pyjwt
import httpx

# Set ephemeral secure test configuration before importing server
TEST_JWT_SECRET = secrets.token_hex(32)
TEST_ADMIN_EMAIL = "sec-admin@example.com"
TEST_ADMIN_PW = f"SecAdmin!{secrets.token_hex(6)}"
TEST_ADMIN_HASH = bcrypt.hashpw(TEST_ADMIN_PW.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

os.environ["JWT_SECRET_KEY"] = TEST_JWT_SECRET
os.environ["ADMIN_EMAIL"] = TEST_ADMIN_EMAIL
os.environ["ADMIN_PASSWORD_HASH"] = TEST_ADMIN_HASH
os.environ["CORS_ORIGINS"] = "https://sankalp-app.example.com,*"
os.environ["COOKIE_SECURE"] = "false"

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
sys.path.insert(0, str(BACKEND_DIR))

import server
from demo import DemoSessionManager, _demo_sessions_memory, _expired_sessions_memory
from rate_limit import rate_limiter


# ----------------- Minimal In-Memory Fake Async MongoDB -----------------

class FakeCursor:
    def __init__(self, docs):
        self._docs = list(docs)

    def sort(self, key, direction=1):
        self._docs.sort(key=lambda d: str(d.get(key, "")), reverse=(direction < 0))
        return self

    def limit(self, n):
        self._docs = self._docs[:n]
        return self

    async def to_list(self, n):
        return [copy.deepcopy(d) for d in self._docs[:n]]


class FakeInsertResult:
    def __init__(self, inserted_id="1"):
        self.inserted_id = inserted_id


class FakeUpdateResult:
    def __init__(self, matched_count=0):
        self.matched_count = matched_count


class FakeDeleteResult:
    def __init__(self, deleted_count=0):
        self.deleted_count = deleted_count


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
            elif isinstance(v, dict) and "$regex" in v:
                import re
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
            matched.sort(key=lambda d: d.get(key, 0), reverse=(direction < 0))
        if not matched:
            return None
        return self._project(matched[0], projection)

    def find(self, query=None, projection=None):
        matched = [self._project(d, projection) for d in self.docs if self._matches(d, query or {})]
        return FakeCursor(matched)

    async def insert_one(self, doc):
        self.docs.append(copy.deepcopy(doc))
        return FakeInsertResult()

    async def insert_many(self, docs):
        for d in docs:
            self.docs.append(copy.deepcopy(d))

    async def update_one(self, query, update, upsert=False):
        for d in self.docs:
            if self._matches(d, query):
                if "$set" in update:
                    d.update(copy.deepcopy(update["$set"]))
                return FakeUpdateResult(matched_count=1)
        if upsert:
            new_doc = copy.deepcopy(query)
            if "$set" in update:
                new_doc.update(copy.deepcopy(update["$set"]))
            self.docs.append(new_doc)
            return FakeUpdateResult(matched_count=1)
        return FakeUpdateResult(matched_count=0)

    async def delete_one(self, query):
        for idx, d in enumerate(self.docs):
            if self._matches(d, query):
                self.docs.pop(idx)
                return FakeDeleteResult(deleted_count=1)
        return FakeDeleteResult(deleted_count=0)

    async def count_documents(self, query):
        return len([d for d in self.docs if self._matches(d, query or {})])


class FakeDB:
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

    async def command(self, cmd):
        return {"ok": 1}


async def run_security_suite():
    fake_db = FakeDB()
    server.db = fake_db
    rate_limiter.reset()
    _demo_sessions_memory.clear()
    _expired_sessions_memory.clear()
    server._revoked_jtis.clear()

    passed = 0
    failed = 0

    def record(name, fn_err=None):
        nonlocal passed, failed
        if fn_err is None:
            print(f"  [PASS] {name}")
            passed += 1
        else:
            print(f"  [FAIL] {name}: {fn_err}")
            failed += 1

    print("=" * 75)
    print("PROJECT SANKALP — COMPREHENSIVE SECURITY HARDENING TEST SUITE")
    print("=" * 75)

    # 1. Configuration & Startup Secret Checks
    print("\n--- 1. Configuration, CORS & Headers ---")
    try:
        # Wildcard '*' must be stripped from CORS origins
        origins = server.parse_cors_origins()
        assert "*" not in origins
        assert origins == ["https://sankalp-app.example.com"]
        record("Wildcard CORS stripped safely")
    except Exception as e:
        record("Wildcard CORS stripped safely", e)

    try:
        # Missing JWT_SECRET_KEY must fail securely with 503 (never fallback)
        orig = os.environ["JWT_SECRET_KEY"]
        os.environ["JWT_SECRET_KEY"] = ""
        raised_503 = False
        try:
            server.get_jwt_secret()
        except server.HTTPException as he:
            raised_503 = (he.status_code == 503)
        finally:
            os.environ["JWT_SECRET_KEY"] = orig
        assert raised_503, "Empty JWT_SECRET_KEY did not fail securely with 503"

        # Known weak secret must fail securely with 503
        os.environ["JWT_SECRET_KEY"] = "sankalp-production-secret-key-2026"
        weak_blocked = False
        try:
            server.get_jwt_secret()
        except server.HTTPException as he:
            weak_blocked = (he.status_code == 503)
        finally:
            os.environ["JWT_SECRET_KEY"] = orig
        assert weak_blocked, "Weak hardcoded secret was accepted"

        # Missing or non-bcrypt admin credentials must fail securely with 503
        orig_adm_email = os.environ.get("ADMIN_EMAIL", "")
        orig_adm_hash = os.environ.get("ADMIN_PASSWORD_HASH", "")
        os.environ["ADMIN_EMAIL"] = ""
        os.environ["ADMIN_PASSWORD_HASH"] = ""
        admin_cfg_blocked = False
        try:
            server.get_admin_credentials_config()
        except server.HTTPException as he:
            admin_cfg_blocked = (he.status_code == 503)
        finally:
            os.environ["ADMIN_EMAIL"] = orig_adm_email
            os.environ["ADMIN_PASSWORD_HASH"] = orig_adm_hash
        assert admin_cfg_blocked, "Missing admin credentials did not fail securely with 503"
        record("No predictable JWT fallback, weak secret & missing admin config rejection")
    except Exception as e:
        record("No predictable JWT fallback, weak secret & missing admin config rejection", e)

    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app), base_url="http://test") as client:
        # Security headers & minimal health endpoint
        try:
            r_health = await client.get("/api/health", headers={"Origin": "https://evil.example"})
            assert r_health.status_code == 200
            assert set(r_health.json().keys()) == {"status", "database"}
            assert r_health.headers.get("access-control-allow-origin") != "https://evil.example"
            assert r_health.headers.get("access-control-allow-origin") != "*"
            assert r_health.headers.get("x-content-type-options") == "nosniff"
            assert r_health.headers.get("x-frame-options") == "DENY"
            assert "default-src 'self'" in r_health.headers.get("content-security-policy", "")
            record("Security headers, CORS isolation & minimal /api/health")
        except Exception as e:
            record("Security headers, CORS isolation & minimal /api/health", e)

        # 2. Authentication, Password Policy, CSRF, Revocation
        print("\n--- 2. Authentication, Password Validation, CSRF & Logout Revocation ---")
        try:
            # Weak password rejected (<8 chars or missing digit)
            r_weak = await client.post("/api/auth/signup", json={
                "name": "Alice Tester",
                "email": "alice@example.com",
                "phone_no": "9876543210",
                "password": "short",
                "confirm_password": "short"
            })
            assert r_weak.status_code in (400, 422)

            r_nodigit = await client.post("/api/auth/signup", json={
                "name": "Alice Tester",
                "email": "alice@example.com",
                "phone_no": "9876543210",
                "password": "OnlyLettersPassword",
                "confirm_password": "OnlyLettersPassword"
            })
            assert r_nodigit.status_code == 400

            # Valid registration
            r_signup = await client.post("/api/auth/signup", json={
                "name": "Alice Tester",
                "email": "Alice@Example.com",
                "phone_no": "9876543210",
                "password": "Password123",
                "confirm_password": "Password123"
            })
            assert r_signup.status_code == 200, r_signup.text
            alice = r_signup.json()["user"]
            alice_csrf = r_signup.json()["csrf_token"]
            assert alice["email"] == "alice@example.com"
            assert "token" not in r_signup.json()
            record("Signup password strength & email normalization")
        except Exception as e:
            record("Signup password strength & email normalization", e)

        try:
            # Duplicate signup returns generic error (no explicit email enumeration)
            r_dup = await client.post("/api/auth/signup", json={
                "name": "Alice Two",
                "email": "alice@example.com",
                "phone_no": "9876543211",
                "password": "Password123",
                "confirm_password": "Password123"
            })
            assert r_dup.status_code == 400
            assert "already registered" not in r_dup.json()["detail"].lower()

            # Invalid login fails with 401
            r_bad_login = await client.post("/api/auth/login", json={
                "email": "alice@example.com",
                "password": "WrongPassword1"
            })
            assert r_bad_login.status_code == 401
            record("Duplicate signup non-enumeration & invalid login 401")
        except Exception as e:
            record("Duplicate signup non-enumeration & invalid login 401", e)

        try:
            # GET /api/auth/csrf reuses existing valid CSRF cookie consistently
            r_csrf1 = await client.get("/api/auth/csrf")
            r_csrf2 = await client.get("/api/auth/csrf")
            assert r_csrf1.status_code == 200 and r_csrf2.status_code == 200
            assert r_csrf1.json()["csrf_token"] == r_csrf2.json()["csrf_token"]

            # Cookie auth mutating endpoint without X-CSRF-Token must fail with 403
            r_nocsrf = await client.post("/api/samarthya/profile", json={"skills": ["Python"]})
            assert r_nocsrf.status_code == 403, f"Expected 403 without CSRF, got {r_nocsrf.status_code}"

            # Mismatched / invalid X-CSRF-Token must also fail with 403
            r_badcsrf = await client.post(
                "/api/samarthya/profile",
                json={"skills": ["Python"]},
                headers={"X-CSRF-Token": "invalid-mismatched-csrf-token"}
            )
            assert r_badcsrf.status_code == 403, f"Expected 403 on CSRF mismatch, got {r_badcsrf.status_code}"

            # With valid X-CSRF-Token it succeeds
            r_csrf_ok = await client.post(
                "/api/samarthya/profile",
                json={"skills": ["Python"]},
                headers={"X-CSRF-Token": client.cookies.get("sankalp_csrf") or alice_csrf}
            )
            assert r_csrf_ok.status_code == 200
            record("CSRF missing/mismatch 403 & cookie reuse")
        except Exception as e:
            record("CSRF missing/mismatch 403 & cookie reuse", e)

        try:
            # Invalid-signature & expired user tokens rejected with 401
            bad_sig_jwt = pyjwt.encode(
                {"sub": alice["id"], "iss": server.JWT_ISSUER, "aud": server.AUD_USER, "token_type": "user", "jti": "bad1", "iat": 1, "exp": 9999999999},
                "wrong-signing-key-0123456789abcdef0123456789",
                algorithm=server.JWT_ALGORITHM
            )
            expired_user_jwt = pyjwt.encode(
                {
                    "sub": alice["id"],
                    "iss": server.JWT_ISSUER,
                    "aud": server.AUD_USER,
                    "token_type": "user",
                    "jti": "exp1",
                    "iat": int((datetime.now(timezone.utc) - timedelta(hours=3)).timestamp()),
                    "exp": int((datetime.now(timezone.utc) - timedelta(hours=1)).timestamp())
                },
                TEST_JWT_SECRET,
                algorithm=server.JWT_ALGORITHM
            )
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app), base_url="http://test") as clean_cli:
                assert (await clean_cli.get("/api/auth/me", headers={"Authorization": f"Bearer {bad_sig_jwt}"})).status_code == 401
                assert (await clean_cli.get("/api/auth/me", headers={"Authorization": f"Bearer {expired_user_jwt}"})).status_code == 401

            # Token revocation on logout
            captured_jwt = client.cookies.get("sankalp_token")
            assert captured_jwt
            cur_csrf = client.cookies.get("sankalp_csrf") or alice_csrf
            r_logout = await client.post("/api/auth/logout", headers={"X-CSRF-Token": cur_csrf})
            assert r_logout.status_code == 200

            # Replay captured JWT via Bearer header -> must return 401 Revoked
            r_replay = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {captured_jwt}"})
            assert r_replay.status_code == 401, f"Revoked JWT still accepted: {r_replay.status_code}"
            record("Invalid/expired tokens 401 & logout JTI revocation")
        except Exception as e:
            record("Invalid/expired tokens 401 & logout JTI revocation", e)

        # 3. Authorization, Privilege Escalation & IDOR
        print("\n--- 3. Authorization, Privilege Escalation & Demo Isolation ---")
        try:
            # Unauthenticated calls blocked
            assert (await client.post("/api/margadarshak/chat", json={"message": "hi", "session_id": "abc123"})).status_code == 401
            assert (await client.post("/api/sahyog/posts", json={"title": "Test Title", "content": "Valid body content", "type": "question"})).status_code == 401
            assert (await client.post("/api/sahyog/mentor-request", json={"name": "Bob", "email": "b@e.com", "domain": "AI", "message": "Help"})).status_code == 401
            assert (await client.post("/api/margadarshak/recommend", json={"marks_10th": 80, "marks_12th": 80, "gpa": 8, "backlogs": 0, "domain": "Data"})).status_code == 401
            assert (await client.post("/api/samarthya/match", json=["Python"])).status_code == 401
            assert (await client.get("/api/admin/statistics")).status_code == 401
            record("Unauthenticated access blocked across private/write endpoints")
        except Exception as e:
            record("Unauthenticated access blocked across private/write endpoints", e)

        try:
            # Log in Bob (user 2) to test cross-user isolation + Sahyog author integrity
            r_bob = await client.post("/api/auth/signup", json={
                "name": "Bob Builder",
                "email": "bob@example.com",
                "phone_no": "9998887776",
                "password": "Password123",
                "confirm_password": "Password123"
            })
            assert r_bob.status_code == 200
            bob_csrf = r_bob.json()["csrf_token"]
            bob_jwt = client.cookies.get("sankalp_token")

            # Bob cannot read Alice's Unnati progress
            r_idor = await client.get(f"/api/unnati/{alice['id']}")
            assert r_idor.status_code == 403

            # Bob cannot access Admin routes
            r_esc = await client.get("/api/admin/statistics", headers={"Authorization": f"Bearer {bob_jwt}"})
            assert r_esc.status_code == 403

            # Sahyog post derives server-side author name instead of trusting client spoofed author
            r_post = await client.post(
                "/api/sahyog/posts",
                json={"title": "Career Advice Needed", "content": "How to prepare for ML roles?", "type": "question", "author": "Fake Impersonator"},
                headers={"X-CSRF-Token": bob_csrf}
            )
            assert r_post.status_code == 200
            assert fake_db.community_posts.docs[-1]["author"] == "Bob Builder"
            assert fake_db.community_posts.docs[-1]["user_id"] == r_bob.json()["user"]["id"]

            # Guest Sahyog write does NOT touch fake_db.community_posts
            pre_posts = len(fake_db.community_posts.docs)
            client.cookies.clear()
            r_guest = await client.post("/api/auth/guest")
            g_csrf = r_guest.json()["csrf_token"]
            r_gpost = await client.post(
                "/api/sahyog/posts",
                json={"title": "Guest Discussion", "content": "Testing guest isolation cleanly.", "type": "question"},
                headers={"X-CSRF-Token": g_csrf}
            )
            assert r_gpost.status_code == 200 and r_gpost.json().get("is_demo") is True
            assert len(fake_db.community_posts.docs) == pre_posts
            record("IDOR protection, role isolation & Sahyog author/demo isolation")
        except Exception as e:
            record("IDOR protection, role isolation & Sahyog author/demo isolation", e)

        try:
            # Expired DB demo session must NOT be revived
            exp_sid = "guest_expired9999"
            await fake_db.demo_sessions.insert_one({
                "session_id": exp_sid,
                "expires_at": (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat(),
                "profile": {},
                "progress_items": []
            })
            res_sess = await DemoSessionManager.get_session(exp_sid, fake_db)
            assert res_sess is None, "Expired persisted demo session was revived!"
            record("Expired DB demo session cannot be revived")
        except Exception as e:
            record("Expired DB demo session cannot be revived", e)

        # 4. Input Validation, Injection & URL Guards
        print("\n--- 4. Input Validation, Injection & URL Checks ---")
        try:
            # Re-auth as Alice using clean client cookies
            client.cookies.clear()
            r_al = await client.post("/api/auth/login", json={"email": "alice@example.com", "password": "Password123"})
            al_csrf = r_al.json()["csrf_token"]

            # Mass assignment / MongoDB operator injection blocked by extra='forbid'
            r_inj1 = await client.post(
                "/api/samarthya/profile",
                json={"$set": {"is_admin": True}, "user_id": "hijack"},
                headers={"X-CSRF-Token": al_csrf}
            )
            assert r_inj1.status_code == 422

            # Oversized chat message rejected
            r_big = await client.post(
                "/api/margadarshak/chat",
                json={"message": "A" * 2000, "session_id": "valid_session_1"},
                headers={"X-CSRF-Token": al_csrf}
            )
            assert r_big.status_code == 422

            # Invalid session_id format rejected
            r_badsid = await client.post(
                "/api/margadarshak/chat",
                json={"message": "Hello", "session_id": "../admin$ne"},
                headers={"X-CSRF-Token": al_csrf}
            )
            assert r_badsid.status_code == 422

            # Admin login & invalid URL rejection + regex ReDoS check
            r_adm = await client.post("/api/admin/login", json={"email": TEST_ADMIN_EMAIL, "password": TEST_ADMIN_PW})
            assert r_adm.status_code == 200
            adm_csrf = r_adm.json()["csrf_token"]

            # Admin token cannot be used as regular user token (audience mismatch)
            adm_jwt = client.cookies.get("sankalp_admin_token")
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app), base_url="http://test") as isolated_client:
                r_aud_mismatch = await isolated_client.get("/api/auth/me", headers={"Authorization": f"Bearer {adm_jwt}"})
            assert r_aud_mismatch.status_code == 401, f"Expected 401 on audience mismatch, got {r_aud_mismatch.status_code}"

            # javascript: URL rejected in admin_create_course
            r_badurl = await client.post(
                "/api/admin/courses",
                json={
                    "course_name": "Evil Course",
                    "institution": "Test Uni",
                    "link": "javascript:alert(1)"
                },
                headers={"X-CSRF-Token": adm_csrf}
            )
            assert r_badurl.status_code == 422

            # Unescaped regex metacharacters in search don't error or match wildly
            await fake_db.jobs.insert_one({"job_id": 1, "job_title": "Data Analyst", "category": "Data", "status": "published"})
            r_regex = await client.get("/api/admin/jobs?search=(a%2B)%2B%5B", headers={"Authorization": f"Bearer {adm_jwt}"})
            assert r_regex.status_code == 200
            assert r_regex.json()["total"] == 0

            # Unbounded limit > 100 rejected
            r_lim = await client.get("/api/admin/audit-logs?limit=99999", headers={"Authorization": f"Bearer {adm_jwt}"})
            assert r_lim.status_code == 422
            record("Operator injection, URL scheme, ReDoS escaping, audience & limit bounds")
        except Exception as e:
            record("Operator injection, URL scheme, ReDoS escaping, audience & limit bounds", e)

        # 5. Rate Limiting & AI Provider Timeout Handling
        print("\n--- 5. Rate Limiting & AI Timeout Fallback ---")
        try:
            # AI provider timeout/error gracefully returns Curated Catalog without leaking secrets
            client.cookies.clear()
            r_al2 = await client.post("/api/auth/login", json={"email": "alice@example.com", "password": "Password123"})
            al2_csrf = r_al2.json()["csrf_token"]

            orig_gemini = server.call_gemini_api
            async def simulated_timeout(*args, **kwargs):
                return None
            server.call_gemini_api = simulated_timeout
            try:
                r_ai = await client.post(
                    "/api/margadarshak/chat",
                    json={"message": "Recommend data science path", "session_id": "sess_safe_01"},
                    headers={"X-CSRF-Token": al2_csrf}
                )
                assert r_ai.status_code == 200
                body = r_ai.json()
                assert body["provider"] == "Curated Catalog"
                assert "GEMINI_API_KEY" not in body["response"] and "GROK_API_KEY" not in body["response"]
            finally:
                server.call_gemini_api = orig_gemini

            # Rate limiting kicks in on brute-force admin login
            rate_limiter.reset()
            statuses = []
            for _ in range(6):
                rr = await client.post("/api/admin/login", json={"email": TEST_ADMIN_EMAIL, "password": "WrongPassword!"})
                statuses.append(rr.status_code)
            assert statuses[:5] == [401] * 5
            assert statuses[5] == 429, f"Expected 429 on 6th attempt, got {statuses}"

            # Rate limiting on guest session creation (limit=10)
            rate_limiter.reset()
            g_codes = [(await client.post("/api/auth/guest")).status_code for _ in range(11)]
            assert g_codes[:10] == [200] * 10 and g_codes[10] == 429, f"Unexpected guest rate limit: {g_codes}"

            # Varying session_id cannot bypass Margadarshak chat rate limit for authenticated user (limit=20)
            rate_limiter.reset()
            client.cookies.clear()
            r_al3 = await client.post("/api/auth/login", json={"email": "alice@example.com", "password": "Password123"})
            al3_csrf = r_al3.json()["csrf_token"]
            orig_gem2 = server.call_gemini_api
            async def stub_gem(*args, **kwargs): return "Safe answer."
            server.call_gemini_api = stub_gem
            try:
                chat_codes = []
                for idx in range(21):
                    rc = await client.post(
                        "/api/margadarshak/chat",
                        json={"message": "Career advice", "session_id": f"bypass_sess_{idx}"},
                        headers={"X-CSRF-Token": al3_csrf}
                    )
                    chat_codes.append(rc.status_code)
                assert chat_codes[:20] == [200] * 20 and chat_codes[20] == 429, f"session_id bypass failed check: {chat_codes}"
            finally:
                server.call_gemini_api = orig_gem2

            # Write endpoint rate limit (Sahyog posts limit=15)
            post_codes = []
            for idx in range(16):
                rp = await client.post(
                    "/api/sahyog/posts",
                    json={"title": f"Valid Question {idx}", "content": "Looking for career advice.", "type": "question"},
                    headers={"X-CSRF-Token": al3_csrf}
                )
                post_codes.append(rp.status_code)
            assert post_codes[:15] == [200] * 15 and post_codes[15] == 429, f"Write rate limit mismatch: {post_codes}"

            # Admin logout revokes admin JWT JTI
            rate_limiter.reset()
            r_adm2 = await client.post("/api/admin/login", json={"email": TEST_ADMIN_EMAIL, "password": TEST_ADMIN_PW})
            adm2_csrf = r_adm2.json()["csrf_token"]
            adm2_jwt = client.cookies.get("sankalp_admin_token")
            r_adm_out = await client.post("/api/admin/logout", headers={"X-CSRF-Token": adm2_csrf})
            assert r_adm_out.status_code == 200
            r_adm_replay = await client.get("/api/admin/me", headers={"Authorization": f"Bearer {adm2_jwt}"})
            assert r_adm_replay.status_code == 401

            record("AI fallback, rate limits (login/guest/chat bypass/write) & admin JTI revocation")
        except Exception as e:
            record("AI fallback, rate limits (login/guest/chat bypass/write) & admin JTI revocation", e)

    print("\n" + "=" * 75)
    print(f"SECURITY HARDENING TEST RESULTS: {passed} PASSED, {failed} FAILED")
    print("=" * 75)
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(run_security_suite()))
