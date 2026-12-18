# GitHub Projects guide

This repository ships issue templates, a pull-request template, and a CI workflow. If you want to track work with GitHub Projects, the setup below gives you a lightweight board without adding process overhead to a small project.

## 1. Create the project

1. Open the repository on GitHub → **Projects** → **New project**.
2. Choose the **Board** template and name it e.g. `CareFlow Roadmap`.
3. Link the repository so issues and pull requests can be added automatically.

## 2. Recommended columns / statuses

| Status | Meaning |
| --- | --- |
| **Backlog** | Captured ideas and accepted work not yet scheduled |
| **Ready** | Refined, with clear acceptance criteria and no blockers |
| **In Progress** | Actively being worked on (assign an owner) |
| **In Review** | PR open and waiting for review/CI |
| **QA / Verify** | Needs manual verification (UI flows, email, storage) |
| **Done** | Merged and verified |

Add a custom field **Area** with options: `frontend`, `backend`, `database`, `security`, `docs`, `ci`, `design`.
Add **Priority**: `P0` (security/data loss), `P1` (core flow broken), `P2` (normal), `P3` (nice to have).

## 3. Labels

Use the same labels across issues and PRs:

- `bug`, `enhancement`, `documentation`, `security`, `testing`, `design`, `dependencies`
- Area labels: `frontend`, `backend`, `database`, `ci`, `accessibility`
- Contributor labels: `good first issue`, `help wanted`

## 4. Views

- **Board** — grouped by Status (default).
- **Current work** — filter `is:open` and group by assignee.
- **Bugs** — filter `is:open label:bug`.
- **Security** — filter `is:open label:security`.
- **Roadmap** — grouped by Milestone or a custom `Target` field.

## 5. Milestones to start with

- `v1.0 — Demo-ready`: stable local demo, documentation, tests.
- `v1.1 — Production hardening`: shared rate limiter, pagination, CSP/header review, provider verification (S3/SMTP/Resend).
- `v2.0 — Frontend tooling`: migrate from Create React App/CRACO to Vite and add component/E2E tests.

## 6. Suggested built-in automations

In **Project → Workflows** enable:

- Item added to project → set Status to `Backlog` (or `Ready` if an issue template was used).
- Pull request opened → set Status to `In Review`.
- Pull request merged / Issue closed → set Status to `Done`.

## 7. Working agreements

- Every PR should reference an issue (`Closes #12`) when one exists and fill in the PR template checklist.
- Security-sensitive changes need a note in the PR description explaining threat impact and tests added.
- Do not attach real patient data, `.env` files, logs containing tokens, or database dumps to issues/PRs.
- Let CI pass before merging; for UI changes include the manual verification steps you ran.
