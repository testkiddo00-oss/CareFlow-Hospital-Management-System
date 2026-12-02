# CareFlow – Business & access rules

## RBAC (enforced server-side in every route)
|     Feature        |    Admin      |        Doctor                     |     Patient       |   Receptionist                    |
    ---                   ---                  ---                              ---                ---                                
| Manage users       | Yes           | No                                | No                | No (creates patient records only) |
| Doctors            | Full          | Own profile                       | View verified     | View                              |
| Departments        | Full          | No                                |  View             | View                              |
| Book appointments  | Yes           | No                                | Own               | Yes (`walk_in` perm)              |
| Schedules          | Any           | Own                               | No                | No                                |
| View appointments  | All           | Assigned                          | Own               | All (operational)                 |
| Clinical notes     | Read all      | Own notes for assigned patients   | Shared notes only | No                                |
| Prescriptions      | Read          | Create; read for assigned patients| Own               | No                                |
| Medical reports    | Upload/read   | Upload/read for assigned patients | Own               | No                                |
| Emergency cases    | All           | Assigned (dept/doctor)            | Submit/view own   | Register/manage (`emergency` perm)|
| Analytics          | All           | Own stats                         | No                | Operational stats                 |

Receptionist permissions: walk_in, register_patient, check_in, cancel, reschedule, emergency (assigned by admin).

## Booking rules
- Only verified + active doctors are bookable; slots come only from the doctor's schedule.
- No slots in the past, outside working hours, in breaks, holidays or blocked time, or beyond `max_advance_days` (60).
- Backend re-validates the slot on every booking/reschedule; DB unique index prevents simultaneous double booking.
- Online bookings start as `pending` (doctor/reception/admin confirms) unless admin enables auto-confirm; walk-in/front-desk bookings are `confirmed`.
- Patients can cancel online only ≥ 2 hours before (configurable); staff can cancel any time with a reason.
- Every appointment gets a unique ID (CF-XXXXXX) and a per-doctor-per-day queue number.

## Emergency
- SOS requires a confirmation step. Alerts are **internal in-app only** — no ambulance/dispatcher/SMS integration exists; the UI says so and shows the ER number 7304091426 and 112.

## Notifications
In-app only (stored, read/unread). Email is used only for password reset links.
