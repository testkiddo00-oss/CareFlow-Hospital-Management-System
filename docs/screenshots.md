# Screenshot checklist

The repository intentionally does not commit screenshots that could contain patient data. Capture screenshots manually before publishing a demo or portfolio post, using **synthetic demo data only**.

## Ground rules

- Run the app locally with `SEED_DEMO_DATA=true` (demo accounts are described in `README.md`).
- Never use real patient names, phone numbers, addresses, medical notes, or report files.
- Blur or crop browser chrome/address bars if a real hostname or token is visible.
- Do not capture the backend log while the console email provider is active (reset links appear there).
- A full-HD viewport (1440×900) works well; use a consistent light theme and no open dev tools.

## Suggested captures

Store final images under `docs/screenshots/` (the folder is created when you add them) and reference them from the README when ready.

| # | Screen | Role | Suggested filename | What to show |
| --- | --- | --- | --- | --- |
| 1 | Landing page hero | Public | `01-home-hero.png` | Hero headline, CTA, emergency button, Three.js background |
| 2 | Home services/departments | Public | `02-home-services.png` | Department cards and “how it works” section |
| 3 | Emergency SOS dialog | Public | `03-emergency-sos.png` | Confirmation dialog (synthetic details filled in) |
| 4 | Login page | Public | `04-login.png` | Login form and demo hint, if applicable |
| 5 | Admin overview | Admin | `05-admin-overview.png` | Stat cards and recent activity charts |
| 6 | Admin doctor verification | Admin | `06-admin-doctors.png` | Doctor list with verification actions |
| 7 | Admin staff & permissions | Admin | `07-admin-staff.png` | Staff table and permission controls |
| 8 | Admin settings | Admin | `08-admin-settings.png` | Hospital settings form |
| 9 | Admin emergency board | Admin | `09-admin-emergencies.png` | Case list with priority/status |
| 10 | Admin analytics | Admin | `10-admin-analytics.png` | Charts (appointments/status breakdown) |
| 11 | Doctor dashboard | Doctor | `11-doctor-overview.png` | Today's appointments and stats |
| 12 | Doctor appointment actions | Doctor | `12-doctor-appointments.png` | Queue with confirm/decline/complete controls |
| 13 | Doctor schedule editor | Doctor | `13-doctor-schedule.png` | Working days, hours, breaks, exceptions |
| 14 | Doctor patient record | Doctor | `14-doctor-patient-record.png` | Tabs for notes, prescriptions, reports |
| 15 | Doctor prescription + PDF | Doctor | `15-doctor-prescription.png` | New prescription form and generated PDF preview |
| 16 | Patient dashboard | Patient | `16-patient-overview.png` | Next appointment and quick actions |
| 17 | Doctor search & booking | Patient | `17-patient-booking.png` | Booking flow with slot picker |
| 18 | Patient appointments | Patient | `18-patient-appointments.png` | Appointment cards with cancel action/cutoff |
| 19 | Patient records | Patient | `19-patient-records.png` | Visible notes, prescriptions, reports |
| 20 | Patient profile | Patient | `20-patient-profile.png` | Profile and emergency contact |
| 21 | Reception overview | Receptionist | `21-reception-overview.png` | Front-desk stats and queue summary |
| 22 | Reception walk-in booking | Receptionist | `22-reception-walk-in.png` | Patient search/register + booking |
| 23 | Reception queue | Receptionist | `23-reception-queue.png` | Queue numbers with check-in |
| 24 | Notifications panel | Any role | `24-notifications.png` | Bell dropdown with unread state |
| 25 | Mobile landing page | Public | `25-mobile-home.png` | Responsive hero/sidebar drawer (e.g. 390×844) |

## Optional captures

- Password reset email (redact the token/link before sharing).
- Swagger/OpenAPI overview at `http://localhost:8001/docs`.
- Architecture diagram rendered from `docs/architecture.md`.

## Before publishing

- [ ] All names, phones, emails, and clinical details are synthetic demo data.
- [ ] No tokens, passwords, cookies, or reset links are visible.
- [ ] Images are compressed (PNG or WebP) and referenced from documentation.
