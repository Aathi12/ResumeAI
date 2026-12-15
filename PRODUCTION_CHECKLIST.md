# ResumeAI — Production Readiness Checklist

**GitHub Repository:** https://github.com/Aathi12/ResumeAI (`main` branch)  
**Deployment Status:** Code & configurations ready; cloud provisioning (MySQL, Render, Vercel) requires manual user account setup.

---

## Completed Items

- [x] **Backend WSGI & Gunicorn:** [backend/wsgi.py](backend/wsgi.py), [backend/gunicorn.conf.py](backend/gunicorn.conf.py), `gunicorn==23.0.0` in [backend/requirements.txt](backend/requirements.txt), and [render.yaml](render.yaml).
- [x] **Production Configuration Guards:** `ProductionConfig` sets `DEBUG = False`, enables `ProxyFix`, requires `SECRET_KEY`, `JWT_SECRET_KEY`, and `DATABASE_URL` (or `MYSQL_*`), and rejects wildcard `*` in `CORS_ORIGINS`.
- [x] **MySQL 8 Readiness:** `mysql://` scheme auto-normalizes to `mysql+pymysql://`, `charset=utf8mb4` enforced, optional `MYSQL_SSL_CA` / `MYSQL_SSL_REQUIRED`, and all 4 Alembic migrations verified compatible with MySQL 8.
- [x] **Security Hardening:** Werkzeug password hashing, JWT bearer auth with JSON `401` responses, strict per-user ownership checks (`403`), PDF signature & 5 MB size validation, UUID storage filenames with path traversal protection, `Content-Disposition` CORS exposure, security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cache-Control: no-store`), and rate limiting (`Flask-Limiter`).
- [x] **Frontend Vercel Preparation:** `resolveApiBaseUrl()` removes hardcoded localhost URLs from production builds, supports `VITE_API_BASE_URL` with or without `/api`, [frontend/vercel.json](frontend/vercel.json) configures SPA rewrites, and `npm run build` splits vendor chunks cleanly.
- [x] **Docker & Documentation:** [backend/Dockerfile](backend/Dockerfile), [frontend/Dockerfile](frontend/Dockerfile), [frontend/nginx.conf](frontend/nginx.conf), [docker-compose.yml](docker-compose.yml), [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md), and [README.md](README.md).
- [x] **Automated Tests:** Backend `pytest` (`46` tests passing) and frontend `vitest` (`29` tests passing) + TypeScript `tsc -b` + Vite production build verified.

---

## Remaining Manual Steps & Live URLs

- [ ] **Managed MySQL 8 Instance:** Provision MySQL 8 database `resumeai_db` (`utf8mb4`) and capture `DATABASE_URL`.
- [ ] **Render Backend Service:** Connect `Aathi12/ResumeAI`, set required env vars, deploy, and run `FLASK_APP=wsgi.py flask db upgrade`.
  - **Verified Backend URL:** `Pending live deployment`
- [ ] **Vercel Frontend Project:** Connect `Aathi12/ResumeAI` (`Root Directory: frontend`), set `VITE_API_BASE_URL` to the Render URL, and deploy.
  - **Verified Frontend URL:** `Pending live deployment`
- [ ] **CORS Pairing & Smoke Test:** Update `CORS_ORIGINS` on Render to the deployed Vercel URL and complete the live verification steps in [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

---

## Required Environment Variables (Names Only)

**Backend (Render):**
- `FLASK_APP`, `FLASK_ENV`, `SECRET_KEY`, `JWT_SECRET_KEY`, `JWT_ACCESS_TOKEN_EXPIRES_SECONDS`, `DATABASE_URL` (or `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`), `CORS_ORIGINS`, `UPLOAD_FOLDER`, `MAX_CONTENT_LENGTH`, `RATELIMIT_STORAGE_URI`, optional `MYSQL_SSL_CA` / `MYSQL_SSL_REQUIRED`.

**Frontend (Vercel):**
- `VITE_API_BASE_URL`, `VITE_APP_NAME`.

---

## Known Limitations & Potential Hosting Costs

1. **Ephemeral Uploads on Free Backend Hosting:** Render's free web service does not persist local disk across restarts/deploys; uploaded PDFs in `backend/uploads/` require a paid Render Persistent Disk (or external object storage) for long-term file retention. Extracted text remains persisted in MySQL.
2. **In-Memory Rate Limiting:** Default `RATELIMIT_STORAGE_URI=memory://` applies per worker process; configure a managed Redis instance for shared rate limits across multiple Gunicorn workers.
3. **Client Token Storage:** JWTs are stored in tab-scoped `sessionStorage` because the API returns bearer tokens in JSON rather than `HttpOnly` cookies.
4. **Managed MySQL Cost:** Render does not host MySQL directly; persistent managed MySQL 8 hosting typically incurs a monthly provider fee beyond free trials.
5. **Docker Not Installed Locally:** Container builds were verified statically by inspection; `docker compose` builds have not been run on this Windows host because Docker is not installed.
