# GitHub-readiness audit report

Date: 2026-12-18
Public repository: `testkiddo00-oss/CareFlow-Hospital-Management-System` (public, default branch `main`)
Legacy repository: `testkiddo00-oss/CareFlow-Hospital-Management-System-legacy-private` (private, archived/read-only, sanitized, pending deletion)

## Objective

Prepare the existing CareFlow Hospital Management System for public GitHub presentation and safer collaboration **without rebuilding from scratch, removing working features, or resetting the database**. The readiness pass focused on safe hardening, test reliability, repository hygiene, CI, and documentation. A follow-up remediation on the same day rewrote and purged public Git history after exposed credentials were found in old commits, and rotated the exposed admin password.

## What was verified

| Area | Result |
| --- | --- |
| Backend pytest suite (against local FastAPI + MongoDB) | **55 passed** in 96.76s (latest local run after all fixes) |
| Frontend production build (`npm run build`) | **Compiled successfully** (main 426.72 kB gzip, CSS 13.02 kB gzip) |
| Python syntax check on modified backend files | Passed |
| Health-check webpack plugin require | Loads successfully |
| Local provider report storage / console email | Exercised by tests and local verification |
| Admin credential rotation | New password login **200**, old published password login **401** |
| Public GitHub tree/history | Rewritten; old sensitive files/values absent; old commit metadata scrubbed |
| Legacy repository | Private, archived (read-only), 0 forks, sanitized `main`; Actions disabled, run/artifacts/caches removed |
| GitHub Actions CI | Backend pytest + frontend `npm ci`/`npm run build` — both jobs pass in GitHub Actions on `main`; see `.github/workflows/ci.yml` and the repository Actions tab |
| Live production deployment | Not performed |
| S3, SMTP, Resend provider integrations | Not tested against live credentials |
| Frontend automated tests | None exist; manual smoke checklist documented in `docs/testing.md` |

See [testing.md](testing.md) for commands and details, and [security-audit.md](security-audit.md) for findings, remediation status, and residual risks.

## Changes made in this pass

### Hardening / correctness

- `backend/core.py`: `doctor_has_patient()` ignores `cancelled` and `rejected` appointments so ended bookings do not preserve access to patient records, prescriptions, or reports; added composite `(doctor_id, patient_id)` appointment index.
- `backend/routes_auth.py`: refresh endpoint now uses the shared cookie policy; forgot-password no longer logs reset tokens/links on email failure and keeps a generic response.
- `backend/routes_clinical.py`: hardened prescription PDF/report download headers (sanitized filenames, `Cache-Control: private, no-store`); report upload validates magic bytes for images as well as PDF and rejects mismatched content.
- `backend/server.py`: added `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Cache-Control: no-store` for `/api/*`.
- `backend/emailer.py`: password-reset HTML safety check permits `http://localhost` only for the console development provider; production providers require HTTPS links.
- `backend/routes_booking.py`: stricter time validation for schedules/exceptions (`HH:MM`).
- `frontend/craco.config.js`: removed external Emergent overlay/visual-edits integrations; fixed webpack health plugin registration and made dev-server config compatible with webpack-dev-server 5.
- `frontend/public/index.html`: removed external Emergent script/analytics injection; cleaned title/meta.
- `frontend/plugins/health-check/`: renamed malformed Unicode filename to `webpack-health-plugin.js`.
- `frontend/src/constants/testIds/`: repaired truncated/mojibake test ID constant files.
- `frontend/package.json`: removed stale `packageManager: yarn` metadata, stripped UTF-8 BOM that broke npm, and removed duplicate unused `frontend/yarn.lock` so npm (`package-lock.json`) is the single documented toolchain.
- `frontend/.npmrc`: set `legacy-peer-deps=true` so the existing `react-day-picker@8.10.1` peer range on `date-fns` installs cleanly with `npm ci` and `date-fns@4.1.0`.

### Dependency & configuration hygiene

- `backend/requirements.txt`: replaced the heavy Emergent-era dependency dump (including external/internal tarball links and unused packages) with minimal pinned runtime dependencies.
- `backend/requirements-dev.txt`: new pinned test dependencies (`pytest`, `pytest-xdist`, `requests`, `pypdf`).
- `backend/.env.example` and `frontend/.env.example`: rewritten as placeholder-only templates documenting all variables; removed a real-looking personal admin email.
- `.gitignore`: expanded for Python caches, `storage_data/`, test reports, local agent/planning files, Node build output, and env files.

### Repository hygiene

- Untracked generated and credential-bearing files via `git rm --cached` / `git rm`:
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
- `backend/tests/backend_test.py`: notification read-all test now uses an isolated temporary account and fixture notifications instead of the shared demo patient, so parallel tests cannot inject new notifications mid-assertion.
- `backend/pytest.ini`: documented/configured xdist `-n 2 --dist loadscope`.
- `.github/workflows/ci.yml`: uses a valid CI admin email domain, non-internal `.org` sender domain, ephemeral per-run admin password, and `COOKIE_SECURE=false` so HTTP test-client cookies are sent during CI.

## Credential and history remediation (completed 2026-12-18)

- **History rewrites earlier in the pass:** sensitive paths/values were removed from every commit (initial rewritten root `78eefa3`, followed by readiness `8341802` and docs `89baa4a`). Old author/committer email metadata was scrubbed to `testkiddo00@gmail.com`; the rewritten history was force-pushed to the public repository.
- **Public repository:** `testkiddo00-oss/CareFlow-Hospital-Management-System` (public, 0 forks) contains only the rewritten commits; old objects were pruned locally (`git cat-file -e` fails for old SHAs, including `88e952b`, `1592ea9`, `b9dca22`, `f7a1508`, `aaef37f`).
- **Legacy repository:** the former public repository was force-pushed with sanitized history, renamed to `testkiddo00-oss/CareFlow-Hospital-Management-System-legacy-private`, made private (0 forks), and archived (read-only). GitHub Actions was disabled and its workflow run, artifacts, and caches were deleted. Public URLs return 404, but old unreachable commit objects still exist inside the private repository and remain retrievable by authenticated repository users until the repo is deleted or GitHub Support purges them.
- **Admin password:** rotated locally to a random 28-character value stored only in ignored `backend/.env`; MongoDB hash updated, `token_version` incremented to 11, pending reset tokens and lockouts cleared. Verified new password login returns 200 and the old leaked password returns 401. No other local user matched the old password. The backend was restarted with the new `.env`.
- **Working disk cleanup:** ignored credential-bearing files (`auth_testing.md`, `test_result.md`, `memory/`, `test_reports/`, `__pycache__`, pytest caches), the temporary old-history bundle/bare repository, and helper scripts/logs were overwritten and removed. Synthetic patient storage (`backend/storage_data`) and `.env` were preserved.
- **GitHub search check:** public code search returned 0 results for the old admin email, old password, old author email, and old analytics key.
- **Branch cleanup:** local and remote `main` match; stale backup branches were removed.

## Remaining owner actions

1. **Delete the legacy private repository.** The available token lacks `delete_repo` (`DELETE` returns 403 and GraphQL has no repository-delete mutation). Sign in to GitHub with `delete_repo` authorization or contact GitHub Support to delete `testkiddo00-oss/CareFlow-Hospital-Management-System-legacy-private`, and request a cache/SHA purge if old commit views remain accessible to the owner.
2. **Revoke/rotate remaining third-party credentials.** Rotate the old PostHog/Emergent project key at the provider (or delete the old project), plus any JWT, SMTP/Resend, or S3 keys that used a value ever present in old history. Audit provider logs for unexpected access.
3. **Deployment hardening** per [deployment.md](deployment.md): HTTPS single origin, MongoDB auth/TLS/backups, S3 or persistent storage, SMTP/Resend keys, `SEED_DEMO_DATA=false`, reverse-proxy headers/CSP, `/docs` policy.
4. **Consider next roadmap items:** shared rate limiter, pagination, frontend tests/E2E, dependency scanning, Vite migration.
