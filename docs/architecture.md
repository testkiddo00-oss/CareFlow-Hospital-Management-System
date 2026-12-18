# Architecture

CareFlow is a two-tier web application: a React single-page application (SPA) talks to a FastAPI JSON API backed by MongoDB. Report files are stored through a small storage adapter (local filesystem or S3-compatible object storage), and password-reset emails go through an email adapter (console, SMTP, or Resend).

## High-level topology

```mermaid
flowchart TB
  subgraph Browser
    SPA["React 19 SPA<br/>CRA + CRACO, Tailwind, shadcn/ui"]
  end
  subgraph Backend["FastAPI backend (Uvicorn)"]
    MW["Origin guard + CORS + security headers"]
    API["Routers: auth, booking, clinical, admin, misc"]
    CORE["core.py: JWT/bcrypt, RBAC, notifications, audit, rate limits"]
    SCHED["scheduling.py: slot engine"]
    ADAPT["storage.py / emailer.py / pdfs.py"]
  end
  DB[(MongoDB)]
  STORE[("Local disk or S3")]
  MAIL["Console / SMTP / Resend"]

  SPA -->|"HTTPS /api, cookies"| MW --> API
  API --> CORE --> DB
  API --> SCHED --> DB
  API --> ADAPT
  ADAPT --> STORE
  ADAPT --> MAIL
```

- The frontend never contains authorization logic that the backend relies on. Every protected endpoint enforces authentication and role/permission checks server-side.
- In development the SPA runs on `http://localhost:3000` and the API on `http://localhost:8001`. For production, serving both behind one HTTPS origin (static SPA + reverse proxy for `/api`) avoids cross-site cookie issues; see [deployment.md](deployment.md).

## Backend modules (`backend/`)

| Module | Responsibility |
| --- | --- |
| `server.py` | Creates the FastAPI app, registers routers, loads `.env`, configures CORS and the write-request origin guard, adds baseline security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Cache-Control: no-store` for `/api`), runs startup hooks (indexes, admin seed, optional demo seed, storage init), returns generic 500 errors |
| `core.py` | MongoDB client, collection index definitions, ID/code helpers, bcrypt hashing/verification, JWT creation/decoding, `get_current_user`, `require(*roles)`, receptionist permission checks, session revocation (`token_version`), doctor/patient lookups, care-relationship lookup, notification helpers, audit logging, hospital settings and timezone clock, in-memory rate limiter, regex escaping |
| `scheduling.py` | Time parsing, `compute_slots()` (working days, hours, breaks, holidays, blocked intervals, booked slots, past/advance limits), `assert_slot()`, appointment datetime helper |
| `routes_auth.py` | `POST /api/auth/register`, `login`, `logout`, `refresh`, `forgot-password`, `reset-password`, `change-password`; `GET/PUT /api/auth/me`; cookie policy derived from `COOKIE_SECURE`/`FRONTEND_URL` |
| `routes_booking.py` | Public settings/departments/doctors, doctor detail and slots, schedule and exception management, doctor self-profile, appointment booking/list/detail/cancel/reschedule/status transitions, reception queue |
| `routes_clinical.py` | Patient search/create/update, patient self-profile and records, clinical notes, prescriptions and PDF download, medical report upload and authorized file download |
| `routes_admin.py` | Admin user/doctor/department management, hospital settings, audit logs, role-aware overview stats, analytics |
| `routes_misc.py` | Public and staff emergency case creation, case listing/assignment/status updates, emergency patient registration, notifications and lazy 24-hour reminders |
| `seed.py` | Creates the initial admin from `ADMIN_EMAIL`/`ADMIN_PASSWORD`; inserts synthetic demo departments, doctors, staff, patients, appointments, a prescription, note, report, and emergency when `SEED_DEMO_DATA=true` on a database without departments |
| `storage.py` | `put_object`/`get_object` adapter for `local` (default under `STORAGE_LOCAL_DIR`, path-traversal guarded) or `s3` (boto3, optional dependency) |
| `emailer.py` | `send_email` adapter for `console`, `smtp`, or `resend`, plus static safety validation of email HTML (no forms/credential requests; links must be HTTPS except `http://localhost` in console dev mode) and the reset-email template |
| `pdfs.py` | ReportLab A4 prescription PDF renderer |
| `tests/` | Live-API pytest regression, security, and PDF authorization suites |

### API surface (prefix `/api`)

- **Public:** `GET /public/settings`, `/public/departments`, `/public/doctors`, `/public/doctors/{id}`, `/doctors/{id}/slots`, `POST /public/emergency`
- **Auth:** `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/refresh`, `/auth/me`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/change-password`
- **Appointments & schedules:** `/appointments` (+ `/{id}`, `/{id}/cancel`, `/{id}/reschedule`, `/{id}/status`), `/schedules/{doctor_id}` (+ `/exceptions`), `/doctor/me`, `/reception/queue`
- **Clinical:** `/patients`, `/patients/{id}`, `/patients/{id}/records`, `/me/patient`, `/me/records`, `/notes`, `/prescriptions`, `/prescriptions/{id}/pdf`, `/reports`, `/reports/{id}/file`
- **Admin:** `/admin/users`, `/admin/doctors`, `/admin/departments`, `/admin/settings`, `/admin/audit-logs`, `/stats/overview`, `/analytics`
- **Emergencies & notifications:** `/emergencies`, `/emergencies/mine`, `/emergencies/{id}`, `/emergencies/{id}/register-patient`, `/notifications`, `/notifications/{id}/read`, `/notifications/read-all`

FastAPI also serves interactive OpenAPI docs at `/docs` and `/openapi.json`.

## Authentication and session model

1. **Registration** (`POST /api/auth/register`) always creates a `patient` user plus a linked patient profile. Staff/admin accounts are created only by an admin. Passwords are bcrypt-hashed. Email is normalized to lowercase and unique.
2. **Login** verifies bcrypt, enforces an account lockout after 5 failed attempts (15 minutes, stored in `login_attempts` keyed by email), and sets two `HttpOnly` cookies:
   - `access_token` — JWT, 30-minute lifetime, carries `sub` (user id), `type: "access"`, `token_version` (`tv`), `exp`.
   - `refresh_token` — JWT, 7-day lifetime, `type: "refresh"`.
   - `Secure` is enabled when `COOKIE_SECURE` is true or, by default, when `FRONTEND_URL` starts with `https://`; `SameSite` is `None` when Secure and `Lax` otherwise.
3. **Authenticated requests** accept either the `access_token` cookie or an `Authorization: Bearer <access_token>` header. `get_current_user` loads the user from MongoDB, rejects inactive/missing users, and requires `user.token_version == token.tv`.
4. **Refresh** (`POST /api/auth/refresh`) validates the refresh cookie and token version, then issues a fresh access cookie with the same policy. The frontend Axios interceptor retries one 401 on non-auth routes after a successful refresh.
5. **Session revocation:** logout, password change, and password reset increment `users.token_version`, invalidating every access and refresh token issued earlier. Password change also re-issues cookies for the current session.
6. **Password reset:** `forgot-password` stores a random token (1-hour expiry, single-use, TTL index) and emails a link to `FRONTEND_URL/reset-password?token=...`. The response is intentionally generic whether or not the email exists. `reset-password` updates the hash, marks the token used, and revokes sessions. With the `console` provider (local dev), the email—including the link—is written to the backend log; use SMTP or Resend in production.
7. **CSRF / origin guard:** browsers send an `Origin` header on state-changing requests. For `POST`, `PUT`, `PATCH`, and `DELETE`, the backend rejects requests whose `Origin` is neither the API's own host nor listed in `CORS_ORIGINS`. Combined with `SameSite` cookies and CORS allowlisting, this limits cross-site request forgery. Non-browser clients without an `Origin` header are not affected (they still need valid credentials).
8. **Rate limiting:** in-memory sliding windows per client IP for registration (10/hour), login (30/5 min), forgot-password (5/15 min), and public SOS (5/10 min). The client IP is taken from the rightmost `X-Forwarded-For` entry (or the socket address). This is per-process and resets on restart; the account lockout in MongoDB is independent of IP spoofing.

## Authorization (RBAC)

Roles: `admin`, `doctor`, `patient`, `receptionist`. `require(*roles)` guards routes; `check_perm(user, perm)` further restricts receptionists using `users.permissions` (subset of `walk_in`, `register_patient`, `check_in`, `cancel`, `reschedule`, `emergency`).

Additional object-level checks are enforced inside routes:

- Patients can only read their own profile, records, appointments, prescriptions, and emergencies; they only see clinical notes marked `visible_to_patient`.
- Doctors can only access appointments, schedules, notes, prescriptions, and reports for patients they have an ongoing care relationship with (an appointment whose status is not `cancelled` or `rejected`). A doctor can always access prescriptions they authored.
- Receptionists get a non-clinical subset of patient fields and can only use permitted front-desk operations. They cannot view clinical notes, prescriptions, or reports, or change settings.
- Admins have full operational access, including audit logs and analytics, but cannot deactivate their own account.

The full matrix is in [rules.md](rules.md).

## Appointment and scheduling engine

- Each doctor has one `schedules` document (`working_days` 0=Mon..6=Sun, `start_time`, `end_time`, `slot_minutes`, `breaks[]`) and optional `schedule_exceptions` (`holiday` blocks the whole day; `block` removes a time interval).
- `compute_slots(doctor_id, date)` parses the requested date, rejects non-working days, dates before today or beyond `settings.max_advance_days`, days with a holiday exception, and times already past "now" in the hospital timezone (`settings.timezone`, default `Asia/Kolkata`). It walks the schedule window in `slot_minutes` increments, excluding breaks, blocked intervals, and any slot with an active appointment (`slot_active: true`).
- Booking (`POST /api/appointments`) re-validates the slot server-side, then inserts an appointment. A MongoDB partial unique index on `(doctor_id, date, start_time)` where `slot_active: true` makes concurrent double-booking fail atomically; the API converts the duplicate-key error into HTTP 409.
- Online (patient) bookings start as `pending` unless `settings.auto_confirm` is true; walk-in/front-desk bookings created by reception/admin are `confirmed`. Each appointment gets a code (`CF-XXXXXX`) and a per-doctor/per-day queue number (`Q-01`, ...) allocated via an atomic `counters` update.
- Status transitions are validated against a transition table: `pending → confirmed | rejected | (cancelled)`; `confirmed → checked_in | completed | no_show | (cancelled)`; `checked_in → completed | (cancelled)`. Cancelling or rejecting sets `slot_active: false`, releasing the slot for re-booking. Rebooking/rescheduling checks the slot again with the current appointment excluded.
- Patients may cancel online only when at least `settings.cancel_cutoff_hours` (default 2) remain before the appointment; staff with appropriate permissions can cancel with a reason at any time.
- The queue endpoint returns the day's appointments ordered by start time for reception/admin.

## Storage and report handling

- Report uploads (`POST /api/reports`, multipart) accept PDF, PNG, JPG/JPEG, and WEBP up to 10 MB. Extension is allowlisted, and file content is checked against the expected magic bytes before storage.
- Files are written under a generated key (`careflow/reports/{patient_id}/{report_id}.{ext}`) through `storage.py`; no path comes from the uploaded filename. Local metadata (content type) is stored next to the file with a `.meta` suffix. The storage directory is not served statically.
- Downloads (`GET /api/reports/{id}/file`) require doctor/admin/patient role plus patient-visibility checks. Prescription PDFs (`GET /api/prescriptions/{id}/pdf`) are rendered on demand from stored data and are similarly access-checked. Both responses use sanitized `Content-Disposition` filenames and `Cache-Control: private, no-store`.

## Frontend structure (`frontend/src/`)

- `index.js` mounts `<App />` inside `AuthProvider`.
- `App.js` defines public routes (`/`, `/login`, `/register`, `/forgot-password`, `/reset-password`) and four guarded-by-server role areas under `/admin`, `/doctor`, `/patient`, `/reception` using `DashboardLayout`.
- `context/AuthContext.jsx` loads the current user via `/auth/me`, falls back to `/auth/refresh`, and exposes `login`, `register`, `logout`, and role home paths.
- `lib/api.js` creates an Axios instance (`baseURL` = `REACT_APP_BACKEND_URL + "/api"` or same-origin `/api`), sends credentials, and performs one transparent refresh retry on 401 responses.
- `components/` holds shared UI such as `DashboardLayout` (sidebar, mobile drawer, emergency shortcut, notifications, profile menu), `NotificationBell`, `BookingFlow`, `AppointmentsTable`, `ScheduleEditor`, `EmergencyBoard`, `SosDialog`, `PatientDetail`, `ThreeBg`, and shadcn/ui primitives.
- `pages/` holds `Home`, `AuthPages`, `AccountPage`, and the four role page bundles.
- Public assets (images) live in `frontend/public/img/`; the homepage renders a Three.js particle/medical-cross background with a CSS fallback.

## Known architectural limits

- Reminders are generated lazily when a patient calls `GET /api/notifications`; there is no background scheduler/cron worker.
- Rate limiting is in-process only, so it does not coordinate across multiple Uvicorn workers or instances.
- Lists are capped by backend limits (`limit`/`to_list`) and the UI does not paginate very large datasets.
- The React frontend uses Create React App 5 tooling (legacy); a future migration to Vite is recommended.
- No telemedicine, chat, payments, SMS/ambulance dispatch, or external lab integrations exist. Emergency SOS is an internal in-app alert only.
