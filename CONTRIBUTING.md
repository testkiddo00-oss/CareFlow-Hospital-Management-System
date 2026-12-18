# Contributing to CareFlow

Thanks for your interest in improving CareFlow. This is a demo/educational project; please keep changes focused and well tested.

## Getting started

1. Fork and clone the repository.
2. Follow the local setup in the [README](README.md) (`backend` with Python 3.12 + MongoDB, `frontend` with Node 20 + npm).
3. Create a branch from `main`:

   ```bash
   git checkout -b feat/short-description
   ```

## Ground rules

- **Never commit secrets or real patient data.** Do not commit `.env` files, credentials, tokens, patient records, uploaded reports, generated PDFs, or test report artifacts. Use `.env.example` for new configuration variables and document them in the README.
- Do not weaken authentication, authorization, rate limiting, origin checks, upload validation, or audit logging to make tests pass. If a test is environment-dependent, fix the test's setup/cleanup so it tests the same security property deterministically.
- Preserve existing API contracts and role behavior unless the change intentionally modifies them; update docs and tests together.
- Keep dependencies minimal and pinned. Explain new runtime dependencies in the PR.

## Running checks locally

Backend tests hit a live API and MongoDB and expect demo seed data:

```bash
# terminal 1: MongoDB + backend
cd backend
pip install -r requirements-dev.txt
uvicorn server:app --host 127.0.0.1 --port 8001

# terminal 2: tests
cd backend
REACT_APP_BACKEND_URL=http://localhost:8001 python -m pytest tests -q
```

> The API rate-limits logins per IP (30 per 5 minutes). If you re-run the suite immediately, restart the backend first so the in-memory limiter resets.

Frontend production build:

```bash
cd frontend
npm ci
npm run build
```

See [docs/testing.md](docs/testing.md) for the test layout, known caveats, and manual smoke checklist.

## Pull requests

- Fill in the PR template and link related issues (`Closes #123`).
- Describe what changed, how you verified it, and any security or data implications.
- For UI changes, include screenshots using synthetic demo data only.
- Keep PRs small and focused; avoid unrelated formatting churn.

## Reporting bugs and security issues

- Use the GitHub issue templates for bugs and feature requests.
- **Do not open a public issue for security vulnerabilities**; follow [SECURITY.md](SECURITY.md).
