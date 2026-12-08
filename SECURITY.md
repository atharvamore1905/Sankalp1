# Security Policy — Project Sankalp

## Supported Versions

Security updates and dependency patches are maintained on the active `main` branch of `atharvamore1905/Sankalp1`.

| Version / Branch | Security Support Status |
| :--- | :--- |
| `main` (current hardened release) | Supported |
| Historical commits prior to hardening | Unsupported (contained exposed development artifacts pending maintainer history purge) |

## Reporting a Vulnerability

If you discover a security vulnerability in **Project Sankalp**, please **do not** disclose it in a public GitHub issue, pull request, or discussion thread.

Instead:
1. **Use GitHub Private Vulnerability Reporting** via the repository's **Security -> Advisories -> Report a vulnerability** workflow on GitHub (`atharvamore1905/Sankalp1`), or contact the repository maintainer directly.
2. Include:
   - Affected endpoint(s), component(s), or file path(s)
   - Reproduction steps or proof of concept (without including real credentials or live user data)
   - Expected vs. actual behavior and potential impact
3. **Response Targets** (best-effort for this academic and portfolio project):
   - **Acknowledgment**: within 3–5 business days
   - **Triage & Assessment**: within 7 business days
   - **Remediation & Coordinated Disclosure**: once a fix is verified and deployed

Please avoid testing denial-of-service loads against hosted deployments or attempting to access production databases or third-party accounts.

## Implemented Security Controls

### Authentication & Session Management
- **HttpOnly Cookies**: Regular users, Demo/Guest sessions, and Administrators receive signed `PyJWT` HS256 tokens stored in `HttpOnly`, `SameSite=Lax` cookies (`sankalp_token` and `sankalp_admin_token`), with `Secure=True` automatically enforced in production.
- **No Frontend Token Persistence**: JWTs are no longer returned in JSON login responses or persisted in browser `localStorage` / `sessionStorage`.
- **Token Claims & Separation**: Every token binds `iss` (`sankalp`), role-specific `aud` (`sankalp-users` vs. `sankalp-admin`), `token_type` (`user`, `guest`, or `admin`), `iat`, `exp`, and a unique `jti`.
- **Server-Side Revocation**: Logging out via `POST /api/auth/logout` or `POST /api/admin/logout` records the token `jti` in the revocation store (`db.revoked_tokens` with an in-memory bounded fallback) and clears auth cookies.
- **Admin Credential Verification**: Administrator login validates `ADMIN_EMAIL` using `secrets.compare_digest` and verifies passwords against a salted bcrypt hash (`ADMIN_PASSWORD_HASH`). No default admin passwords or fallback JWT signing secrets exist in source code.

### CSRF Protection & Browser Hardening
- **Double-Submit CSRF Protection**: Cookie-authenticated mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) require the `X-CSRF-Token` header matching the `sankalp_csrf` cookie (fetched from `GET /api/auth/csrf` or refreshed on auth).
- **Strict CORS Allowlist**: `CORS_ORIGINS` is parsed explicitly; wildcard `*` is stripped, and `allow_credentials=True` is restricted to configured origins.
- **HTTP Security Headers**: Backend responses include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Content-Security-Policy`, and `Strict-Transport-Security` (in production).
- **Safe URL Rendering**: External links in frontend detail views (`CollegeDetail.js`, `SkillDetail.js`) are validated through `isSafeHttpUrl()` before rendering, and backend course creation rejects non-HTTP(S) schemes such as `javascript:` and `data:`.

### Authorization, Guest Isolation & Input Validation
- **Strict Route Protection**: AI counseling (`Margadarshak`), skill matching (`Samarthya`), progress tracking (`Unnati`), collaboration post/mentor submissions (`Sahyog`), and all `/api/admin/*` endpoints enforce server-side authentication and ownership/role checks.
- **Authoritative Server Identity**: `Sahyog` posts derive `author` and `user_id` from server state rather than trusting client-supplied author fields.
- **Guest / Demo Isolation**: Guest sessions (`guest_<id>`) cannot access `/api/admin/*`, write to shared database collections, or touch other users' `Unnati` records. Expired persisted demo sessions (`db.demo_sessions`) are rejected and never revived.
- **Strict Schemas & Injection Defense**: Request bodies use Pydantic models with `extra="forbid"`; admin search filters escape regex metacharacters with `re.escape()`; pagination limits are bounded (`1..100`); AI counselor queries wrap user text in `<user_query>` tags and enforce a 15-second timeout (`asyncio.wait_for`) with a deterministic non-leaking fallback.
- **Rate Limiting**: In-process sliding-window rate limiting (`backend/rate_limit.py`) protects login, signup, guest session creation, Sahyog posting, and AI chat routes (5 queries/hour per IP/guest for guest chat). Note that on serverless multi-instance platforms, per-container counters are independent unless backed by a shared store.

## Deployment & Environment Configuration

All sensitive credentials must be configured exclusively via environment variables (such as Vercel Project Environment Variables or an untracked local `.env` file). **Never** commit real `.env` files, API keys, passwords, or database URIs, and **never** expose secrets in `REACT_APP_*` frontend variables.

Required backend variables (see [`backend/.env.example`](backend/.env.example) and [`.env.example`](.env.example)):
- `MONGO_URL` & `DB_NAME`
- `JWT_SECRET_KEY` (at least 32 cryptographically random characters)
- `ADMIN_EMAIL` & `ADMIN_PASSWORD_HASH` (bcrypt hash)
- `CORS_ORIGINS` (comma-separated allowed origins, without `*`)
- Optional AI provider keys: `GEMINI_API_KEY`, `GROK_API_KEY`

For database index hygiene without risking automated production schema changes, review and run [`backend/scripts/create_security_indexes.py`](backend/scripts/create_security_indexes.py) manually (dry-run by default; `--apply` after confirming no duplicates).

## Licensing

Project Sankalp is licensed under the **Apache License 2.0** (see [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE)).
