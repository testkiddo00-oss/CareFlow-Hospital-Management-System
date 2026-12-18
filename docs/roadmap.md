# Roadmap

## Implemented (current scope)

- **Public site**: hospital landing page, departments, verified doctor directory, emergency SOS form with confirmation (internal alert only), login, patient registration, forgot/reset password.
- **Authentication & security**: JWT access/refresh cookies, session revocation via token version, bcrypt hashing, account lockout, per-IP rate limiting, write-request origin guard, server-side RBAC, receptionist granular permissions, audit logs, security headers, generic error handling.
- **Admin**: overview stats, appointment filters, doctor verification and editing, patient list and clinical record viewer, staff accounts and receptionist permissions, departments, emergency board, analytics, hospital settings, notifications, account page.
- **Doctor**: dashboard, appointment queue (confirm, decline, complete, no-show, reschedule), weekly schedule with breaks/holidays/blocked time, assigned patients, clinical notes, prescriptions with printable PDF, medical report uploads, public profile.
- **Patient**: dashboard, doctor search and 4-step booking flow, appointments with online cancellation cutoff, records (visible notes, prescriptions, reports), profile/emergency contact, SOS alerts, notifications.
- **Reception**: overview, walk-in booking with queue numbers, check-in queue, appointments, patient registration/search, emergency board.
- **Platform**: MongoDB indexes (including atomic slot locking), local/S3 report storage adapter, console/SMTP/Resend email adapter with link safety validation, in-app notifications with lazy 24-hour appointment reminders.

## Next (hardening / scale)

- Rotate all credentials that were ever committed to the public repository history and decide whether to purge history (requires owner approval and a force-push).
- Add automated frontend component and end-to-end tests (e.g. Playwright) and wire them into CI.
- Move rate limiting to a shared store (e.g. Redis) before running multiple API processes/instances.
- Add pagination to large lists (patients, users, audit logs, appointments).
- Add a scheduled worker for appointment reminders and other background tasks.
- Harden production headers (CSP, HSTS at proxy) and host fonts locally instead of loading Google Fonts.
- Verify S3, SMTP, and Resend adapters against real provider accounts in a staging environment.
- Add dependency vulnerability scanning (`pip-audit`, `npm audit`) to CI.

## Later / ideas

- Telemedicine/video visits, doctor–patient messaging, vitals tracking.
- Payments/insurance billing.
- SMS/email/SMS-gateway emergency dispatch integration (requires a real provider and clinical safety review).
- Frontend migration from Create React App/CRACO to Vite.
- Multi-factor authentication for staff accounts and refresh-token rotation per device.

## Explicit non-goals (current demo)

CareFlow is an educational/demo project. It is not certified for clinical use and does not claim HIPAA/GDPR compliance. Do not use it with real patient data without an independent security, privacy, and compliance review.
