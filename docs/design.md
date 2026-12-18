# Design system

CareFlow's UI is derived from the original prototype in [`reference/careflow_original.html`](reference/careflow_original.html), extended into role-based dashboards.

## Typography

- Primary font: **Plus Jakarta Sans** (weights 400–800), loaded in `frontend/src/index.css`.
- `Inter` (600) is loaded in `frontend/public/index.html` for legacy headings.
- Body text is set on `body` in `index.css`; headings use Tailwind's `font-extrabold`/`font-bold` scale with tight tracking.

## Color tokens

Defined as HSL CSS variables in `frontend/src/index.css`:

| Token | Value | Usage |
| --- | --- | --- |
| `--primary` | blue `221 83% 53%` (`#2563eb`) | Primary actions, links, active navigation |
| `--accent` | teal `173 80% 40%` | Secondary highlights, success accents |
| `--destructive` | rose `347 77% 50%` | Emergency actions, errors |
| `--background` | slate-tinted near-white `210 40% 98%` | App background |
| `--foreground` | dark slate `222 47% 11%` | Body text |
| `--muted-foreground` | `215 16% 47%` | Secondary text |
| `--border` | `214 32% 91%` | Card and input borders |
| `--radius` | `0.9rem` | Default corner radius |

Tailwind brand utilities use the `wecare` blue scale; navigation sidebar uses a deep navy. Status badges share consistent colors across dashboards: amber (pending), blue (confirmed), violet (checked-in), teal/green (completed), rose (emergency/cancelled).

## Component conventions

Custom utility classes in `index.css`:

- `cf-card` — white card with thin border, rounded-2xl corners, and soft shadow.
- `wecare-card` — card with hover lift transition.
- `glass-badge` — translucent pill used over the hero background.
- `cf-input`, `cf-label` — form controls.
- `cf-btn` with `cf-btn-primary`, `cf-btn-outline`, `cf-btn-ghost`, `cf-btn-danger`, `cf-btn-sm` — pill-shaped buttons (`rounded-full`).
- `cf-th`, `cf-td` — table headers and cells.
- `fade-up` — entrance animation.

Shared primitives live in `frontend/src/components/ui/` (shadcn/ui built on Radix UI) and `frontend/src/components/Common.jsx` (badges, avatars, empty states, page headers, dialogs).

## Layout

- Public pages use a sticky translucent navbar with links to departments, doctors, and emergency SOS.
- Dashboard pages use `DashboardLayout`: fixed navy sidebar on desktop, slide-over drawer on mobile, sticky white top bar with emergency shortcut, notification bell, and profile dropdown.
- Role navigation uses distinct route prefixes: `/admin`, `/doctor`, `/patient`, `/reception`.

## Motion and 3D

- Three.js renders a lightweight particle and medical-cross field only in the homepage hero, with a CSS gradient fallback if WebGL is unavailable.
- Hover/fade transitions are short (150–500 ms) and respect Tailwind defaults; avoid heavy animation in data-dense clinical views.

## Accessibility notes

- Radix primitives provide focus management and keyboard support for dialogs, dropdowns, and tabs.
- Form fields use visible labels and error text; icon-only controls include `aria-label`.
- Do not rely on color alone for appointment/emergency status; badges include text.
- Maintain sufficient contrast when customizing the tokens above.
