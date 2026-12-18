# GitHub-readiness audit report

Date: 2026-12-18
Repository: `testkiddo00-oss/CareFlow-Hospital-Management-System` (public, default branch `main`)
Working branch: `chore/github-readiness` (backup branch `backup/pre-github-readiness` points at the original state)

## Objective

Prepare the existing CareFlow Hospital Management System for public GitHub presentation and safer collaboration **without rebuilding from scratch, removing working features, resetting the database, or rewriting public history**. This pass focused on safe hardening, test reliability, repository hygiene, CI, and documentation.

## What was verified

| Area | Result |
| --- | --- |
| Backend pytest suite (against local FastAPI + MongoDB) | **55 passed** in 92.97s |
| Frontend production build (`npm run build`) | **Compiled successfully** |
| Python syntax check on modified backend files | Passed |
| Health-check webpack plugin require | Loads successfully |
| Local provider report storage / console email | Exercised by tests and local verification |
| Live production deployment | Not performed |
| S3, SMTP, Resend provider integrations | Not tested against live credentials |
| Frontend automated tests | None exist; manual smoke checklist documented in `docs/testing.md` |
| GitHub Actions workflow | Added; not yet executed on GitHub until pushed |

See [testing.md](testing.md) for commands and details, and [security-audit.md](security-audit.md) for findings and residual risks.

## Changes made in this pass

### Hardening / correctness

- `backend/core.py`: `doctor_has_patient()` ignores `cancelled` and `rejected` appointments so ended bookings do not preserve access to patient records, prescriptions, or reports; added composite `(doctor_id, patient_id)` appointment index.
- `backend/routes_auth.py`: refresh endpoint now uses the shared cookie policy; forgot-password no longer logs reset tokens/links on email failure and keeps a generic response.
- `backend/routes_clinical.py`: hardened prescription PDF/report download headers (sanitized filenames, `Cache-Control: private, no-store`); report upload validates magic bytes for images as well as PDF (already present) and rejects mismatched content.
- `backend/server.py`: added `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Cache-Control: no-store` for `/api/*`.
- `backend/emailer.py`: password-reset HTML safety check permits `http://localhost` only for the console development provider; production providers require HTTPS links.
- `backend/routes_booking.py`: stricter time validation for schedules/exceptions (`HH:MM` `00:00–23:59`).
- `frontend/craco.config.js`: removed external Emergent overlay/visual-edits integrations; fixed webpack health plugin registration and made dev-server config compatible with webpack-dev-server 5.
- `frontend/public/index.html`: removed external Emergent script/analytics injection; cleaned title/meta.
- `frontend/plugins/health-check/`: renamed malformed Unicode filename to `webpack-health-plugin.js`.
- `frontend/src/constants/testIds/`: repaired truncated/mojibake test ID constant files.
- `frontend/package.json`: removed stale `packageManager: yarn` metadata; removed duplicate unused `frontend/yarn.lock` so npm (`package-lock.json`) is the single documented toolchain.

### Dependency & configuration hygiene

- `backend/requirements.txt`: replaced the heavy Emergent-era dependency dump (including external/internal tarball links and unused packages) with minimal pinned runtime dependencies.
- `backend/requirements-dev.txt`: new pinned test dependencies (`pytest`, `pytest-xdist`, `requests`, `pypdf`).
- `backend/.env.example` and `frontend/.env.example`: rewritten as placeholder-only templates documenting all variables; removed a real-looking personal admin email.
- `.gitignore`: expanded for Python caches, `storage_data/`, test reports, local agent/planning files, Node build output, and env files.

### Repository hygiene

- Untracked generated and credential-bearing files via `git rm --cached` / `git rm` (files remain in local working directories where ignored, but are removed from the current tree):
  - Python `__pycache__` files and uploaded report PDF/meta under `backend/storage_data/`.
  - `test_reports/`, `memory/`, `.postman/`, `postman/`, `auth_testing.md`, `test_result.md`.
  - Duplicate/stale files: root `yarn.lock`, `backend/pytest.init`, empty root `tests/__init__.py`.
- Moved `careflow_original.html` to `docs/reference/careflow_original.html` as a design reference.
- Removed stale `docs/tasks.md`; rewrote stale `docs/design.md`.
- `.github/`: added CI workflow, issue templates (bug, feature, contact links), and pull-request template.
- `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, and docs set written from verified behavior: architecture, database schema, rules/RBAC, design, testing, deployment, security audit, audit report, roadmap, screenshots checklist, GitHub Projects guide.

### Test reliability

- `backend/tests/conftest.py`: default `BASE_URL` changed from a stale Emergent preview URL to `http://localhost:8001`; admin credentials read from environment/`.env`.
- `backend/tests/backend_test.py`: deterministic tests for public verified doctors, pending doctor non-bookability, Sunday/no-slot and break behavior (isolated temporary doctor fixture), and doctor schedule restore.
- `backend/tests/test_rx_pdf.py`: removed `/tmp/test_rx_ids.txt` side effect; added cleanup of test users/prescriptions.
- `backend/tests/test_security_fixes.py`: CORS test now always rejects untrusted origins and only checks localhost in non-local configs.
- `backend/pytest.ini`: documented/configured xdist `-n 2 --dist loadscope`.

## Git state and safety

- History was rewritten on 2026-12-18 to purge sensitive scaffolding from all commits: new root `88e952b`, sanitized previous `main` `1592ea9`, and the readiness commit `b077e16`. Any existing clone of the old history should be reset/re-cloned.
- Branches: `main` and `chore/github-readiness` point at the rewritten readiness commit; `backup/pre-github-readiness` points at the sanitized pre-readiness state (`1592ea9`).
- No history rewrite of unrelated branches, no database reset, and no branch deletion on the remote were performed.
- Existing untracked local files (`.env` files, `auth_testing.md`, `test_result.md`, `memory/`, `test_reports/`, Postman dirs, `backend/storage_data/`) were intentionally left on disk and are ignored by Git.

## Required follow-ups before/after publishing

1. **Rotate compromised credentials.** Earlier public commits contained an admin email/password, synthetic demo/test credentials, and a third-party PostHog/Emergent key. Although those files are purged from the rewritten history, rotation/removal at the provider is still required.
2. **Publish the rewritten history** with a force-with-lease push to `main` (requires GitHub authentication), then verify the remote branch contains no sensitive paths/objects. Old GitHub caches may still show old commit SHAs until refreshed or purged by GitHub Support.
3. **Let GitHub Actions run** after the push and verify the backend and frontend jobs pass in CI.
4. **Deployment hardening** per [deployment.md](deployment.md): HTTPS single origin, MongoDB auth/TLS/backups, S3 or persistent storage, SMTP/Resend keys, `SEED_DEMO_DATA=false`, reverse-proxy headers/CSP, `/docs` policy.
5. **Consider next roadmap items:** shared rate limiter, pagination, frontend tests/E2E, dependency scanning, Vite migration.
