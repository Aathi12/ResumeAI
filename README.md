# ResumeAI – AI Resume Analyzer & Job Matcher

ResumeAI is a full-stack SaaS web application built with React 19, TypeScript, Flask, MySQL 8, PyMuPDF, Scikit-learn, and ReportLab. It helps job seekers evaluate how well their PDF resume aligns with target job descriptions using transparent skill matching, keyword coverage, TF-IDF cosine similarity, actionable improvement suggestions, and downloadable PDF reports.

> **Scoring Disclaimer:** ResumeAI scores are transparent similarity estimates computed from extracted resume text and job description content. They do not guarantee ATS acceptance, interview selection, or employment.

---

## Features

- **Secure Authentication:** Registration, login, Werkzeug password hashing, JWT access tokens, protected routes, rate limiting, and tab-scoped session handling.
- **PDF Resume Management:** Drag-and-drop and click-to-upload PDF upload (up to 5 MB), `%PDF-` signature validation, PyMuPDF text extraction, scanned-PDF detection (clear notice that OCR is not yet supported), extracted text preview, and safe per-user file deletion.
- **Job Description Management:** Full CRUD (`create`, `list`, `search`, `view`, `edit`, `delete`) with validation up to 30,000 characters.
- **Transparent Resume Analysis Engine:**
  - Configurable JSON skill dictionary with token-boundary matching (preventing false partial matches such as `C` inside `CSS` or `Java` inside `JavaScript`).
  - Weighted score calculation: **50% Skill Coverage + 30% Keyword Relevance + 20% TF-IDF Cosine Similarity**.
  - Matched skills, missing skills, and honest, non-fabricating improvement suggestions.
- **Analysis History & Dashboard:** Live user metrics (uploaded resumes, saved job descriptions, analyzed count, average match score, matched-skill frequency chart), history list, detailed score breakdown modal, and deletion.
- **PDF Report Export:** Server-generated multi-page ReportLab PDF reports (`GET /api/analysis/<id>/report`) downloadable directly from analysis results and history details.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Axios, Chart.js (`react-chartjs-2`), Lucide React
- **Backend:** Python 3.12, Flask, Flask-SQLAlchemy, Flask-Migrate (Alembic), Flask-JWT-Extended, Flask-CORS, Flask-Limiter, Gunicorn
- **Database:** MySQL 8 (`PyMySQL`), SQLite (automated testing)
- **PDF & NLP:** PyMuPDF (`fitz`), Scikit-learn (`TfidfVectorizer`, `cosine_similarity`), ReportLab
- **Testing:** Pytest (backend), Vitest + React Testing Library (frontend)
- **Containerization & Hosting Targets:** Docker, Docker Compose, Nginx, Vercel (frontend), Render (backend), Managed MySQL 8

---

## Architecture Overview

```text
┌─────────────────────────────┐         HTTPS / REST + JWT          ┌──────────────────────────────┐
│   React 19 + Vite SPA       │  ─────────────────────────────────► │   Flask API (Gunicorn WSGI)  │
│   - AuthContext & Axios     │ ◄─────────────────────────────────  │   - Auth, Resumes, Jobs,     │
│   - Chart.js & Lucide UI    │     JSON / application/pdf Blob     │     Analysis, PDF Reports    │
└─────────────────────────────┘                                     └──────────────┬───────────────┘
                                                                                   │
                                                     ┌─────────────────────────────┼─────────────────────────────┐
                                                     ▼                             ▼                             ▼
                                       ┌──────────────────────────┐  ┌──────────────────────────┐  ┌──────────────────────────┐
                                       │  PyMuPDF + Scikit-learn  │  │   ReportLab PDF Engine   │  │   MySQL 8 (SQLAlchemy)   │
                                       │  + skills_dictionary.json│  │   (In-memory BytesIO)    │  │   users, resumes, jobs,  │
                                       └──────────────────────────┘  └──────────────────────────┘  │   resume_analyses        │
                                                                                                   └──────────────────────────┘
```

---

## Project Folder Structure

```text
resumeai/
├── backend/
│   ├── app/
│   │   ├── models/                 # User, Resume, JobDescription, ResumeAnalysis
│   │   ├── routes/                 # health, auth, resumes, jobs, analysis blueprints
│   │   ├── services/               # pdf_service, analysis_service, pdf_report_service, skills_dictionary.json
│   │   ├── utils/                  # auth helpers, input validators
│   │   ├── __init__.py             # Flask app factory, CORS, security headers, error handlers
│   │   └── extensions.py           # db, migrate, jwt, cors, limiter
│   ├── migrations/                 # Alembic migration scripts
│   ├── tests/                      # Pytest unit & integration suites
│   ├── uploads/                    # Server-side UUID PDF storage (gitignored)
│   ├── .env.example
│   ├── config.py
│   ├── Dockerfile
│   ├── gunicorn.conf.py
│   ├── pytest.ini
│   ├── requirements.txt
│   ├── run.py
│   └── wsgi.py
├── frontend/
│   ├── src/
│   │   ├── __tests__/              # Vitest + React Testing Library tests
│   │   ├── components/             # Reusable UI, layout, analysis, and upload components
│   │   ├── context/                # AuthContext, ToastContext
│   │   ├── hooks/                  # useAuth, useToast
│   │   ├── layouts/                # DashboardLayout
│   │   ├── pages/                  # Landing, Auth, Dashboard, Analyzer, Resumes, Jobs, History, Settings, 404
│   │   ├── services/               # Axios client, JWT interceptors, typed API functions
│   │   ├── types/                  # TypeScript API/UI interfaces
│   │   └── utils/                  # Token storage, validators, download & formatting helpers
│   ├── .env.example
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   ├── vercel.json
│   └── vite.config.ts
├── docs/
│   ├── DEPLOYMENT.md               # Vercel, Render, Managed MySQL, and Docker deployment guide
│   └── README.md
├── .env.example
├── .gitignore
├── docker-compose.yml
└── README.md
```

---

## Local Installation & Setup (Windows PowerShell)

### 1. Environment Setup

Copy the example environment templates and fill in your local values (never commit `.env` files):

```powershell
cd C:\Users\acer\.gemini\antigravity\scratch\resumeai
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Key environment variables:
- **Backend (`backend/.env`):** `FLASK_ENV`, `SECRET_KEY`, `JWT_SECRET_KEY`, `DATABASE_URL` (or `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`), `CORS_ORIGINS`, `UPLOAD_FOLDER`, `MAX_CONTENT_LENGTH`.
- **Frontend (`frontend/.env`):** `VITE_API_BASE_URL` (e.g. `http://127.0.0.1:5000/api`), `VITE_APP_NAME`.

### 2. Database Setup (MySQL 8) & Migrations

Create the MySQL 8 database:

```sql
CREATE DATABASE IF NOT EXISTS resumeai_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Run Alembic migrations after updating `DATABASE_URL` in `backend/.env`:

```powershell
cd C:\Users\acer\.gemini\antigravity\scratch\resumeai\backend
$env:FLASK_APP = "run.py"
.\.venv\Scripts\flask.exe db upgrade
```

### 3. Backend Installation & Run

```powershell
cd C:\Users\acer\.gemini\antigravity\scratch\resumeai\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Local development server
python run.py

# Production WSGI server (on Linux / Render / Docker)
# gunicorn --config gunicorn.conf.py wsgi:app
```

### 4. Frontend Installation & Run

```powershell
cd C:\Users\acer\.gemini\antigravity\scratch\resumeai\frontend
npm install

# Local development server (http://127.0.0.1:5173)
npm run dev
```

---

## Testing & Production Build

```powershell
# Backend tests (uses isolated TestingConfig + in-memory SQLite)
cd C:\Users\acer\.gemini\antigravity\scratch\resumeai\backend
.\.venv\Scripts\pytest.exe -v

# Frontend unit/integration tests
cd C:\Users\acer\.gemini\antigravity\scratch\resumeai\frontend
npm test

# Frontend TypeScript check + production Vite bundle
npm run build
```

---

## API Endpoint Summary

| Group | Method & Path | Auth | Description |
| --- | --- | --- | --- |
| Health | `GET /api/health` | Public | Service & database connectivity status |
| Auth | `POST /api/auth/register` | Public (10/min) | Register new user |
| Auth | `POST /api/auth/login` | Public (10/min) | Authenticate & issue Bearer JWT |
| Auth | `GET /api/auth/me` | JWT | Fetch authenticated user profile |
| Resumes | `POST /api/resumes/upload` | JWT (20/min) | Upload PDF (<= 5 MB) & extract text |
| Resumes | `GET /api/resumes` | JWT | List user's uploaded resumes |
| Resumes | `GET /api/resumes/<id>` | JWT (Owner) | Get resume metadata |
| Resumes | `GET /api/resumes/<id>/text` | JWT (Owner) | Get extracted resume text |
| Resumes | `DELETE /api/resumes/<id>` | JWT (Owner) | Delete resume record & stored file |
| Jobs | `POST /api/jobs` | JWT (30/min) | Create job description |
| Jobs | `GET /api/jobs` | JWT | List/search (`?q=`) user's jobs |
| Jobs | `GET /api/jobs/<id>` | JWT (Owner) | Get job description details |
| Jobs | `PUT /api/jobs/<id>` | JWT (Owner) | Update job description |
| Jobs | `DELETE /api/jobs/<id>` | JWT (Owner) | Delete job description |
| Analysis | `POST /api/analysis/analyze` | JWT (30/min) | Analyze resume vs job description |
| Analysis | `GET /api/analysis` | JWT | List user's analysis history |
| Analysis | `GET /api/analysis/<id>` | JWT (Owner) | Get full analysis details |
| Analysis | `GET /api/analysis/<id>/report` | JWT (Owner) | Download ReportLab PDF report |
| Analysis | `DELETE /api/analysis/<id>` | JWT (Owner) | Delete analysis record |

---

## Security Notes

- **Passwords & Tokens:** Passwords are hashed with Werkzeug (`generate_password_hash`). JWTs are signed with `JWT_SECRET_KEY` and expire based on `JWT_ACCESS_TOKEN_EXPIRES_SECONDS`. On the client, tokens are stored in tab-scoped `sessionStorage` rather than `localStorage` because the API returns bearer tokens in JSON rather than `HttpOnly` cookies; standard XSS hygiene remains essential.
- **Resource Ownership:** Every resume, job description, analysis, and PDF report route checks ownership against `get_jwt_identity()`, returning `403` for cross-user access and `404` for missing records.
- **Upload Safety:** PDF uploads enforce `.pdf` extension, `%PDF-` signature validation, 5 MB max size, PyMuPDF validation, server-generated UUID filenames, and `Path.resolve()` containment checks against path traversal.
- **HTTP Hardening:** Production disables Flask debug mode (`DEBUG = False`), applies `ProxyFix` for proxy IP/scheme handling, exposes `Content-Disposition` explicitly via CORS, and sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Cache-Control: no-store` on sensitive auth/report responses.

---

## Screenshots

- _Landing Page:_ `docs/screenshots/landing.png` *(placeholder — capture after deployment/local run)*
- _Dashboard:_ `docs/screenshots/dashboard.png` *(placeholder)*
- _Resume Analyzer & Match Breakdown:_ `docs/screenshots/analyzer.png` *(placeholder)*
- _Analysis History & PDF Report Export:_ `docs/screenshots/history.png` *(placeholder)*

---

## Deployment Preparation

Full step-by-step deployment instructions for **Vercel (Frontend)**, **Render (Backend)**, **Managed MySQL 8**, and **Docker Compose** are available in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## License

MIT License
