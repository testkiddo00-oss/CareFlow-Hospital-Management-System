# Testing

CareFlow's automated tests are live-API integration tests: pytest calls a running FastAPI instance backed by MongoDB that has been seeded with synthetic demo data. Frontend verification is currently a production build plus a manual smoke checklist (there are no frontend unit/E2E tests yet).

## Prerequisites for backend tests

1. MongoDB running locally (`mongodb://localhost:27017` by default).
2. `backend/.env` configured as described in the [README](../README.md), with:
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD` matching the admin account in the target database.
   - `SEED_DEMO_DATA=true` when using an empty local database so the synthetic demo accounts exist.
3. Backend dependencies installed:

   ```bash
   cd backend
   pip install -r requirements-dev.txt
   ```

4. API running on port 8001:

   ```bash
   cd backend
   uvicorn server:app --host 127.0.0.1 --port 8001
   ```

## Running the backend tests

```bash
cd backend
# Windows (PowerShell): $env:REACT_APP_BACKEND_URL='http://localhost:8001'
REACT_APP_BACKEND_URL=http://localhost:8001 python -m pytest tests -q
```

`backend/pytest.ini` enables `pytest-xdist` with `-n 2 --dist loadscope` so test modules/classes are distributed without cross-class races. Admin credentials come from the environment/`.env`; they are not hardcoded in `conftest.py`.

> **Rate-limit note:** the backend rate-limits logins per client IP (30 per 5 minutes). If you re-run the suite immediately, old requests can still be in the window and tests will fail with HTTP 429. Restart the API process before re-running (this clears the in-memory limiter). CI starts a fresh API process for every run.

### Test suites (55 tests)

| File | Tests | Coverage |
| --- | --- | --- |
| `backend/tests/backend_test.py` | 29 | Health/public catalog, verified-only public doctors, auth login/logout/register/forgot-password, RBAC denials, slot engine (past dates, Sundays, breaks, pending doctors), booking/duplicate-slot rejection, cancellation cutoff, doctor schedule/holiday update + restore, admin stats/analytics/settings, reception queue and patient list, public SOS, patient emergencies, notification read-all |
| `backend/tests/test_rx_pdf.py` | 11 | Prescription PDF rendered from seed data and a new two-medicine prescription; allowed roles (patient owner, author doctor, assigned doctor, admin) and denials (receptionist, unassigned doctor, other patient, anonymous, unknown id); generated test users/prescriptions are cleaned up |
| `backend/tests/test_security_fixes.py` | 15 | Regex injection/ReDoS escaping on doctor/patient/user searches, logout/password-change/password-reset session revocation, spoofed `X-Forwarded-For` cannot bypass account lockout, untrusted CORS origin rejection, bcrypt hash format |

Test isolation notes:

- Slot tests create a temporary verified doctor with a known schedule and delete it afterwards.
- The pending-doctor test creates a temporary pending doctor and removes it.
- Temporary RX/PDF test accounts/records are cleaned up in a module fixture.
- `test_cors_no_localhost` always asserts that an untrusted origin is rejected and is not reflected. The localhost-origin denial assertion is enforced unless `http://localhost:3000` is explicitly configured in the server's CORS origins (local development); CI uses production-like origins so the assertion runs.
- `doctor_has_patient()` excludes `cancelled` and `rejected` appointments, so the unassigned-doctor PDF test passes even when a cancelled demo appointment exists.

## Latest verified results

Verified on **2026-12-18** against the working tree on branch `chore/github-readiness`, using local MongoDB and a locally started FastAPI server:

| Check | Command | Result |
| --- | --- | --- |
| Backend regression/security suite | `REACT_APP_BACKEND_URL=http://localhost:8001 python -m pytest tests -q` (in `backend/`) | **55 passed** in 97.31s |
| Frontend production build | `npm run build` (in `frontend/`, after dependency/config cleanup) | **Compiled successfully** — `main` 426.72 kB gzip, CSS 13.02 kB gzip |
| Health-check plugin files | `node -e "require('./plugins/health-check/webpack-health-plugin')"` | Loads successfully |
| GitHub Actions CI | `.github/workflows/ci.yml` (`Backend tests` + `Frontend production build`) | Verified on `main`; see the repository Actions runs for the latest result |

Before this pass's fixes, the same suite reported 49 passed / 6 failed. The failures were caused by state-dependent test assumptions (demo doctor verification/schedule drift) and the overly broad care-relationship check for cancelled appointments, plus the local-dev CORS configuration; all were addressed in tests or the access check as described above.

## Frontend build

```bash
cd frontend
npm ci
npm run build
```

For production, set `REACT_APP_BACKEND_URL` to the public API URL or leave it empty for same-origin `/api` (see [deployment.md](deployment.md)). CI runs `npm ci` and `npm run build` with Node.js 20.

## Manual smoke checklist

Run these flows after pulling significant frontend/backend changes, using synthetic demo accounts only:

### Public
- [ ] Landing page loads with hero, services, departments, and no console errors.
- [ ] Login, register (patient only), forgot-password, and reset-password pages render and submit.
- [ ] Emergency SOS dialog requires confirmation and submits; success shows an `ER-XXXXXX` reference code.
- [ ] Doctor directory lists only verified, active doctors.

### Patient
- [ ] Book an appointment: choose doctor → date → slot → reason; new pending appointment appears with code and queue number.
- [ ] Booking the same slot twice is rejected with a clear message.
- [ ] Cancel an appointment within the cutoff window and verify the error; cancel outside the cutoff succeeds and releases the slot.
- [ ] Records page shows only notes marked visible to the patient, own prescriptions (PDF opens), and own reports.
- [ ] Profile updates persist; notification bell loads unread items and mark-all-read works.

### Doctor
- [ ] Dashboard lists today's appointments; confirm, decline, complete, no-show, and reschedule actions update status.
- [ ] Schedule editor saves working days/hours/breaks; adding a holiday/blocked interval removes slots for that date.
- [ ] Patient page opens assigned patients only; cancelled/rejected-only patients are not accessible.
- [ ] Clinical note creation, prescription creation, and prescription PDF download work.
- [ ] Medical report upload accepts allowed formats/size and rejects invalid content; download works for authorized users.

### Receptionist
- [ ] Sidebar/navigation respects granted permissions (walk-in, register patient, check-in, cancel, reschedule, emergency).
- [ ] Walk-in registration/search → book creates a confirmed appointment with a queue number.
- [ ] Queue page checks in patients; forbidden clinical/notes/settings endpoints return 403.

### Admin
- [ ] Overview stats and analytics load.
- [ ] Doctor verification, staff account creation/deactivation, receptionist permissions, and department CRUD work.
- [ ] Hospital settings save and persist.
- [ ] Emergency board can assign, update status/priority, and register a patient from a case.
- [ ] Audit logs show recent staff actions; notifications and account pages work.

### Session/security
- [ ] After logout, back-navigation does not expose authenticated data; `/admin` etc. redirect to login.
- [ ] Password change keeps the current session but invalidates a session copied before the change.
- [ ] CSRF/origin: a POST with an untrusted `Origin` is rejected with 403.

## Known testing gaps

- No frontend unit/component tests or automated browser E2E tests.
- No automated tests for live S3, SMTP, or Resend providers (adapters exist but require external credentials).
- Tests mutate a development database (they clean up most created records, but some existing test data may accumulate on a long-lived local DB; use a disposable database for repeatable runs).
- No load/performance or accessibility automation.
