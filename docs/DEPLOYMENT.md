# ResumeAI Deployment Guide

This guide covers preparing and deploying ResumeAI across:
- **Database:** Managed MySQL 8 provider (e.g., Aiven, AWS RDS, Railway MySQL, DigitalOcean Managed MySQL)
- **Backend:** Render (or any Python WSGI / Docker host)
- **Frontend:** Vercel (or any static SPA host)
- **Containers:** Docker & Docker Compose for self-hosted or production-like verification

---

## 1. Managed MySQL 8 Database Setup

1. Provision a MySQL 8 database instance on your cloud provider.
2. Create the application database if your provider does not auto-create it:
   ```sql
   CREATE DATABASE IF NOT EXISTS resumeai_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
3. Construct the SQLAlchemy PyMySQL connection string:
   ```text
   mysql+pymysql://<USER>:<URL_ENCODED_PASSWORD>@<HOST>:<PORT>/resumeai_db
   ```
   - Alternatively, supply `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, and `MYSQL_PASSWORD` separately (handled automatically in `backend/config.py`).

---

## 2. Backend Deployment (Render)

Create a **Web Service** on Render connected to your GitHub repository:

- **Root Directory:** `backend`
- **Runtime:** Python 3.12
- **Build Command:**
  ```bash
  pip install -r requirements.txt
  ```
- **Pre-Deploy / Migration Command:**
  ```bash
  FLASK_APP=wsgi.py flask db upgrade
  ```
- **Start Command:**
  ```bash
  gunicorn --config gunicorn.conf.py wsgi:app
  ```
- **Health Check Path:** `/api/health`

### Required Backend Environment Variables

| Variable | Description | Example / Notes |
| --- | --- | --- |
| `FLASK_APP` | Flask entrypoint module | `wsgi.py` |
| `FLASK_ENV` | Runtime environment (`production` disables debug & enforces secrets) | `production` |
| `SECRET_KEY` | Flask secret key (32+ random characters) | Generate with `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `JWT_SECRET_KEY` | Separate JWT signing secret (32+ random characters) | Generate a different random 48-byte string |
| `JWT_ACCESS_TOKEN_EXPIRES_SECONDS` | JWT lifetime in seconds | `3600` |
| `DATABASE_URL` | Managed MySQL 8 URI | `mysql+pymysql://...` |
| `CORS_ORIGINS` | Allowed frontend origin(s), comma-separated, **no trailing slash** | `https://<your-frontend-domain>` |
| `UPLOAD_FOLDER` | Directory for uploaded PDF resumes (mount persistent disk on Render if needed) | `uploads` |
| `MAX_CONTENT_LENGTH` | Max upload size in bytes | `5242880` |
| `RATELIMIT_STORAGE_URI` | Rate-limiter storage (`memory://` for single instance, or `redis://...` for multi-worker) | `memory://` or Redis URL |

> **Important Note on Persistent Disk & Multi-Worker Rate Limiting:**
> On Render free/ephemeral instances, local `uploads/` files are reset on redeploy unless you mount a Render Persistent Disk at `/opt/render/project/src/backend/uploads`. If you run multiple Gunicorn workers (`WEB_CONCURRENCY > 1`), configure a shared Redis backend via `RATELIMIT_STORAGE_URI` so rate limits apply consistently across workers.

---

## 3. Frontend Deployment (Vercel)

Create a new project on Vercel connected to your GitHub repository:

- **Framework Preset:** Vite
- **Root Directory:** `frontend`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **SPA Routing:** Configured via `frontend/vercel.json` (`rewrites` all routes to `/index.html` so React Router direct links and browser refreshes work).

### Required Frontend Environment Variables

| Variable | Description | Example / Notes |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Full HTTPS URL of your deployed backend `/api` prefix | `https://<your-backend-service>/api` |
| `VITE_APP_NAME` | Application display title | `ResumeAI` |

After deploying the frontend, copy its exact `https://...` origin (without trailing slash) into the backend's `CORS_ORIGINS` environment variable and redeploy/restart the backend.

---

## 4. Docker Compose Setup

To run the full stack (`mysql` + `backend` + `frontend` Nginx) in containers:

1. Copy the root environment template and populate real passwords/secrets:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Build and start the stack:
   ```powershell
   docker compose up --build -d
   ```
3. Verify services and health:
   ```powershell
   docker compose ps
   Invoke-RestMethod http://127.0.0.1:8080/api/health
   ```
4. Open `http://127.0.0.1:8080` in your browser.

---

## 5. Post-Deployment Verification

1. **Health Check:**
   Request `GET https://<your-backend-service>/api/health` and confirm:
   ```json
   {
     "status": "ok",
     "service": "resumeai-backend",
     "database": "connected",
     "database_error": null
   }
   ```
2. **Auth Flow:** Register a test account, sign in, and confirm `GET /api/auth/me` returns `200`.
3. **Upload & Analysis Flow:** Upload a small PDF resume, create a job description, run `/api/analysis/analyze`, and download the PDF report (`/api/analysis/<id>/report`).
4. **SPA Refresh Check:** Refresh `/dashboard` or `/history` directly in the browser to confirm `vercel.json` / `nginx.conf` fallback works without `404`.

---

## 6. Troubleshooting Common Deployment Issues

- **CORS Errors in Browser (`Access-Control-Allow-Origin` missing):**
  Ensure `CORS_ORIGINS` on the backend matches the exact frontend origin (`https://...`) with no trailing slash, and `FLASK_ENV=production` is set.
- **PDF Download Falls Back to Generic Filename:**
  Ensure `expose_headers=["Content-Disposition"]` is active in `backend/app/__init__.py` (already configured) so cross-origin browsers allow JavaScript to read `Content-Disposition`.
- **Backend Crashes on Startup in Production:**
  `ProductionConfig` intentionally refuses to boot if `SECRET_KEY`, `JWT_SECRET_KEY`, or `DATABASE_URL` / `MYSQL_*` are missing. Verify all required environment variables are set.
- **MySQL Connection Errors (`OperationalError` / `1045` / `2003`):**
  Verify database firewall / trusted IP settings, confirm `resumeai_db` exists, URL-encode special characters in passwords, and run `flask db upgrade`.
- **Nginx Returns `413 Request Entity Too Large`:**
  `frontend/nginx.conf` sets `client_max_body_size 6M;` to accommodate 5 MB PDF uploads. If using another reverse proxy, ensure its body size limit is at least 6 MB.
