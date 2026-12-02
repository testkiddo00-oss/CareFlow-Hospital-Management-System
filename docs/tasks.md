# CareFlow – Tasks

## Completed (2026-11-07)
- [x] Phase 1 Inspection of original HTML (branding, hero, emergency, specialists, how-it-works, login/register/SOS modals, Three.js)
- [x] Phase 2 Foundation: FastAPI modules, MongoDB indexes, JWT cookie auth, bcrypt, lockout, rate limiting, RBAC + reception permissions, audit log
- [x] Phase 3 Public site: preserved hero/emergency/specialists/how-it-works + About, Services/departments, Booking CTA, Contact; login, register (patient only), forgot/reset password (real email)
- [x] Phase 4 Admin: overview stats, verification queue, doctors CRUD/verify/deactivate/schedule, patients, staff & permissions, departments, appointments filters, analytics, settings, reception activity log
- [x] Phase 5 Doctor: dashboard, appointments (accept/reject/complete/no-show/reschedule), schedule (days, hours, slot length, breaks, holidays, blocked time), patient records, clinical notes, prescriptions, report upload
- [x] Phase 6 Patient: dashboard, doctor directory + 4-step booking, cancellation (2h rule), records, profile + emergency contact
- [x] Phase 7 Reception: overview, walk-in (search/register → book → queue number), queue & check-in, appointments, patients
- [x] Phase 8 Emergency: public/anonymous + patient SOS with confirmation, staff case board, priority, assignment, register patient, notifications
- [x] Phase 9 Testing: iteration_1 backend 29/29; iteration_2 frontend flows ~95% pass (no product bugs)

## Remaining / ideas
- [ ] Telemedicine, doctor chat, vitals monitor (shown in reference image; not built)
- [ ] Scheduled reminder job (reminders are generated when the patient opens the app)
- [ ] Pagination for very large lists

## Known issues
- Doctor "accept pending appointment" and Rx-modal UI flows were not clicked through in iteration 2 (backend verified); verified manually in code only.
- Radix a11y description warning fixed after iteration 2.
