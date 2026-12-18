# Frontend (React SPA)

React 19 single-page application for CareFlow, built with Create React App 5 + CRACO and styled with Tailwind CSS, shadcn/ui (Radix), Recharts, and Three.js.

For full project setup, features, and architecture see the [root README](../README.md) and [architecture docs](../docs/architecture.md).

## Scripts

```bash
npm install       # install dependencies
npm start         # dev server at http://localhost:3000 (reads .env)
npm run build     # production bundle in build/
npm test          # CRA test runner (no unit tests currently included)
```

## Environment

Copy `.env.example` to `.env` for local development:

- `REACT_APP_BACKEND_URL` — backend base URL (local default `http://localhost:8001`). Leave empty for same-origin `/api` deployments.
- `ENABLE_HEALTH_CHECK` — optional dev-server health endpoints (webpack health plugin).

CRA embeds `REACT_APP_*` values at build time; never put secrets in this file.

## Structure

- `src/pages/` — public, auth, and role dashboard pages.
- `src/components/` — `DashboardLayout`, booking flow, tables, emergency board, and shadcn/ui primitives.
- `src/context/AuthContext.jsx` — current user state and role home paths.
- `src/lib/api.js` — Axios client with transparent access-token refresh.
- `public/` — HTML shell and local image assets.
