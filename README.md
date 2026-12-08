# Sankalp — AI-Powered Career Guidance & Skill Ecosystem

**Sankalp** is a full-stack career discovery, personalized roadmap, skill-gap analysis, progress tracking, and peer collaboration platform built for students and early-career learners.

- **License:** [Apache License 2.0](LICENSE) (see also [NOTICE](NOTICE))
- **Security Policy & Vulnerability Reporting:** [SECURITY.md](SECURITY.md)
- **Security Audit & Hardening Summary:** [SECURITY_AUDIT_REPORT.md](SECURITY_AUDIT_REPORT.md)

---

## Core Modules

1. **Jigyasa (Explore)** — Browse and search curated colleges, trending skills, courses, and job roles backed by MongoDB and public/admin-managed feeds.
2. **Drishtikon (Market Insights)** — Interactive career analytics, salary trend breakdowns, top growing roles, and domain distributions.
3. **Margadarshak (AI Mentor & Roadmaps)** — Deterministic eligibility/scoring engine (`backend/scoring.py`) generating personalized career matches and 4-stage learning roadmaps (`Foundation`, `Learning`, `Projects`, `Job Preparation`), paired with an AI counselor endpoint (`/api/margadarshak/chat`) that uses Google Gemini with a safe catalog fallback.
4. **Samarthya (Skill Matcher)** — Manage personal academic/project/skill profiles and compute job readiness and skill-gap matches.
5. **Unnati (Progress Tracker)** — Import 4-stage Margadarshak roadmaps, create custom goals, update progress states, and track completion percentages.
6. **Sahyog (Community & Mentorship)** — Share peer discussions, browse career resources, and submit mentor guidance requests.

Additionally included:
- **Guest / Demo Mode** — Instant exploration via **Continue as Guest** (`/api/auth/guest`) in an isolated, expiring `guest_<id>` session with sample data and strict write/admin isolation.
- **Admin Dashboard** — Dedicated administrator console for managing jobs, skills, courses, colleges, sync sources/runs, and audit logs.

---

## Architecture & Tech Stack

- **Frontend:** React 19, React Router (`v7`), CRACO, Tailwind CSS, Recharts, Axios
- **Backend:** Python 3.14, FastAPI, Pydantic v2, PyJWT (`HS256`), `bcrypt`, `google-genai`
- **Database:** MongoDB Atlas via Motor (`AsyncIOMotorClient`) & PyMongo
- **Deployment Target:** Vercel Serverless (`vercel.json`, `api/index.py`, `frontend/package.json`)

```
Sankalp1/
├── api/index.py                  # Vercel Python entrypoint exporting FastAPI app
├── backend/
│   ├── server.py                 # FastAPI app, auth/CSRF, security headers, API routes
│   ├── db.py                     # MongoDB client, TTL cache, DB fetch helpers
│   ├── demo.py                   # Isolated Guest/Demo profile & session manager
│   ├── ingestion.py              # Normalized dataset ingestion adapters
│   ├── migration.py              # Initial dataset seeding helpers
│   ├── models.py                 # MongoDB/domain Pydantic models
│   ├── rate_limit.py             # Sliding-window rate limiter
│   ├── scoring.py                # Deterministic eligibility, career scoring & roadmaps
│   ├── requirements.txt
│   └── scripts/
│       └── create_security_indexes.py  # Manual duplicate-check & index helper
├── frontend/
│   ├── src/lib/api.js            # Axios interceptor (HttpOnly cookies + X-CSRF-Token + URL check)
│   ├── src/context/              # User & Admin auth state providers
│   └── src/pages/                # Six modules + Auth + AdminDashboard
├── tests/
│   └── test_security_hardening.py
├── test_demo_mode.py
├── test_verification.py
├── .env.example
├── LICENSE
├── NOTICE
├── SECURITY.md
└── SECURITY_AUDIT_REPORT.md
```

---

## Local Development Setup

### Prerequisites
- Python 3.11+ (tested on Python 3.14)
- Node.js 18+ and npm
- A MongoDB Atlas URI (or local MongoDB instance)

### 1. Configure Environment Variables

Never commit real `.env` files. Copy the templates and fill in your local values:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Generate strong backend values locally:

```bash
# 64-char hex JWT secret
python -c "import secrets; print(secrets.token_hex(32))"

# Bcrypt hash for ADMIN_PASSWORD_HASH
python -c "import bcrypt; print(bcrypt.hashpw(b'YourStrongAdminPassword', bcrypt.gensalt()).decode())"
```

Key backend variables (`backend/.env`):
- `MONGO_URL`, `DB_NAME`
- `JWT_SECRET_KEY` (minimum 32 random characters)
- `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`
- `CORS_ORIGINS` (e.g. `http://localhost:3000`)
- Optional AI keys: `GEMINI_API_KEY`, `GROK_API_KEY`

Frontend (`frontend/.env.local`):
- `REACT_APP_BACKEND_URL=http://localhost:8000` (leave empty for same-origin Vercel deployment; never store secrets in `REACT_APP_*`)

### 2. Run the Backend

```bash
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# Linux/macOS: source .venv/bin/activate
pip install -r backend/requirements.txt
uvicorn backend.server:app --reload --port 8000
```

### 3. Run the Frontend

```bash
cd frontend
npm install
npm start
```

### 4. Optional Manual Database Index Script

Review and run the standalone index script manually against MongoDB when ready (runs a read-only duplicate check by default):

```bash
python backend/scripts/create_security_indexes.py
python backend/scripts/create_security_indexes.py --apply
```

---

## Testing & Verification

Run the offline backend and security verification suites:

```bash
python test_verification.py
python test_demo_mode.py
python tests/test_security_hardening.py
```

Build and audit the frontend:

```bash
cd frontend
npm audit --omit=dev
npm run build
```

---

## Security Highlights

- Authentication tokens are stored in `HttpOnly`, `SameSite=Lax` cookies (`Secure=True` in production), never persisted in `localStorage`.
- Mutating cookie-authenticated endpoints enforce double-submit CSRF headers (`sankalp_csrf` + `X-CSRF-Token`).
- JWTs bind `iss`, role-specific `aud`, `token_type`, and `jti` revocation upon logout.
- Strict CORS origin allowlists, HTTP security headers, Pydantic `extra="forbid"` validation, escaped regex search filters, external URL scheme validation, bounded pagination, and rate limiting.

See [SECURITY.md](SECURITY.md) for vulnerability disclosure instructions and [SECURITY_AUDIT_REPORT.md](SECURITY_AUDIT_REPORT.md) for full hardening details.

---

## License

Copyright 2026 Atharva More. Licensed under the [Apache License, Version 2.0](LICENSE).
