# ResumeAI — Live Production Deployment Guide

**Repository:** https://github.com/Aathi12/ResumeAI (`main` branch)  
**Architecture:** Vercel (React 19 + Vite) -> Render (Flask + Gunicorn) -> Persistent Managed MySQL 8

---

## 1. Prerequisites & Cost Transparency

Before provisioning cloud services, note that **persistent managed MySQL 8 hosting** and **persistent backend disk storage** are not guaranteed free across cloud providers:

| Component | Recommended Host | Cost / Tier Notes |
| --- | --- | --- |
| **Frontend** | Vercel | Hobby tier supports static Vite SPAs (subject to Vercel terms). |
| **Backend API** | Render Web Service | Free tier spins down on inactivity and uses an **ephemeral filesystem** (uploaded PDFs in `uploads/` are wiped on redeploy/restart). Paid Starter instance + Persistent Disk is required if you need always-on uptime and persistent PDF storage. |
| **Database** | Managed MySQL 8 (Aiven, AWS RDS, Railway MySQL, DigitalOcean, etc.) | Render does **not** offer a managed MySQL database directly. Check your MySQL provider's free-trial limits or monthly pricing before provisioning paid resources. |

---

## 2. Step A — Provision Persistent Managed MySQL 8

1. Create a MySQL 8.0 database instance on your chosen provider (ensure public/SSL access from Render or allowlist Render outbound IPs if required by your provider).
2. Ensure the database uses **`utf8mb4`** charset:
   ```sql
   CREATE DATABASE IF NOT EXISTS resumeai_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
3. Obtain your connection string and format it for SQLAlchemy + PyMySQL (URL-encode special characters such as `@`, `#`, `/`, `%` in passwords):
   ```text
   mysql+pymysql://<USERNAME>:<URL_ENCODED_PASSWORD>@<HOST>:<PORT>/resumeai_db?charset=utf8mb4
   ```
   > Note: `backend/config.py` automatically converts a standard `mysql://` scheme into `mysql+pymysql://`, enforces `charset=utf8mb4`, and supports optional `MYSQL_SSL_CA` or `MYSQL_SSL_REQUIRED=true`.

---

## 3. Step B — Deploy Backend API on Render

You can connect the repository in Render using the included [render.yaml](render.yaml) blueprint or configure the Web Service manually:

- **Repository:** `https://github.com/Aathi12/ResumeAI`
- **Branch:** `main`
- **Root Directory:** `backend`
- **Runtime:** Python 3.12
- **Build Command:**
  ```bash
  pip install -r requirements.txt
  ```
- **Start Command:**
  ```bash
  gunicorn --config gunicorn.conf.py wsgi:app
  ```
- **Health Check Path:** `/api/health`

Generate strong random secrets locally (never commit them to Git):
```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Configure these **Backend Environment Variables** in Render:

| Variable | Purpose | Secret? | Example Format (Placeholder) |
| --- | --- | --- | --- |
| `FLASK_APP` | Flask CLI / Alembic entrypoint | No | `wsgi.py` |
| `FLASK_ENV` | Activates `ProductionConfig` (`DEBUG=False`, `ProxyFix`) | No | `production` |
| `SECRET_KEY` | Flask session/app signing secret (32+ chars) | **Yes** | `<random-48-char-string>` |
| `JWT_SECRET_KEY` | JWT signing key (separate 32+ char string) | **Yes** | `<different-random-48-char-string>` |
| `JWT_ACCESS_TOKEN_EXPIRES_SECONDS` | JWT lifetime in seconds | No | `3600` |
| `DATABASE_URL` | Managed MySQL 8 connection string | **Yes** | `mysql+pymysql://<user>:<pass>@<host>:<port>/resumeai_db?charset=utf8mb4` |
| `CORS_ORIGINS` | Allowed Vercel origin(s), comma-separated, no trailing slash | No | `https://<your-vercel-app>.vercel.app` |
| `UPLOAD_FOLDER` | Directory for uploaded PDFs (mount Render Disk here for persistence) | No | `uploads` |
| `MAX_CONTENT_LENGTH` | Max upload size in bytes (`5 MB`) | No | `5242880` |
| `RATELIMIT_STORAGE_URI` | Rate limiter backend (`memory://` or `redis://...` for multi-worker) | Optional | `memory://` |
| `MYSQL_SSL_REQUIRED` | Enable TLS when required by cloud MySQL host | No | `true` |

> **Important:** `PORT` is injected automatically by Render and read by `backend/gunicorn.conf.py`. Never set `CORS_ORIGINS=*` in production; `backend/app/__init__.py` blocks wildcard CORS when credentials are enabled.

---

## 4. Step C — Run Production Database Migrations

Do **not** drop or recreate production tables automatically. After the Render backend service builds and `DATABASE_URL` is configured:

1. Open the **Render Shell** for `resumeai-backend` (or run from a secure machine with network access to the production MySQL host and `DATABASE_URL` set):
   ```bash
   FLASK_APP=wsgi.py flask db upgrade
   ```
2. Verify all 4 Alembic migrations apply cleanly (`users`, `resumes`, `job_descriptions`, `resume_analyses`).
3. Visit `https://<your-render-service>.onrender.com/api/health` and confirm:
   ```json
   {
     "status": "ok",
     "service": "resumeai-backend",
     "database": "connected",
     "database_error": null
   }
   ```

---

## 5. Step D — Deploy Frontend on Vercel

1. Go to Vercel -> **Add New Project** -> Import `Aathi12/ResumeAI`.
2. Configure Project Settings:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `frontend`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add **Frontend Environment Variables** in Vercel (do **not** add any backend secrets here):

| Variable | Purpose | Secret? | Example Format |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | Public Render backend URL (with or without `/api`) | No | `https://<your-render-service>.onrender.com` |
| `VITE_APP_NAME` | Application title | No | `ResumeAI` |

4. Deploy the project. [frontend/vercel.json](frontend/vercel.json) handles React Router SPA fallback rewrites (`/(.*) -> /index.html`).

---

## 6. Step E — Connect Frontend and Backend

1. Copy your deployed Vercel URL (for example, `https://resumeai-xyz.vercel.app`, **without** a trailing slash).
2. In Render -> `resumeai-backend` -> **Environment**, set:
   ```text
   CORS_ORIGINS=https://resumeai-xyz.vercel.app
   ```
3. Save and redeploy/restart the Render service so CORS accepts requests from Vercel.

---

## 7. Step F — Post-Deployment Live Verification Checklist

Test with dummy data only (no real personal resumes):

1. `GET https://<render-url>/api/health` returns `200` with `"database": "connected"`.
2. Open `https://<vercel-url>/` — landing page renders; refresh `/login`, `/register`, and `/dashboard` directly to verify SPA routing.
3. Register a test user, sign in, confirm dashboard loads, and sign out.
4. Upload a sample PDF resume (`<= 5 MB`), verify extracted text preview, create a job description, run Resume Analysis, verify scores & skills, view Analysis History, and click **Download PDF Report** (`200 application/pdf`).
5. Verify cross-user isolation (User B receives `403` when requesting User A's resume, analysis, or PDF report; unauthenticated requests receive `401`).
