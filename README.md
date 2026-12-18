# CareFlow — Hospital Management System

[![CI](https://github.com/testkiddo00-oss/CareFlow-Hospital-Management-System/actions/workflows/ci.yml/badge.svg)](https://github.com/testkiddo00-oss/CareFlow-Hospital-Management-System/actions/workflows/ci.yml)

CareFlow is a full-stack hospital management system that connects **patients, doctors, receptionists, and administrators** in one web application. It covers public doctor discovery and emergency SOS, schedule-driven appointment booking with double-booking protection, clinical records and prescriptions, medical report uploads, role-based dashboards, in-app notifications, and hospital configuration.

> **Demo / educational project.** CareFlow is not certified for clinical use or regulatory compliance (HIPAA, GDPR, etc.) as-is. Do not store real patient data without an independent security, privacy, and compliance review.

## Features

| Area | Capabilities |
| --- | --- |
| **Public site** | Hospital landing page, departments, verified doctor directory, appointment CTA, public emergency SOS form (confirmation dialog; internal alert only), login/register/forgot-password flows |
| **Admin portal** | Overview stats, all appointments, doctor verification and management, patients and clinical record viewer, staff accounts and receptionist permissions, departments, emergency board, analytics, hospital settings, audit logs |
| **Doctor portal** | Today's schedule and stats, appointment queue (confirm, decline, complete, no-show, reschedule), weekly schedule/breaks/holidays/blocked time, assigned patients, clinical notes, prescriptions with printable PDF, report uploads, public profile |
| **Patient portal** | Personal dashboard, doctor search and 4-step booking flow, appointments with online cancellation cutoff, medical records (visible notes, prescriptions, reports), profile and emergency contact, own SOS alerts, notifications |
| **Reception portal** | Front-desk overview, walk-in registration and booking with queue numbers, patient check-in and queue management, appointments, patient registration/search, emergency case management |
| **Platform** | JWT cookie sessions with session revocation, bcrypt password hashing, server-side RBAC, account lockout and rate limits, audit logging, in-app notifications and lazy appointment reminders, local or S3 report storage, console/SMTP/Resend password-reset email |

## Tech stack

- **Frontend:** React 19, React Router 7, Create React App 5 + CRACO, Tailwind CSS, shadcn/ui (Radix), Recharts, Three.js
- **Backend:** FastAPI, Uvicorn, Motor/PyMongo, Pydantic v2, bcrypt, PyJWT, ReportLab
- **Database:** MongoDB
- **Integrations (optional):** SMTP or Resend for password reset, S3-compatible object storage for report files

```mermaid
flowchart LR
  U[Browser] --> FE["React 19 SPA"]
  FE -->|"/api (HTTP-only cookies)"| BE["FastAPI backend"]
  BE --> DB[(MongoDB)]
  BE --> ST["Report storage (local disk or S3)"]
  BE -.->|"password reset"| EM["Console / SMTP / Resend"]
```

## Repository layout

```text
careflow project/
├── backend/                  FastAPI application and pytest suites
│   ├── server.py             App factory, CORS, origin guard, startup hooks
│   ├── core.py               DB client, indexes, JWT/bcrypt, RBAC, notifications, rate limits
│   ├── scheduling.py         Slot engine and appointment time helpers
│   ├── routes_auth.py        Register, login, logout, refresh, profile, password reset/change
│   ├── routes_booking.py     Public catalog, schedules, slots, appointments, reception queue
│   ├── routes_clinical.py    Patients, records, notes, prescriptions, report uploads
│   ├── routes_admin.py       Users, doctors, departments, settings, stats, analytics
│   ├── routes_misc.py        Emergencies and notifications
│   ├── seed.py               Initial admin and optional synthetic demo data
│   ├── storage.py            Local/S3 storage adapter
│   ├── emailer.py            Console/SMTP/Resend adapter with link-safety checks
│   ├── pdfs.py               Prescription PDF generation
│   ├── tests/                API regression and security tests
│   ├── requirements.txt      Runtime dependencies
│   └── requirements-dev.txt  Test dependencies
├── frontend/                 React SPA
│   ├── src/pages/            Public, auth, and role dashboard pages
│   ├── src/components/       Booking flow, dashboards, emergency board, records UI
│   ├── src/context/          Auth context
│   ├── src/lib/              Axios client and formatting helpers
│   ├── public/               Static assets
│   └── craco.config.js       Build/dev-server configuration
├── docs/                     Architecture, database, rules, design, testing, deployment, security, roadmap
├── .github/                  CI workflow, issue templates, PR template
└── README.md
```

## Quick start (local)

### Prerequisites

- **Python 3.12+**
- **Node.js 20+** and npm
- **MongoDB 7+** running locally (default `mongodb://localhost:27017`)

### 1. Start the backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
source .venv/bin/activate
pip install -r requirements-dev.txt

cp .env.example .env
# Edit .env: set a strong JWT_SECRET and ADMIN_PASSWORD, keep localhost URLs for dev.

uvicorn server:app --host 127.0.0.1 --port 8001 --reload
```

- API root: <http://localhost:8001/api/>
- Interactive API docs (Swagger UI): <http://localhost:8001/docs>

On startup the backend ensures MongoDB indexes, creates the initial admin from `ADMIN_EMAIL`/`ADMIN_PASSWORD` if missing, and—when `SEED_DEMO_DATA=true` on an empty database—inserts synthetic demo data.

### 2. Start the frontend

```bash
cd frontend
npm install

cp .env.example .env
# REACT_APP_BACKEND_URL=http://localhost:8001 is the local default.

npm start
```

Open <http://localhost:3000>.

### Demo accounts

When `SEED_DEMO_DATA=true` and the database is empty, synthetic demo accounts are created for each role. Their credentials are defined in `backend/seed.py` and `backend/tests/conftest.py`; the administrator account comes from `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Demo data is for local evaluation only—**never enable it in production** and change the admin password before any shared deployment.

## Configuration

All backend secrets live in `backend/.env` (ignored by Git); `backend/.env.example` documents every option:

| Variable | Purpose |
| --- | --- |
| `MONGO_URL`, `DB_NAME` | MongoDB connection string and database name |
| `JWT_SECRET` | HS256 signing secret for access/refresh tokens—use a long random value |
| `FRONTEND_URL` | Public frontend URL used in password-reset links; `https://` enables Secure cookies by default |
| `CORS_ORIGINS` | Comma-separated browser origins allowed to call the API |
| `COOKIE_SECURE` | Optional override for Secure cookies (`true`/`false`) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Bootstrap admin account created only if it does not exist |
| `SEED_DEMO_DATA` | Synthetic demo data flag (keep `false` in production) |
| `EMAIL_PROVIDER` | `console` (dev), `smtp`, or `resend`, plus provider credentials |
| `STORAGE_PROVIDER` | `local` or `s3`, plus storage path/bucket credentials |

Frontend configuration is build-time via `frontend/.env` (`REACT_APP_BACKEND_URL`). Leave it empty to call `/api` on the same origin when the SPA and API are proxied together.

## Testing

```bash
# Backend (requires running backend + MongoDB and seeded demo data)
cd backend
pip install -r requirements-dev.txt
REACT_APP_BACKEND_URL=http://localhost:8001 pytest tests -q

# Frontend production build
cd frontend
npm run build
```

The latest verification results, known test caveats, and the manual smoke checklist are in [docs/testing.md](docs/testing.md). CI runs both suites on GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Documentation

- [Architecture](docs/architecture.md) — components, request flow, auth/session model, adapters
- [Database schema](docs/database-schema.md) — collections, fields, indexes, relationships
- [Business & access rules](docs/rules.md) — RBAC matrix, booking rules, emergency handling
- [Design system](docs/design.md) — visual language and UI conventions
- [Testing](docs/testing.md) — test strategy, results, manual smoke checklist
- [Deployment](docs/deployment.md) — production configuration and hardening checklist
- [Security audit](docs/security-audit.md) — findings, fixes, residual risks
- [Audit report](docs/audit-report.md) — readiness pass scope, verification, and follow-ups
- [Roadmap](docs/roadmap.md) — implemented scope, limitations, ideas
- [Screenshots checklist](docs/screenshots.md) — manual capture list for documentation
- [GitHub Projects guide](docs/github-projects.md) — suggested board columns, labels, triage flow
- [Contributing](CONTRIBUTING.md) · [Security policy](SECURITY.md)

## Security notes

- Never commit `.env`, credentials, real patient records, or generated storage/test artifacts. The repository ignores those paths, and the readiness pass removed previously tracked generated artifacts from the current tree.
- The previously exposed admin password has been rotated locally (the old value is rejected), and the sensitive files/values were purged from public Git history by a rewrite; see [docs/security-audit.md](docs/security-audit.md#history-remediation-and-required-owner-actions).
- Any third-party keys that may have appeared in old commits (e.g., the PostHog/Emergent project key, or JWT/email/S3 secrets used outside this workspace) must still be rotated or revoked at the provider. Never commit `.env` or generated storage/test artifacts.
- Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
