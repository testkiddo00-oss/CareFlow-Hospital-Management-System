# Deployment guide

CareFlow is a React SPA plus a FastAPI API backed by MongoDB. This guide describes a small, secure production deployment behind one HTTPS origin. The steps below are deployment guidance; this repository's readiness pass verified the backend test suite and the frontend production build locally, **not** a live production deployment.

## Recommended topology

Serve the built SPA and the API from the same HTTPS origin (for example `https://careflow.example.com`) with a reverse proxy:

```text
Browser (HTTPS)
   │
   ▼
Reverse proxy (TLS termination, static SPA, /api → FastAPI)
   ├── GET /            → frontend/build (SPA fallback to index.html)
   └── /api/*, /docs    → uvicorn server:app on 127.0.0.1:8001
                               │
                               ├── MongoDB (TLS + authentication, private network)
                               ├── Object storage: S3-compatible bucket or persistent local volume
                               └── SMTP or Resend for password-reset email
```

Same-origin deployment avoids cross-site cookie problems and lets the frontend call `/api` without hardcoding an API hostname.

## 1. Infrastructure checklist

- [ ] MongoDB 7+ reachable from the backend with authentication and TLS enabled.
- [ ] Python 3.12+ runtime with a virtual environment.
- [ ] Node.js 20+ only needed to build the frontend bundle.
- [ ] HTTPS certificate and reverse proxy (nginx, Caddy, or a managed load balancer).
- [ ] Durable storage for medical report files:
  - `STORAGE_PROVIDER=local` on a persistent volume with backups, or
  - `STORAGE_PROVIDER=s3` with a private bucket and least-privilege credentials.
- [ ] Transactional email provider (SMTP or Resend) configured for password-reset messages.
- [ ] MongoDB backups, retention policy, and access control appropriate for your requirements.

## 2. Backend configuration

Create `backend/.env` on the server (never commit it) or inject the same variables through your process manager / secret store:

```dotenv
MONGO_URL=mongodb://careflow:<strong-password>@mongo.internal:27017/careflow?tls=true&authSource=admin
DB_NAME=careflow
JWT_SECRET=<at-least-48-random-bytes, e.g. from secrets.token_urlsafe(48)>
FRONTEND_URL=https://careflow.example.com
CORS_ORIGINS=https://careflow.example.com
# Leave unset to enable Secure cookies automatically when FRONTEND_URL is https://;
# set COOKIE_SECURE=true explicitly if you want to force it.
ADMIN_EMAIL=admin@your-hospital.example
ADMIN_PASSWORD=<strong unique password>
SEED_DEMO_DATA=false
EMAIL_PROVIDER=resend
EMAIL_FROM=CareFlow Hospital <no-reply@your-hospital.example>
EMAIL_FROM_NAME=CareFlow Hospital
RESEND_API_KEY=<secret>
STORAGE_PROVIDER=s3
S3_BUCKET=<private-bucket-name>
S3_REGION=<region>
S3_ACCESS_KEY_ID=<secret>
S3_SECRET_ACCESS_KEY=<secret>
# S3_ENDPOINT_URL=https://<account>.r2.cloudflarestorage.com   # optional for S3-compatible providers
```

Notes:

- `ADMIN_EMAIL` / `ADMIN_PASSWORD` are **only used at startup to create the first admin if that email does not exist**. Changing the variables later does not update an existing account; rotate the password through the change-password flow (or update the hash directly) instead.
- `SEED_DEMO_DATA` must be `false`. Demo accounts use published passwords for local evaluation only.
- `FRONTEND_URL` is used to build password-reset links and to derive cookie security by default. `CORS_ORIGINS` is a comma-separated list of allowed browser origins; it must include the public frontend origin.
- In production, prefer `STORAGE_PROVIDER=s3` or a backed-up local volume outside the application checkout.
- Install only runtime dependencies: `pip install -r backend/requirements.txt`.

Start the API with a process supervisor. The in-memory rate limiter is per process, so either run a single Uvicorn worker or move rate limiting to a shared store before scaling out.

```bash
cd backend
uvicorn server:app --host 127.0.0.1 --port 8001 --proxy-headers
```

On startup, the backend creates MongoDB indexes, ensures the admin account exists, initializes storage, and returns HTTP 200 at `GET /api/` when ready.

## 3. Frontend build

Build the SPA with the API served from the same origin (`REACT_APP_BACKEND_URL` empty):

```bash
cd frontend
npm ci
REACT_APP_BACKEND_URL="" npm run build
```

If the API is on a different origin, set `REACT_APP_BACKEND_URL` to the public API base URL (for example `https://api.careflow.example.com`) and add the frontend origin to `CORS_ORIGINS`.

Serve `frontend/build/` as static files with an SPA fallback so client-side routes such as `/login` and `/doctor/appointments` return `index.html`.

## 4. Reverse proxy example (nginx)

```nginx
server {
    listen 443 ssl http2;
    server_name careflow.example.com;

    ssl_certificate     /etc/letsencrypt/live/careflow.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/careflow.example.com/privkey.pem;

    root /srv/careflow/frontend/build;
    index index.html;

    # Security headers (the backend already sends X-Content-Type-Options,
    # Referrer-Policy and Cache-Control: no-store on /api responses).
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "DENY" always;

    location /api/ {
        proxy_pass http://127.0.0.1:8001;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    location /docs {
        # Optional: restrict interactive API docs in production
        # allow 203.0.113.10; deny all;
        proxy_pass http://127.0.0.1:8001;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

The backend's write-request origin guard compares the browser `Origin` with the request `Host` / `X-Forwarded-Host`. Preserve the public hostname in the proxy so legitimate same-origin requests are recognised. The API reads the **rightmost** `X-Forwarded-For` entry as the client IP, which is the address appended by your trusted proxy.

## 5. Email and storage providers

| Provider | Variables | Status |
| --- | --- | --- |
| Email — console | `EMAIL_PROVIDER=console` | Development only; reset links are written to the backend log. Never use in production. |
| Email — SMTP | `EMAIL_PROVIDER=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_USE_TLS` | Implemented; verify against your mail server before launch. |
| Email — Resend | `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` | Implemented; verify with a live key before launch. |
| Storage — local | `STORAGE_PROVIDER=local`, `STORAGE_LOCAL_DIR` | Verified locally. Use a persistent, backed-up directory; the directory is never served statically. |
| Storage — S3 | `STORAGE_PROVIDER=s3`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, optional `S3_ENDPOINT_URL` | Implemented; verify against your bucket/provider before launch. |

Only PDF, PNG, JPG/JPEG and WEBP report uploads up to 10 MB are accepted, and the uploaded bytes are checked against the declared format.

## 6. Database operations

- Indexes are created at startup. Confirm `email` (unique), appointments `slot_lock` (unique partial), and `password_reset_tokens` TTL indexes exist in the target database.
- Take regular backups of MongoDB and the report storage location/bucket, and test restores.
- Do not reset or re-seed a production database. To bootstrap a fresh environment, set `ADMIN_EMAIL`/`ADMIN_PASSWORD` and leave `SEED_DEMO_DATA=false`.
- Rotate `JWT_SECRET` to invalidate all sessions (users will need to log in again).
- Review `audit_logs` retention; the application does not purge audit entries automatically.

## 7. Post-deployment verification

- [ ] `GET https://careflow.example.com/api/` returns `{"service":"CareFlow API","status":"ok"}`.
- [ ] Response headers include `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Cache-Control: no-store` on `/api/*`.
- [ ] Login sets cookies with `Secure`, `HttpOnly`, and an appropriate `SameSite` value in browser dev tools.
- [ ] A state-changing request with an untrusted `Origin` is rejected with HTTP 403.
- [ ] Password-reset email arrives with an `https://` link and resets the password.
- [ ] Report upload and download work with the configured storage backend, and unauthenticated/unauthorised users receive 401/403.
- [ ] Demo accounts cannot log in (`SEED_DEMO_DATA=false` and fresh database).
- [ ] `/docs` exposure matches your security policy.
- [ ] Backups run and restore has been tested.

## 8. Known operational limits

- Appointment reminders are generated lazily when a patient fetches notifications; there is no scheduled worker.
- Rate limiting is in-process memory (suitable for a single API process only).
- Large lists are bounded by API limits but not paginated in the UI.
- No telemedicine, payments, SMS, or external emergency dispatch integrations exist. The SOS form creates an internal alert only.
