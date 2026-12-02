# CareFlow – Design system
Derived from the original `careflow_next_gen_hospital_management_system.html` and the three dashboard references.
- Font: Plus Jakarta Sans (400–800).
- Colors: `wecare` blue scale (primary #2563eb), navy sidebar #0f1f3d, teal accent #14b8a6/#0d9488 (success, doctor hero, charts), rose #e11d48 (emergency only), amber (pending), violet (checked-in / prescriptions).
- Components (index.css): `cf-card`, `wecare-card` (hover lift), `glass-badge`, `cf-input`, `cf-btn-primary|outline|ghost|danger`, pill buttons, rounded-2xl cards, soft shadows.
- Layout: fixed navy sidebar (drawer on mobile), sticky white top bar with Emergency button, notification bell, profile menu.
- Status badges are consistent across all roles (Badge component).
- Three.js particle + medical-cross field on the homepage hero only. Images are stored locally in `frontend/public/img` (from the original HTML's Unsplash sources) with graceful fallbacks.
