# Project Sankalp — Final Security Audit, Hardening & Release Readiness Report

**Repository:** `atharvamore1905/Sankalp1`  
**Stack:** FastAPI (Python 3.14) · MongoDB Atlas (Motor/PyMongo) · React 19 / CRA / CRACO · Vercel Serverless  
**Assessment Scope:** Phase 1–7 Security Hardening, Secret History Audit & Staging Rewrite Verification, Dependency & Apache-2.0 License Compliance, Offline Test Verification, and Production Configuration Checklist.  
**License:** Apache License 2.0 ([`LICENSE`](LICENSE), [`NOTICE`](NOTICE))

---

## 1. Executive Summary

Project Sankalp was audited and hardened across authentication, session management, CSRF/CORS, route authorization, input/query validation, AI endpoints, rate limiting, dependency hygiene, licensing, and Git history. All six Sankalp modules (`Jigyasa`, `Drishtikon`, `Margadarshak`, `Samarthya`, `Unnati`, `Sahyog`), existing API paths, Guest/Demo Mode, Admin Dashboard, and `MONGO_URL` / `DB_NAME` / MongoDB collections and records were preserved intact.

**Remaining Manual Release Steps (Outside Application Code):**
1. **Replace Genuinely Exposed Historical Credentials:** Rotate/replace any still-active `EMERGENT_LLM_KEY`, replace historical hardcoded `JWT_SECRET_KEY` values and admin password/email credentials, and verify Vercel Environment Variables match Section 6. *(Historical Git inspection confirmed `backend/.env` `MONGO_URL` only ever contained `localhost` — zero real MongoDB Atlas `mongodb+srv://` credentials were committed to Git history.)*
2. **Execute Approved History Rewrite & Force-Push:** Commit the hardened working tree, run `git-filter-repo` (validated cleanly in a separate staging clone), verify the rewritten repository, and force-push `origin/main` upon maintainer approval (Section 7).

---

## 2. Classification Matrix (Honest Verification Boundaries)

| Classification | Covered Controls & Items |
| :--- | :--- |
| **1. Implemented and Locally Tested** | `PyJWT` (`HS256`) + `bcrypt` auth; `iss`/`aud`/`token_type`/`exp`/`jti` validation; `HttpOnly`/`SameSite=Lax` cookies; double-submit CSRF (`sankalp_csrf` + `X-CSRF-Token`, cookie reuse, frontend `_csrfPromise` deduplication); logout `jti` revocation (in-memory bounded cache + DB persistence interface via mock DB); strict CORS allowlist & HTTP security headers; `extra="forbid"` Pydantic validation; `$regex` `re.escape()`; `limit` bounds (`1..100`); URL scheme checks (`http`/`https`); IDOR & role isolation across `Unnati`/`Samarthya`/`Sahyog`/`Admin`; expired demo session non-revival; IP + user sliding-window rate limits (including anti-`session_id`-bypass and write limits); AI prompt boundary + safe catalog fallback; frontend CRACO build; Python `OSV.dev` (`44` packages -> `0` vulns) & `npm audit --omit=dev` (`0` vulns); staging `git-filter-repo` rewrite (`95` -> `93` commits, `0` remaining secrets). |
| **2. Implemented but Not Live-Tested** | Live MongoDB Atlas connectivity (`MONGO_URL` with `connectTimeoutMS=5000`, `socketTimeoutMS=15000`, `maxPoolSize=10`), live persistence of `db.revoked_tokens` and `db.demo_sessions` on Atlas, live external calls to `GEMINI_API_KEY` (`google-genai`) and `GROK_API_KEY` (`api.x.ai`), and live Vercel edge/serverless HTTP response headers. |
| **3. Requires Manual Production Configuration** | Setting mandatory and optional environment variables in Vercel Project Settings (Section 6); rotating historical non-Mongo credentials; optional manual inspection/execution of [`backend/scripts/create_security_indexes.py`](backend/scripts/create_security_indexes.py); committing changes and running approved Git history rewrite / force-push. |
| **4. Not Implemented or Outside Scope** | Distributed cross-container Redis/Upstash rate limiting (avoided paid/external infrastructure; per-container in-memory windows apply cleanly within warm serverless containers); migrating off CRA `react-scripts@5.0.1` to Vite (CRA preserved intentionally, leaving 47 dev-only `npm audit` findings isolated from production browser bundles); live third-party penetration testing against production infrastructure. |

---

## 3. Security Findings, Design Details & Hardening Status

### 3.1 Authentication, Token Separation & Revocation
- **Design:** Replaced `python-jose`/`ecdsa` and `passlib` with `PyJWT` (`>=2.15.1`) and `bcrypt`. `create_access_token` embeds `iss="sankalp-api"`, `aud="sankalp-users"` (for regular/guest sessions) or `aud="sankalp-admin"` (for administrators), `token_type` (`"user"`, `"guest"`, or `"admin"`), `iat`, `exp`, and `jti`. `decode_and_verify_token` requires those claims and verifies the expected audience.
- **Session Storage:** JWTs are delivered exclusively via `HttpOnly` cookies (`sankalp_token` and `sankalp_admin_token`, `COOKIE_SECURE=True` automatically in production, configurable `COOKIE_SAMESITE` defaulting to `"lax"`). Raw tokens were removed from JSON auth responses, and frontend `localStorage` persistence was eliminated (`api.js` actively clears legacy `sankalp_token` and `sankalp_admin_token` keys).
- **Revocation Persistence & Bounds:** `/api/auth/logout` and `/api/admin/logout` record token `jti` in both bounded process memory (`_revoked_jtis`, capped at `10000` entries with expiration pruning) and MongoDB (`db.revoked_tokens`) when connected. No automated database index migration is run on startup; [`backend/scripts/create_security_indexes.py`](backend/scripts/create_security_indexes.py) provides manual unique/TTL index setup (`expires_at`, `expireAfterSeconds=0`).
- **Admin Credentials:** Hardcoded email/password fallbacks were removed; `get_admin_credentials_config()` requires `ADMIN_EMAIL` (compared via `secrets.compare_digest`) and `ADMIN_PASSWORD_HASH` (salted bcrypt hash).

### 3.2 CSRF, Cookies & CORS Configuration
- **Double-Submit CSRF:** Cookie-authenticated writes (`POST`, `PUT`, `PATCH`, `DELETE`) require matching `sankalp_csrf` cookie and `X-CSRF-Token` header (`secrets.compare_digest`). `GET /api/auth/csrf` reuses an existing valid `sankalp_csrf` cookie to avoid concurrent mount races, and [`frontend/src/lib/api.js`](frontend/src/lib/api.js) deduplicates `ensureCsrfCookie()` via `_csrfPromise`.
- **Origin & SameSite Compatibility:** [`vercel.json`](vercel.json) rewrites `/api/(.*)` to `/api/index.py` on the same domain, making `SameSite=Lax` + `Secure=True` fully compatible with production cookies and CSRF. For separate-origin deployments (`REACT_APP_BACKEND_URL` on a different host), `COOKIE_SAMESITE=none` is supported (`COOKIE_SECURE` auto-forced `True`), with the standard caveat that third-party cookie restrictions in strict browsers still favor same-origin Vercel routing.
- **CORS & Security Headers:** `parse_cors_origins()` strips wildcard `*`; security middleware attaches `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`, and `Strict-Transport-Security` (when `COOKIE_SECURE=True`).

### 3.3 Authorization, Privilege Isolation & Input Safety
- **Route Enforcement:** All 30 `/api/admin/*` endpoints depend on `get_current_admin` (explicitly rejecting guest/user tokens with `403` and cross-audience tokens with `401`/`403`). Private user/AI/write endpoints (`/api/margadarshak/*`, `/api/samarthya/*`, `/api/unnati/*`, `POST /api/sahyog/posts`, `POST /api/sahyog/mentor-request`) depend on `get_current_user`.
- **Ownership & Demo Isolation:** `Sahyog` posts overwrite `author` and `user_id` server-side from `db.users` (or isolate to synthetic non-persistent demo responses for guests). `Unnati` endpoints verify `user_id == current_user`. `DemoSessionManager.get_session` strictly rejects expired `demo_sessions` records. `AdminDashboard.js` no longer falls back silently to public endpoints when admin requests return `401`/`403`.
- **Injection & Validation:** Pydantic models set `extra="forbid"` to block unexpected fields and `$` operator injection; admin search filters and `backend/ingestion.py` escape queries via `re.escape()`; pagination limits clamp `1..100`; backend/frontend URL validators restrict links to `http://`/`https://`.

### 3.4 Rate Limiting & AI Safeguards
- **Limiter Architecture:** [`backend/rate_limit.py`](backend/rate_limit.py) provides an async sliding-window limiter (`SlidingWindowRateLimiter`, bounded `max_keys=10000`) covering `signup` (`5/10m`), `login` (`10/5m`), `admin_login` (`5/15m`), `guest_login` (`10/15m`), `margadarshak_recommend` (`30/5m` per user), `margadarshak_roadmap` (`30/5m` per user), `margadarshak_chat` (`20/10m` per `current_user` + `30/10m` per IP + `5`/session for guests), `samarthya_match` (`30/5m` per user), `sahyog_post` (`15/10m` per user), `sahyog_mentor` (`10/15m` per user), and `user_write` across `Samarthya`/`Unnati` mutations (`40/5m` per user).
- **Anti-Bypass & Limitations:** AI chat rate limits key on server-verified JWT `current_user` and client IP — never on client-supplied `session_id` — blocking `session_id` rotation bypasses. Limitation: on serverless deployments without Redis/Upstash, warm containers enforce local windows independently and cold starts reset counters.
- **AI Safeguards:** `Margadarshak` wraps user queries in `<user_query>` tags with instruction-isolation rules, caps output tokens at `600`, enforces `15.0s` timeouts (`asyncio.wait_for` around synchronous `google-genai` SDK thread calls and async HTTP calls), and falls back to `Curated Catalog` without disclosing key status.

### 3.5 MongoDB Protections & Preservation
- `MONGO_URL` and `DB_NAME` (`sankalp`), existing collections, and existing documents are completely unchanged.
- `backend/db.py` sets `connectTimeoutMS=5000`, `socketTimeoutMS=15000`, `maxPoolSize=10`, and logs only exception type names.
- No automated schema migration or index creation was executed against live Atlas.

---

## 4. Dependency & Apache License 2.0 Audit

### 4.1 Python Backend (`.venv`, `requirements.txt`, `backend/requirements.txt`)
- Installed stack: `PyJWT 2.15.1`, `bcrypt 5.1.0`, `fastapi 0.165.0`, `pydantic 2.14.4`, `motor 3.7.1`, `pymongo 4.20.2`, plus upgraded `certifi 2026.11.20` (`>=2026.10.18`), `pyasn1 0.6.5` (`>=0.6.5`), `urllib3 2.8.0` (`>=2.8.0`), and `pip 26.3`.
- `python -m pip check`: **No broken requirements found.**
- `api.osv.dev/v1/querybatch` across all **44** installed packages: **0 vulnerable packages.**

### 4.2 Frontend (`frontend/package.json`)
- **Production Runtime (`npm audit --omit=dev`):** **0 vulnerabilities.** (`react-router-dom@^7.18.7`, `zod@^4.6.7`, `axios` resolved cleanly; `react-scripts@5.0.1` moved to `devDependencies`).
- **Full Development Tree (`npm audit`):** **47 vulnerabilities** (`0 info`, `11 low`, `7 moderate`, `25 high`, `4 critical`) originating from build-time tooling — specifically direct `eslint` (`low`) and `react-scripts@5.0.1` (`high`, plus `45` transitive build/webpack/babel packages). CRA was intentionally preserved (`npm audit fix --force` avoided), and these build-time tools are not shipped in the production browser bundle.

### 4.3 Apache License 2.0 Compliance
- Official unmodified Apache License 2.0 text verified at [`LICENSE`](LICENSE).
- Copyright and third-party notices verified at [`NOTICE`](NOTICE) (covering `requirements.txt`, `frontend/package.json`, and 46 MIT-style shadcn/ui + Radix primitives in `frontend/src/components/ui/`).
- `"license": "Apache-2.0"` verified in both root [`package.json`](package.json) and [`frontend/package.json`](frontend/package.json); footer copyright notice updated in [`Footer.js`](frontend/src/components/Footer.js) and License section included in [`README.md`](README.md).

---

## 5. Automated Verification Results (Latest Post-Edit Runs)

| Check | Mode / Scope | Result |
| :--- | :--- | :--- |
| `.\.venv\Scripts\python.exe -m py_compile ...` | Syntax check on 9 backend/API/script files | **Exit 0** |
| `.\.venv\Scripts\python.exe test_verification.py` | Unit tests: academic eligibility, scoring, 4-stage roadmap, TTL cache, seeds | **5/5 PASSED** |
| `.\.venv\Scripts\python.exe test_demo_mode.py` | Offline ASGI + `InMemoryDB`: guest flow, all 6 modules, expiration `401`, admin/IDOR/dataset `403`, guest chat `429`, admin login & minimal `/api/health` | **11/11 PASSED (0 FAILED)** |
| `.\.venv\Scripts\python.exe tests/test_security_hardening.py` | Offline ASGI + `InMemoryDB`: wildcard CORS strip, missing/weak JWT & missing admin config `503`, headers, signup rules, CSRF missing/mismatch/reuse, invalid/expired tokens, user/admin logout JTI revocation, `aud` separation, IDOR, Sahyog server author & guest isolation, `extra="forbid"`, ReDoS escaping, `javascript:` URL `422`, limit bounds, AI timeout fallback, login/guest/chat-bypass/write `429` | **12/12 PASSED (0 FAILED)** |
| `from api.index import app` smoke check | Synthetic valid env vars | **Exit 0** (`7` top-level routes / `68` mounted `api_router` routes) |
| Working-tree secret scan | Non-ignored workspace scan | **0 real secrets** |
| `cd frontend && npm audit --omit=dev && npm run build` | Production JS dependency audit & CRACO build | **0 runtime vulns · Compiled cleanly** |

---

## 6. Production Environment Variable Checklist

Set these in Vercel Project Settings -> Environment Variables (never commit real `.env` files or put secrets in `REACT_APP_*`):

| Variable | Necessity | Purpose & Code Status |
| :--- | :--- | :--- |
| `ENVIRONMENT` | **Mandatory (Prod)** | Set to `production` (auto-enables `COOKIE_SECURE`, HSTS, and disables `/api/docs` + tracebacks). |
| `MONGO_URL` | **Mandatory** | MongoDB Atlas connection string. Preserve existing working cluster URI. |
| `DB_NAME` | **Mandatory** | Database name (`sankalp`). Preserve existing database name. |
| `JWT_SECRET_KEY` | **Mandatory** | Random ≥32-char signing key (`openssl rand -hex 32`); `503` if missing or weak placeholder. |
| `ADMIN_EMAIL` | **Mandatory** | Administrator login email (`secrets.compare_digest` check). |
| `ADMIN_PASSWORD_HASH` | **Mandatory** | Salted bcrypt `$2b$` hash of strong admin password. |
| `CORS_ORIGINS` | **Mandatory (Cross/Prod)** | Comma-separated explicit origins (no `*`), e.g. `https://sankalp1.vercel.app`. |
| `COOKIE_SECURE` | **Optional (Prod auto-True)** | Defaults to `True` when `ENVIRONMENT=production` (or `VERCEL=1`) and `LOCAL_DEV` ≠ `true`. |
| `COOKIE_SAMESITE` | **Optional** | Defaults to `lax` (recommended for same-origin Vercel routing). |
| `GEMINI_API_KEY` | **Optional** | Server-side Google Gemini API key (`call_gemini_api` fallback). |
| `GROK_API_KEY` (or `XAI_API_KEY`) | **Optional** | Used actively first in `call_ai_counselor()` (`call_grok_api`); falls back to Gemini then Curated Catalog if unset. |
| `REACT_APP_BACKEND_URL` | **Optional (Frontend)** | Leave empty for same-origin Vercel deployment (`vercel.json`); set to `http://localhost:8000` for local dev. |

*(Obsolete keys removed from code/config expectations: hardcoded fallback `JWT_SECRET_KEY`, plaintext `ADMIN_PASSWORD`, `EMERGENT_LLM_KEY`.)*

---

## 7. Historical Git Secret Audit & Safe Cleanup Verification

A full non-leaking scan across all **95 commits** and **249 unique `(blob, path)` pairs** found:
- **`MONGO_URL` in `backend/.env`:** Only contained `localhost` (`08e2d44392`, `c97c8a1460`, `e2e900647d`) — **no MongoDB Atlas credentials were ever committed.**
- **`frontend/.env`:** Contained only non-secret configuration (`ENABLE_HEALTH_CHECK`, `REACT_APP_BACKEND_URL`, `WDS_SOCKET_PORT`, and `REACT_APP_ENABLE_VISUAL_EDITS` boolean flag).
- **Genuine / Hardcoded Credentials Identified:**
  1. `EMERGENT_LLM_KEY` (`len=30`) in `backend/.env` (`e2e900647d`, `c97c8a1460`) and `DEPLOYMENT_READINESS_REPORT.md` (`a3ae4dfc0e`, `f4dabfde1f`) -> **Verify deactivated / rotate**.
  2. `JWT_SECRET_KEY` literals (`len=44` in `backend/.env`, `DEPLOYMENT_READINESS_REPORT.md`, `UNNATI_AND_AUTH_UPDATE.md`; `len=34/36` fallback literals across 16 historical commits of `backend/server.py`) -> **Replace in Vercel**.
  3. Historical hardcoded admin email/password literals (`len=14..27`) in `backend/server.py`, `test_demo_mode.py`, and `ADMIN_SYSTEM_DOCUMENTATION.md` -> **Replace with new `ADMIN_EMAIL` + `ADMIN_PASSWORD_HASH`**.

### Staging Cleanup Verification & Approval-Gated Commands
- **Verified Backup Bundle:** Created and validated outside the working directory (`sankalp1-pre-cleanup.bundle`, `git bundle verify` succeeded at `HEAD f4dabfde1f2e9c0c35e6406d9eef80acfb598b68`).
- **Isolated Rewrite Validation:** Executed `git-filter-repo --force --invert-paths --path backend/.env --path frontend/.env --path .gitconfig --path backend/package.json --replace-text ...` inside a separate scratch mirror/clone. Result: **95 -> 93 commits**, `* main` only (0 tags), re-scanned **93 commits / 242 blobs -> 0 remaining real secrets**.
- **Public History Impact Note:** Force-pushing rewritten history rewrites commit SHAs on `main`; any collaborators or forks must re-clone cleanly, and GitHub may briefly cache old commit views until garbage-collected (making credential rotation mandatory alongside rewrite).

After committing your working tree changes cleanly on `main` and verifying a fresh `git-filter-repo` pass in a fresh clone, run these approval-gated push commands only when ready:
```powershell
# Re-attach remote inside the clean rewritten clone after verifying log & secret scan:
git remote add origin https://github.com/atharvamore1905/Sankalp1.git
git push --force-with-lease origin main
```
