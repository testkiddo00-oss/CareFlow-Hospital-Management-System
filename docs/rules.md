# Business & access rules

All authorization is enforced by the FastAPI backend. Frontend route layouts are a usability aid only; calling an API without the required role or permission returns HTTP 401/403.

## Roles

`admin`, `doctor`, `patient`, and `receptionist`. Public registration always creates a `patient` account (a `role` field in the registration body is ignored). Staff accounts are created only by an admin.

## Access matrix

| Capability | Admin | Doctor | Patient | Receptionist |
| --- | --- | --- | --- | --- |
| Public catalog, verified doctors, slot lookup | Yes | Yes | Yes | Yes |
| Register / log in; manage own account | Yes | Yes | Yes | Yes |
| List/manage all users | Yes | No | No | No |
| Create staff/doctor/admin users | Yes | No | No | No |
| View all doctors (admin view) | Yes | No | Public view only | Yes (limited fields + schedule) |
| Verify/edit/deactivate doctors | Yes | Own public profile only | No | No |
| Manage departments | Yes | No | No | No |
| Manage schedules | Any doctor | Own only | No | No |
| View schedules | Any doctor | Own only | Public schedule times for verified doctors | View (read-only) |
| Book appointment | Yes (any patient) | No | Online for self | Walk-in/front-desk with `walk_in` perm |
| View appointments | All | Own assigned | Own | All |
| Cancel appointment | Any active | Own assigned | Own, ≥ cutoff hours before | With `cancel` perm |
| Reschedule appointment | Any active | Own assigned | No (must cancel and rebook) | With `reschedule` perm |
| Confirm pending appointment | Yes | Own assigned | No | Yes |
| Decline/reject pending appointment | Yes | Own assigned | No | No |
| Check in patient / mark no-show | Yes | No-show own assigned | No | With `check_in` perm |
| Complete appointment | Yes | Own assigned | No | No |
| Register/search patients | Yes | No | No | Search/create with `register_patient` perm |
| View patient profile | Full | Assigned patients | Own | Non-clinical basic fields |
| View clinical records | Full | Assigned patients (notes limited to own authoring; patient records include shared prescriptions/reports) | Own; notes only if `visible_to_patient` | No |
| Create/edit clinical notes | Read all | Own notes for assigned patients | No | No |
| Create prescriptions | No | Assigned patients | No | No |
| Read prescriptions | All | Assigned patients' or own-authored | Own | No |
| Download prescription PDF | Yes | Author or assigned patient | Own | No |
| Upload/read medical reports | Upload/read all | Upload/read assigned patients | Own | No |
| Emergency cases | View/update all, assign | View/update cases assigned to doctor or department; cannot reassign | Create SOS for self; view own submitted cases | Manage with `emergency` perm |
| Register patient from emergency case | Yes | No | No | With `register_patient` perm |
| Hospital settings | Read/write | No | No | No |
| Audit logs | Read | No | No | No |
| Analytics | Full | Own appointments only | No | Operational (non-admin) analytics |
| Dashboard overview stats | All | Own | Own | Operational |

**Receptionist permissions** (`users.permissions`): `walk_in`, `register_patient`, `check_in`, `cancel`, `reschedule`, `emergency`. Admin UI assigns any subset; the backend filters requested permissions against this allowlist.

**Care relationship:** A doctor is considered assigned to a patient if there is at least one appointment between them whose status is **not** `cancelled` or `rejected`. A cancelled or rejected booking does not grant or preserve access to patient records, prescriptions, or report files.

## Account & session rules

- Passwords are stored as bcrypt hashes and must be at least 8 characters (maximum 128).
- Emails are unique and case-insensitive (normalized to lowercase).
- Access tokens expire after 30 minutes; refresh tokens after 7 days. Cookies are `HttpOnly`; `Secure` is derived from `COOKIE_SECURE`/HTTPS `FRONTEND_URL`; `SameSite` is `None` when Secure and `Lax` otherwise.
- Logging out, changing a password, or resetting a password revokes existing sessions via a per-user token version.
- Five failed login attempts lock that email for 15 minutes. Login, registration, forgot-password, and public SOS endpoints also have per-IP rate limits.
- Password reset tokens are random, single-use, expire after 1 hour, and are TTL-cleaned by MongoDB. Forgot-password always returns the same generic message so account existence is not disclosed.
- Inactive users cannot log in or use previously issued tokens. Admins cannot deactivate their own account.
- Public registration cannot choose a staff role.

## Scheduling and booking rules

- Only doctors with `verification: "verified"` and `active: true` appear publicly and can be booked.
- Slots are generated only from the doctor's saved schedule: working weekdays, working hours, `slot_minutes`, excluding breaks, full-day holiday exceptions, and blocked time intervals. Slots must be in the future, on or after today in the hospital timezone, and no more than `max_advance_days` ahead.
- Already-active slots are excluded. Submission re-validates the slot on the server. A unique partial MongoDB index on active slots guarantees that two concurrent bookings cannot both succeed; the loser receives HTTP 409.
- Online bookings start `pending` unless `auto_confirm` is enabled in settings. Bookings made by reception/admin are created `confirmed`; `source` is `walk_in` or `front_desk`. Each appointment receives a unique `CF-XXXXXX` code and a per-doctor-per-day queue number (`Q-01`, …).
- Allowed status transitions: `pending → confirmed | rejected | cancelled`; `confirmed → checked_in | completed | no_show | cancelled`; `checked_in → completed | cancelled`. Cancelling/rejecting deactivates the slot so it can be booked again. Rescheduling validates the new slot and keeps the appointment's current status.
- Patients can cancel online only when at least `cancel_cutoff_hours` (default 2) remain before the appointment in the hospital timezone. Staff with permission can cancel at any time with a reason.
- Patients cannot reschedule directly; reception/doctor/admin can reschedule.

## Emergency rules

- The public SOS form requires an explicit confirmation step in the UI and creates an internal alert with a generated `ER-XXXXXX` code. **There is no ambulance, SMS, or emergency-dispatch integration.** The UI displays the hospital emergency number and local emergency guidance.
- Public submissions are anonymous (`submitted_by: null`) and rate-limited; they are visible to staff roles only, not in any public case list.
- Patients can submit emergencies linked to their own patient profile and list only emergencies they submitted.
- Admin/receptionist can assign an emergency to a department/doctor, change status/priority, and register a patient from a case. Doctors can view and update only cases assigned to them or their department and cannot reassign them.
- Emergency case statuses: `new`, `acknowledged`, `in_progress`, `resolved`, `closed`.

## Notifications

- In-app only: appointment bookings/status changes/cancellations/rescheduling, prescription issuance, new reports, emergency creation/assignment/updates, doctor verification changes, schedule changes, new registrations (admin), and walk-in notifications (receptionists).
- Appointment reminders for the next 24 hours are generated lazily when a patient requests `/api/notifications` (if `reminders_enabled` is true). There is no standalone background job.
- Users can mark one notification read (`POST /api/notifications/{id}/read`, scoped to their own user id) or all as read.

## Business scope and non-goals

- No payments, insurance billing, telemedicine/video, chat, SMS, or external lab integrations.
- Report uploads are limited to PDF, PNG, JPG/JPEG, and WEBP, max 10 MB, with content-type/extension checks and magic-byte validation.
- Demo data is synthetic and must never be enabled in a production deployment.
