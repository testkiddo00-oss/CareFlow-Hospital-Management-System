# Database schema

CareFlow uses a single MongoDB database (`DB_NAME`, default `careflow`). There is no ORM or migration framework: `core.py` defines the collections' indexes in `INDEXES`, and `ensure_indexes()` creates them at FastAPI startup. Application code enforces relationships and referential rules. Document `_id` is omitted from API responses; most collections also carry an application-level `id` (UUID v4) used in URLs.

All timestamps are stored as UTC ISO-8601 strings (`now_iso()`) unless noted; `password_reset_tokens.expires_at` is a native BSON datetime for TTL expiry.

## Entity relationships

```mermaid
erDiagram
  USERS ||--o| PATIENTS : "user_id"
  USERS ||--o| DOCTORS : "user_id (unique)"
  DEPARTMENTS ||--o{ DOCTORS : "department_id"
  DOCTORS ||--|| SCHEDULES : "doctor_id (unique)"
  DOCTORS ||--o{ SCHEDULE_EXCEPTIONS : "doctor_id"
  DOCTORS ||--o{ APPOINTMENTS : "doctor_id"
  PATIENTS ||--o{ APPOINTMENTS : "patient_id"
  DEPARTMENTS ||--o{ APPOINTMENTS : "department_id"
  PATIENTS ||--o{ CLINICAL_NOTES : "patient_id"
  DOCTORS ||--o{ CLINICAL_NOTES : "doctor_id"
  PATIENTS ||--o{ PRESCRIPTIONS : "patient_id"
  DOCTORS ||--o{ PRESCRIPTIONS : "doctor_id"
  PATIENTS ||--o{ REPORTS : "patient_id"
  USERS ||--o{ NOTIFICATIONS : "user_id"
  USERS ||--o{ AUDIT_LOGS : "user_id"
  PATIENTS ||--o{ EMERGENCIES : "patient_id (optional)"
```

## Collections

### `users`

Application accounts for all four roles.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | UUID; unique |
| `email` | string | Lowercase; unique |
| `password_hash` | string | bcrypt hash (never returned by APIs) |
| `name` | string | Display name |
| `role` | string | `admin`, `doctor`, `patient`, `receptionist` |
| `phone` | string | Optional contact number |
| `photo_url` | string? | Optional avatar URL |
| `active` | bool | Inactive accounts cannot log in and existing tokens are rejected |
| `permissions` | string[] | Receptionist permissions subset of `walk_in`, `register_patient`, `check_in`, `cancel`, `reschedule`, `emergency` |
| `token_version` | int | Incremented on logout/password change/reset to revoke issued JWTs (missing = 0) |
| `created_at` | string | ISO timestamp |

**Indexes:** `email` (unique), `id` (unique), `role`.

### `patients`

Patient demographic profile. Online-registered patients have `user_id` linked to `users.id`; front-desk/emergency walk-ins created by staff have `user_id: null`.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | UUID; unique |
| `user_id` | string \| null | Nullable link to `users.id` |
| `name`, `email`, `phone` | string | Contact details (`email` may be null for walk-ins) |
| `dob`, `gender` | string \| null | Free-form/ISO date string |
| `address` | string | |
| `blood_group`, `allergies`, `medical_history` | string \| null | Clinical summary fields |
| `emergency_contact` | object | `{ name, phone, relation }` |
| `source` | string | `online`, `front_desk`, or `emergency` |
| `created_by` | string? | Staff user id for staff-registered patients |
| `created_at`, `updated_at` | string | ISO timestamps |

**Indexes:** `id` (unique), `user_id`, `name`, `phone`.

### `doctors`

Doctor profile, one per doctor user.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | UUID; unique |
| `user_id` | string | Unique link to `users.id`; account must have role `doctor` |
| `name` | string | |
| `department_id` | string \| null | References `departments.id` |
| `specialization`, `qualifications`, `bio`, `languages` | string | Public profile text |
| `experience_years` | int | |
| `fee` | int | Consultation fee |
| `photo_url` | string | Public avatar path/URL |
| `verification` | string | `pending`, `verified`, or `rejected`; only `verified` doctors are publicly listed/bookable |
| `active` | bool | Must also be true to be publicly listed/bookable |
| `created_at`, `updated_at` | string | |

**Indexes:** `id` (unique), `user_id` (unique), `department_id` (`dept`).

### `departments`

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | UUID; unique |
| `name` | string | Unique |
| `description`, `location` | string | |
| `head_doctor_id` | string \| null | Optional reference to `doctors.id` |
| `created_at` | string | |

**Indexes:** `id` (unique), `name` (unique).

### `schedules`

One document per doctor (unique `doctor_id`). Updated via `PUT /api/schedules/{doctor_id}`.

| Field | Type | Notes |
| --- | --- | --- |
| `doctor_id` | string | Unique reference to `doctors.id` |
| `working_days` | int[] | `0` = Monday … `6` = Sunday |
| `start_time`, `end_time` | string | `HH:MM` 24-hour, validated `00:00`–`23:59`; end > start |
| `slot_minutes` | int | 10–120 |
| `breaks` | object[] | `{ start, end }` `HH:MM` intervals excluded from slots |
| `updated_at` | string | |

**Indexes:** `doctor_id` (unique).

### `schedule_exceptions`

Per-date holidays or blocked time ranges for a doctor.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | UUID |
| `doctor_id` | string | References `doctors.id` |
| `date` | string | `YYYY-MM-DD` |
| `type` | string | `holiday` (whole day) or `block` (requires `start_time`/`end_time` `HH:MM`) |
| `start_time`, `end_time` | string? | Required for `block` |
| `reason` | string | |
| `created_at` | string | |

**Indexes:** `(doctor_id, date)` (`doc_date`).

### `appointments`

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | UUID; unique |
| `code` | string | Human-friendly code, e.g. `CF-A1B2C3`; unique |
| `patient_id`, `doctor_id`, `department_id` | string | References patients/doctors/departments (department captured at booking time) |
| `date` | string | `YYYY-MM-DD` (hospital timezone) |
| `start_time`, `end_time` | string | `HH:MM` |
| `reason` | string | 3–500 chars |
| `status` | string | `pending`, `confirmed`, `checked_in`, `completed`, `cancelled`, `rejected`, `no_show` |
| `source` | string | `online` (patient), `walk_in` or `front_desk` (staff-created) |
| `slot_active` | bool | `true` while the slot must stay blocked; becomes `false` when cancelled/rejected |
| `queue_number` | string | `Q-01`, … per doctor per date |
| `cancel_reason`, `cancelled_by` | string? | Set on cancellation |
| `booked_by` | string? | User id; `null` for seeded rows |
| `checked_in_at`, `reminder_sent` | string? / bool? | Set during workflow |
| `history` | object[] | Append-only status history `{ status, by, role, at, note }` |
| `created_at`, `updated_at` | string | |

**Status machine:** `pending → confirmed | rejected | cancelled`; `confirmed → checked_in | completed | no_show | cancelled`; `checked_in → completed | cancelled`. Cancellation and rejection set `slot_active: false`; the same slot can then be re-booked (new document).

**Indexes:**
- `id` (unique)
- `code` (unique)
- `slot_lock`: unique partial index on `(doctor_id, date, start_time)` with `partialFilterExpression: { slot_active: true }` — enforces no double-booking even under concurrent requests
- `patient_date`: `(patient_id, date desc)`
- `doctor_patient`: `(doctor_id, patient_id)` — supports care-relationship checks
- `date_status`: `(date, status)`

### `counters`

Atomic per-doctor/per-day sequence generator for queue numbers. `_id` is the string `"{doctor_id}:{date}"`; field `seq` is incremented with `$inc` via `find_one_and_update(..., upsert=True)`.

### `clinical_notes`

| Field | Notes |
| --- | --- |
| `id`, `doctor_id`, `patient_id`, `appointment_id?`, `note`, `observations`, `visible_to_patient` (bool), `created_at`, `updated_at?` | Doctors author notes for assigned patients; `visible_to_patient` controls patient visibility in `/me/records` |

**Indexes:** `(patient_id, created_at desc)` (`patient`).

### `prescriptions`

| Field | Notes |
| --- | --- |
| `id`, `code` (`RX-XXXXXX`), `doctor_id`, `patient_id`, `patient_name`, `appointment_id?`, `diagnosis`, `notes`, `date` (`YYYY-MM-DD`), `created_at` | |
| `medicines` | Embedded array of `{ name, dosage, frequency, duration, instructions }` |

**Indexes:** `(patient_id, created_at desc)` (`patient`), `doctor_id`.

### `reports`

Medical reports with optional uploaded file metadata.

| Field | Notes |
| --- | --- |
| `id`, `patient_id`, `doctor_id?` (null when uploaded by admin), `title`, `report_type`, `observations`, `uploaded_by` (user id), `is_deleted` (bool), `created_at` | |
| `file` | `null` when metadata-only, otherwise `{ storage_path, filename, content_type, size }`; bytes live in local storage or S3, never in MongoDB |

**Indexes:** `(patient_id, created_at desc)` (`patient`).

### `emergencies`

Internal emergency/SOS alerts. No external dispatch integration exists.

| Field | Notes |
| --- | --- |
| `id` (unique), `code` (`ER-XXXXXX`), `name`, `phone`, `description`, `priority` (`critical|high|moderate|low`), `location`, `emergency_contact_name`, `emergency_contact_phone`, `sos` (bool) | Submitted by public, patients, or staff |
| `patient_id` | Nullable link to an existing/registered patient |
| `status` | `new`, `acknowledged`, `in_progress`, `resolved`, `closed` |
| `assigned_department_id`, `assigned_doctor_id` | Admin/receptionist assign; doctors see cases assigned to them or their department |
| `submitted_by`, `submitted_role` | User id or `null`; role or `public` |
| `history` | Append-only `{ status, by, at, note }` |
| `created_at`, `updated_at` | |

**Indexes:** `id` (unique), `(status, created_at desc)` (`status`).

### `notifications`

In-app notifications. `id`, `user_id`, `title`, `message`, `type`, `link` (frontend route), `read` (bool), `created_at`.

**Indexes:** `(user_id, created_at desc)` (`user`). Unread count is computed with `count_documents({ user_id, read: false })`.

### `audit_logs`

Append-only staff/public action trail: `id`, `user_id` (nullable), `user_name`, `role`, `action`, `entity`, `entity_id`, `detail`, `created_at`.

**Indexes:** `created_at desc` (`created`).

### `settings`

Single hospital settings document with `key: "hospital"` (created lazily/upserted by `PUT /api/admin/settings`): `hospital_name`, `address`, `email`, `phone`, `emergency_phone`, `opening_hours`, `timezone` (default `Asia/Kolkata`), `cancel_cutoff_hours`, `auto_confirm`, `max_advance_days`, `reminders_enabled`, `notify_admin_on_registration`, `notify_staff_on_emergency`. Defaults live in `core.DEFAULT_SETTINGS`; `get_settings()` merges stored values over defaults.

### `login_attempts`

Failed-login tracking keyed by `identifier` (normalized email): `count`, optional `locked_until` (UTC ISO string). Deleted after a successful login. After 5 failures the account is locked for 15 minutes.

**Indexes:** `identifier`.

### `password_reset_tokens`

`token` (random URL-safe string), `user_id`, `used` (bool), `expires_at` (UTC datetime, 1 hour). Single-use; marked `used: true` on reset.

**Indexes:** `token`; TTL index on `expires_at` with `expireAfterSeconds: 0` (MongoDB removes expired tokens).

## Operational notes

- **Index creation:** `ensure_indexes()` logs and continues if an individual index fails; check backend startup logs after upgrades. The unique `slot_lock` and `email` indexes are required for correctness.
- **Seeding:** `seed_admin()` inserts one admin only if `ADMIN_EMAIL` does not exist. `seed_demo()` is a no-op if any department exists, so demo data is not recreated on restart.
- **Backups & retention:** The application does not manage backups, encryption at rest, or retention policies. Configure MongoDB backups, access control, TLS, and storage lifecycle rules according to your compliance requirements.
