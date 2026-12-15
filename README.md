# ResumeAI – AI Resume Analyzer & Job Matcher

**GitHub Repository:** https://github.com/Aathi12/ResumeAI

ResumeAI is a production-ready full-stack SaaS web application built with React 19, TypeScript, Vite, Tailwind CSS v4, Python 3.12, Flask, SQLAlchemy, MySQL 8, PyMuPDF, Scikit-learn, and ReportLab. It enables job seekers to upload PDF resumes, manage saved job descriptions, compute transparent match scores, inspect matched and missing skills, review actionable improvement suggestions, track analysis history, and download structured PDF reports.

> **Scoring Disclaimer:** ResumeAI match scores are transparent estimates calculated from extracted resume text and job description content. They do not guarantee ATS acceptance, interview selection, or employment.

---

## Features

- **Authentication & Security:** User registration, login, Werkzeug password hashing, JWT bearer authentication, protected React routes, tab-scoped session storage, rate limiting, and strict per-user resource ownership checks.
- **PDF Resume Upload & Extraction:** Drag-and-drop / click upload (<= 5 MB), `%PDF-` magic-byte validation, PyMuPDF text extraction, scanned-PDF detection (OCR notice), extracted text preview, and safe deletion.
- **Job Description Management:** Full CRUD (`create`, `list`, `search`, `view`, `edit`, `delete`) up to 30,000 characters.
- **Resume Analysis Engine:**
  - Configurable JSON skill dictionary (`skills_dictionary.json`) with token-boundary matching.
  - Weighted scoring: **50% Skill Coverage + 30% Keyword Relevance + 20% TF-IDF Cosine Similarity**.
  - Matched skills, missing skills, and honest improvement suggestions.
- **Dashboard & History:** Real database metrics (uploaded resumes, saved job descriptions, analyzed count, average match score, matched-skill frequency chart), history list, detail modals, and deletion.
- **PDF Report Export:** Server-side multi-page ReportLab PDF generation (`GET /api/analysis/<id>/report`) streamed directly from memory.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Axios, Chart.js (`react-chartjs-2`), Lucide React
- **Backend:** Python 3.12, Flask, Flask-SQLAlchemy, Flask-Migrate (Alembic), Flask-JWT-Extended, Flask-CORS, Flask-Limiter, Gunicorn
- **Database:** MySQL 8 (`PyMySQL`), SQLite (automated testing)
- **PDF & NLP:** PyMuPDF (`fitz`), Scikit-learn (`TfidfVectorizer`, `cosine_similarity`), ReportLab
- **Testing:** Pytest (backend), Vitest + React Testing Library (frontend)
- **Deployment Targets:** Vercel (Frontend), Render (Backend), Persistent Managed MySQL 8 (Database), Docker / Docker Compose

---

## Production Architecture

```text
┌─────────────────────────────┐         HTTPS / REST + JWT          ┌──────────────────────────────┐
│   Vercel (React + Vite SPA) │  ─────────────────────────────────► │  Render (Flask + Gunicorn)   │
│   - vercel.json SPA routing │ ◄─────────────────────────────────  │  - Auth, Resumes, Jobs,      │
│   - VITE_API_BASE_URL       │     JSON / application/pdf Blob     │    Analysis, PDF Reports     │
└─────────────────────────────┘                                     └──────────────┬───────────────┘
                                                                                   │
                                                     ┌─────────────────────────────┼─────────────────────────────┐
                                                     ▼                             ▼                             ▼
                                       ┌──────────────────────────┐  ┌──────────────────────────┐  ┌──────────────────────────┐
                                       │  PyMuPDF + Scikit-learn  │  │   ReportLab PDF Engine   │  │   Managed MySQL 8        │
                                       │  + skills_dictionary.json│  │   (In-memory BytesIO)    │  │   users, resumes, jobs,  │
                                       └──────────────────────────┘  └──────────────────────────┘  │   resume_analyses        │
                                                                                                   └──────────────────────────┘
```

---

## Project Structure

```text
resumeai/
├── backend/
│   ├── app/
│   │   ├── models/                 # User, Resume, JobDescription, ResumeAnalysis
│   │   ├── routes/                 # health, auth, resumes, jobs, analysis
│   │   ├── services/               # pdf_service, analysis_service, pdf_report_service, skills_dictionary.json
│   │   ├── utils/                  # auth helpers, validators
│   │   ├── __init__.py             # App factory, ProxyFix, CORS, security headers, error handlers
│   │   └── extensions.py           # db, migrate, jwt, cors, limiter
│   ├── migrations/                 # Alembic migrations
│   ├── tests/                      # Pytest suites
│   ├── uploads/                    # UUID PDF storage (gitignored)
│   ├── .env.example
│   ├── config.py
│   ├── Dockerfile
│   ├── gunicorn.conf.py
│   ├── requirements.txt
│   ├── run.py
│   └── wsgi.py
├── frontend/
│   ├── src/
│   │   ├── __tests__/              # Vitest + React Testing Library suites
│   │   ├── components/             # UI, layout, analysis, and upload components
│   │   ├── context/                # AuthContext, ToastContext
│   │   ├── hooks/                  # useAuth, useToast
│   │   ├── layouts/                # DashboardLayout
│   │   ├── pages/                  # Landing, Auth, Dashboard, Analyzer, Resumes, Jobs, History, Settings, 404
│   │   ├── services/               # Axios client, JWT interceptors, typed API methods
│   │   ├── types/                  # TypeScript interfaces
│   │   └── utils/                  # Token storage, validators, download & formatting helpers
│   ├── .env.example
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   ├── vercel.json
│   └── vite.config.ts
├── docs/
│   ├── DEPLOYMENT.md
│   └── README.md
├── DEPLOYMENT_GUIDE.md             # Cloud deployment guide (MySQL 8, Render, Vercel)
├── PRODUCTION_CHECKLIST.md         # Production status & checklist
├── docker-compose.yml
├── render.yaml
├── .env.example
├── .gitignore
└── README.md
```

---

## Local Development Setup (Windows PowerShell)

### 1. Environment Setup

Copy the example environment templates (never commit `.env` files):

```powershell
cd C:\Users\acer\.gemini\antigravity\scratch\resumeai
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

### 2. Database Setup (MySQL 8) & Migrations

Create the MySQL 8 database:

```sql
CREATE DATABASE IF NOT EXISTS resumeai_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Update `DATABASE_URL` in `backend/.env`, then run Alembic migrations:

```powershell
cd C:\Users\acer\.gemini\antigravity\scratch\resumeai\backend
$env:FLASK_APP = "wsgi.py"
.\.venv\Scripts\flask.exe db upgrade
```

### 3. Run Backend & Frontend Locally

```powershell
# Backend (Terminal 1) -> http://127.0.0.1:5000
cd C:\Users\acer\.gemini\antigravity\scratch\resumeai\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python run.py

# Frontend (Terminal 2) -> http://127.0.0.1:5173
cd C:\Users\acer\.gemini\antigravity\scratch\resumeai\frontend
npm install
npm run dev
```

---

## Testing & Production Build

```powershell
# Backend tests (isolated SQLite TestingConfig)
cd C:\Users\acer\.gemini\antigravity\scratch\resumeai\backend
.\.venv\Scripts\pytest.exe -v

# Frontend unit/integration tests
cd C:\Users\acer\.gemini\antigravity\scratch\resumeai\frontend
npm test

# Frontend TypeScript check + production Vite build
npm run build
```

---

## Cloud Deployment Summary

Detailed instructions are provided in [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) and [PRODUCTION_CHECKLIST.md](PRODUCTION_CHECKLIST.md):

- **Database (Managed MySQL 8):** Provision `resumeai_db` (`utf8mb4`) and configure `DATABASE_URL=mysql+pymysql://<user>:<pass>@<host>:<port>/resumeai_db?charset=utf8mb4`.
- **Backend (Render):** Use `Root Directory: backend`, `Build Command: pip install -r requirements.txt`, `Start Command: gunicorn --config gunicorn.conf.py wsgi:app`, `Health Check Path: /api/health` (see [render.yaml](render.yaml)). Run `FLASK_APP=wsgi.py flask db upgrade` against production MySQL.
- **Frontend (Vercel):** Use `Root Directory: frontend`, `Framework: Vite`, `Build Command: npm run build`, `Output Directory: dist`, `VITE_API_BASE_URL=https://<your-render-backend>.onrender.com`, and [frontend/vercel.json](frontend/vercel.json) for SPA rewrites. Update `CORS_ORIGINS` on Render to match the deployed Vercel URL.

### Required Environment Variables

- **Backend:** `FLASK_APP`, `FLASK_ENV`, `SECRET_KEY`, `JWT_SECRET_KEY`, `JWT_ACCESS_TOKEN_EXPIRES_SECONDS`, `DATABASE_URL` (or `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`), `CORS_ORIGINS`, `UPLOAD_FOLDER`, `MAX_CONTENT_LENGTH`, `RATELIMIT_STORAGE_URI`
- **Frontend:** `VITE_API_BASE_URL`, `VITE_APP_NAME`

---

## Production Troubleshooting

- **CORS Errors:** Confirm `CORS_ORIGINS` on Render exactly matches the deployed Vercel origin (`https://...`, no trailing slash). Wildcard `*` is intentionally blocked in production.
- **Database Connection / `MySQLdb` Errors:** Ensure `DATABASE_URL` uses `mysql+pymysql://` (auto-normalized in `config.py`), special characters in passwords are URL-encoded, and TLS settings (`MYSQL_SSL_REQUIRED=true` or `MYSQL_SSL_CA`) match your MySQL host.
- **404 on Browser Refresh:** Confirm `frontend/vercel.json` (Vercel) or `frontend/nginx.conf` (Docker) is active.
- **PDF Filename Missing on Download:** Confirm `expose_headers=["Content-Disposition"]` is active on Flask-CORS (configured in `backend/app/__init__.py`).

---

## Security Notes

- Passwords are hashed using Werkzeug; plain-text passwords and `password_hash` are never returned by API responses.
- Every protected endpoint enforces JWT authentication (`401`) and per-user ownership (`403` on cross-user access).
- PDF uploads validate `.pdf` extension, `%PDF-` signature, 5 MB limit, and store files under server-generated UUID names with path-traversal checks.
- Production mode disables Flask `DEBUG`, applies `ProxyFix`, enforces secret/DB configuration, and sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Cache-Control: no-store` on auth and report routes.
- Client JWTs are stored in tab-scoped `sessionStorage` because the API issues JSON bearer tokens rather than `HttpOnly` cookies.

---

## License

MIT License
