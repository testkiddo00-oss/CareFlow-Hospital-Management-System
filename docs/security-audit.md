# Security audit

This document records the security review performed for the GitHub-readiness pass and the current residual risks. It is a point-in-time self-assessment, not a third-party penetration test or compliance certification.

## Scope reviewed

- FastAPI backend (`backend/core.py`, `server.py`, `scheduling.py`, `storage.py`, `emailer.py`, `pdfs.py`, `seed.py`, route modules) and pytest suites.
- React frontend configuration, public HTML, API client/auth context, and scanning for unsafe DOM/script usage.
- Repository hygiene: tracked files, `.gitignore`, environment examples, dependencies, and public Git history caveats.

## Summary of fixes

### Earlier hardening already present in the codebase

| Area | Fix |
| --- | --- |
| Third-party platform coupling | Replaced hosted Emergent integrations with provider-independent adapters: local/S3 report storage and console/SMTP/Resend email (`storage.py`, `emailer.py`). |
| Regex injection / ReDoS | User search inputs are escaped before MongoDB regex use (`core.py` / route queries). |
| Session revocation | Per-user `token_version` is checked on authenticated requests and refresh, and incremented on logout, password change, and password reset. |
| Login lockout & spoofing | Account lockout is keyed by normalized identifier; client IP for per-IP limits uses the rightmost `X-Forwarded-For` entry so spoofed left-most headers cannot reset limits. |
| Uploaded file validation | Report uploads allowlist extensions, enforce size limits, and validate PDF/image magic bytes. |
| Report/prescription downloads | Object-level authorization checks, sanitized `Content-Disposition` filenames, and `Cache-Control: private, no-store`. |
| Email safety | Reset emails are statically validated: no forms/credential requests; links must be absolute `https://` (with `http://localhost` permitted only for the console development provider). |
| Frontend/runtime fixes | Local auth cookie handling, `/doctor` health-check plugin issue, dashboard layout, emergency board, clinical note form, notification navigation/read-all, receptionist profile photo, profile dropdown, login auto-redirect, and encoding issues. |

### Changes from this readiness pass

| Area | Change |
| --- | --- |
| Object-level authorization | `doctor_has_patient()` now excludes `cancelled` and `rejected` appointments, so a cancelled/rejected booking no longer grants ongoing access to patient records, prescriptions, or report files. |
| Cookie consistency | `POST /api/auth/refresh` now uses the same `_cookie_secure()` / `_cookie_samesite()` policy as login instead of hardcoding `secure=True, samesite="none"`; local HTTP development and HTTPS production behave consistently. |
| Error/log hygiene | Forgot-password email failures are logged without the reset token or link and return the same generic response. |
| Response hardening | Added `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Cache-Control: no-store` for `/api/*` responses; downloads already set private/no-store and sanitized filenames. |
| Dependency hygiene | Replaced the stale Emergent-era dependency dump and internal tarball URL in `backend/requirements.txt` with minimal pinned runtime requirements; added `requirements-dev.txt` for tests. |
| Third-party scripts/config | Removed external Emergent overlay/analytics scripts from `frontend/public/index.html` and external Emergent plugin requirements from `frontend/craco.config.js` (all references and the analytics key were also purged from history); renamed the malformed health-check plugin file so the optional health endpoint works. |
| Repository hygiene | Untracked generated artifacts (`__pycache__`, uploaded report PDFs, test reports, `memory/`, Postman files) and credential-bearing scaffolding (`auth_testing.md`, `test_result.md`); expanded `.gitignore`; sanitized `.env.example` files to remove a real-looking admin email and document every variable. |
| Tests | Made state-dependent tests deterministic (isolated temporary doctor fixtures for slot tests, self-contained pending/verification tests, cleanup of created users/prescriptions), removed the stale Emergent preview URL default, and made the CORS test configuration-aware while always asserting untrusted origins are rejected. |

## Verification evidence

- Backend pytest suite results: see [testing.md](testing.md).
- Static scans run during this pass:
  - No tracked credential-bearing scaffolding remains in the current tree (`auth_testing.md`, `test_reports/`, `memory/PRD.md`, `test_result.md` are untracked and ignored).
  - No tracked `emergent` references remain in source/config (except historical Git commits).
  - Frontend production build completes successfully. Report/prescription access-control and file-type tests pass.
- Not performed: third-party penetration test, live-provider security test for S3/SMTP/Resend, browser CSP audit, dependency CVE audit (`pip-audit`/`npm audit`).

## History remediation and required owner actions

The repository is public, and earlier commits contained material that must be treated as compromised:

- An admin email address and password in old test/scaffolding files (`auth_testing.md`, `memory/PRD.md`, `backend/tests/conftest.py`, old `.env.example`, saved pytest/Python artifacts).
- Synthetic demo/staff passwords and test credentials in committed test notes/reports.
- A third-party PostHog project API key and Emergent script reference in the original `frontend/public/index.html`.
- Uploaded/generated report PDFs and Python bytecode in the old tree.

**History remediation (2026-12-18):** all sensitive paths and values were removed from every commit by rewriting the repository history (new root commit `88e952b` and sanitized previous `main` `1592ea9`; the old history was pruned from local refs/objects). `main` now points to the rewritten history; publishing it to GitHub requires a force-with-lease push over the old remote `main` (`f7a1508`). Public clones/caches with the old commits must be reset or re-cloned because commit hashes changed.

**Rewriting history does not "un-expose" credentials.** The owner must still:

1. Rotate the admin password for any environment that ever used the published value, plus any JWT secret, email-provider keys, S3 keys, and the third-party PostHog/Emergent key; disable or delete the old PostHog project if it is no longer used.
2. Audit `users`, `audit_logs`, and third-party provider dashboards for unexpected access.
3. Keep `SEED_DEMO_DATA=false` in every deployed environment.
4. Optionally contact GitHub Support to purge cached old commit views/unreachable objects, since old commit SHAs may remain temporarily accessible through caches even after the force-push.

## Residual risks and recommendations

| Risk | Notes / recommendation |
| --- | --- |
| Exposed credentials in earlier public history | Purged from all commits by history rewrite on 2026-12-18 (force-push to publish), but still rotate every exposed credential/key. GitHub caches may retain old SHAs temporarily. |
| In-process rate limiting | Resets on restart and is not shared across Uvicorn workers/instances. Use a single worker or a shared store (e.g. Redis) before scaling. |
| No MFA / SSO | Staff and admin accounts rely on passwords; add MFA for privileged roles in production. |
| Refresh tokens are not rotated per device | Logout/password change invalidates all sessions; fine for this scope, consider rotation for higher assurance. |
| Audit log retention | Logs are append-only in MongoDB but not auto-purged; define retention and access controls. |
| No pagination on large lists | API limits bound responses; add pagination for growth. |
| Lazy reminders | Generated when the patient fetches notifications, not by a scheduled worker. |
| Contact data in notifications/messages | Synthetic demo only; treat production notifications as sensitive. |
| No encryption at rest in app | Rely on MongoDB/S3 encryption and TLS; no field-level encryption. |
| Frontend tooling | Create React App 5/CRACO is legacy; migrate to Vite and add CSP at the reverse proxy. |
| External font loading | Google Fonts requests leak client IP to Google; self-host fonts if required by policy. |
| `/docs` and `/openapi.json` public | Restrict at the reverse proxy if API documentation should not be public. |
| Automated tests reach a live seeded DB | CI starts a fresh MongoDB service; local runs require a seeded DB and can be affected by the login rate limit if repeated immediately (restart API first). |
| No frontend unit/E2E tests | Add Playwright/Testing Library coverage for critical booking, clinical, and emergency flows. |
| Provider adapters untested live | Verify S3, SMTP, and Resend against real credentials before production use. |
| Demo/educational status | No compliance certification (HIPAA/GDPR); do not use with real patient data without independent review. |
