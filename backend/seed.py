import os
from datetime import timedelta
from core import db, new_id, now_iso, hash_password, short_code, hospital_now, RECEPTION_PERMS, logger

DEPTS = [("Cardiology", "Heart and vascular care", "Block A, Floor 2"), ("Neurology", "Brain, spine and nerve disorders", "Block B, Floor 3"),
         ("Pediatrics", "Care for infants, children and teens", "Block C, Floor 1"), ("Orthopedics", "Bones, joints and sports injuries", "Block A, Floor 1"),
         ("General Medicine", "Primary and preventive care", "Block D, Ground"), ("Emergency", "24/7 trauma and acute care", "ER Wing")]

DOCTORS = [
    ("Dr. Sarah Jenkins", "sarah.jenkins@careflow.demo", "Cardiology", "Interventional Cardiologist", "MBBS, MD (Cardiology), DM", 12, 800, "/img/d1.jpg", "verified"),
    ("Dr. Michael Chen", "michael.chen@careflow.demo", "Neurology", "Neurologist", "MBBS, MD, DM (Neurology)", 15, 900, "/img/d2.jpg", "verified"),
    ("Dr. Elena Rostova", "elena.rostova@careflow.demo", "Pediatrics", "Pediatrician", "MBBS, DCH, MD (Pediatrics)", 9, 600, "/img/d3.jpg", "verified"),
    ("Dr. Marcus Vance", "marcus.vance@careflow.demo", "Orthopedics", "Orthopedic Surgeon", "MBBS, MS (Ortho)", 14, 750, "/img/d4.jpg", "verified"),
    ("Dr. Priya Nair", "priya.nair@careflow.demo", "General Medicine", "General Physician", "MBBS, MD (Medicine)", 6, 500, "", "pending"),
]


async def seed_admin():
    email = os.environ["ADMIN_EMAIL"].lower()
    if not await db.users.find_one({"email": email}):
        await db.users.insert_one({"id": new_id(), "email": email, "password_hash": hash_password(os.environ["ADMIN_PASSWORD"]), "name": "Hospital Admin",
                                   "role": "admin", "phone": "", "active": True, "permissions": [], "created_at": now_iso()})


async def seed_demo():
    if await db.departments.count_documents({}):
        return
    logger.info("Seeding CareFlow demo data")
    dep_ids = {}
    for n, desc, loc in DEPTS:
        dep_ids[n] = new_id()
        await db.departments.insert_one({"id": dep_ids[n], "name": n, "description": desc, "location": loc, "head_doctor_id": None, "created_at": now_iso()})
    doc_ids = []
    for name, email, dep, spec, qual, exp, fee, photo, ver in DOCTORS:
        uid, did = new_id(), new_id()
        await db.users.insert_one({"id": uid, "email": email, "password_hash": hash_password("Doctor@123"), "name": name, "role": "doctor",
                                   "phone": "", "active": True, "permissions": [], "created_at": now_iso()})
        await db.doctors.insert_one({"id": did, "user_id": uid, "name": name, "department_id": dep_ids[dep], "specialization": spec, "qualifications": qual,
                                     "experience_years": exp, "fee": fee, "bio": f"{spec} with {exp}+ years of clinical experience.", "photo_url": photo,
                                     "languages": "English, Hindi", "verification": ver, "active": True, "created_at": now_iso()})
        await db.schedules.insert_one({"doctor_id": did, "working_days": [0, 1, 2, 3, 4, 5], "start_time": "09:00", "end_time": "17:00", "slot_minutes": 30,
                                       "breaks": [{"start": "13:00", "end": "14:00"}], "updated_at": now_iso()})
        doc_ids.append((did, dep_ids[dep], uid))
    await db.users.insert_one({"id": new_id(), "email": "reception@careflow.demo", "password_hash": hash_password("Reception@123"), "name": "Riya Front Desk",
                               "role": "receptionist", "phone": "", "active": True, "permissions": RECEPTION_PERMS, "created_at": now_iso()})
    puid = new_id()
    await db.users.insert_one({"id": puid, "email": "patient@careflow.demo", "password_hash": hash_password("Patient@123"), "name": "Sarah Jones",
                               "role": "patient", "phone": "9000000001", "active": True, "permissions": [], "created_at": now_iso()})
    p1, p2 = new_id(), new_id()
    base = {"blood_group": "O+", "allergies": "Penicillin", "medical_history": "Mild hypertension (2023)", "address": "[Sample address]", "created_at": now_iso(), "updated_at": now_iso()}
    await db.patients.insert_one({"id": p1, "user_id": puid, "name": "Sarah Jones", "email": "patient@careflow.demo", "phone": "9000000001", "dob": "1992-04-12",
                                  "gender": "Female", "emergency_contact": {"name": "Tom Jones", "phone": "9000000009", "relation": "Spouse"}, "source": "online", **base})
    await db.patients.insert_one({"id": p2, "user_id": None, "name": "Arjun Mehta", "email": None, "phone": "9000000002", "dob": "1980-09-30", "gender": "Male",
                                  "emergency_contact": {"name": "Neha Mehta", "phone": "9000000008", "relation": "Sister"}, "source": "front_desk", **{**base, "allergies": "", "blood_group": "B+"}})
    today = (await hospital_now()).date()
    plan = [(p1, 0, -20, "10:00", "completed", "Chest discomfort follow-up"), (p1, 1, -9, "11:00", "completed", "Recurring headaches"),
            (p2, 3, -5, "09:30", "cancelled", "Knee pain"), (p2, 0, -2, "15:00", "completed", "Palpitations"),
            (p1, 0, 3, "10:30", "confirmed", "Routine cardiac review"), (p2, 3, 4, "11:30", "pending", "Knee pain review"),
            (p1, 2, 6, "09:00", "pending", "Child vaccination query")]
    for pid, di, off, t, st, reason in plan:
        d = today + timedelta(days=off)
        while d.weekday() == 6:
            d += timedelta(days=1)
        h, m = map(int, t.split(":"))
        end = f"{h + (m + 30) // 60:02d}:{(m + 30) % 60:02d}"
        did, dep, _ = doc_ids[di]
        await db.appointments.insert_one({"id": new_id(), "code": short_code("CF"), "patient_id": pid, "doctor_id": did, "department_id": dep,
                                          "date": d.isoformat(), "start_time": t, "end_time": end, "reason": reason, "status": st, "source": "online",
                                          "slot_active": st != "cancelled", "queue_number": "Q-01", "cancel_reason": "Patient travelling" if st == "cancelled" else None,
                                          "booked_by": None, "history": [{"status": st, "by": "seed", "role": "system", "at": now_iso(), "note": "Demo data"}],
                                          "created_at": now_iso(), "updated_at": now_iso()})
    await db.prescriptions.insert_one({"id": new_id(), "code": "RX-DEMO01", "doctor_id": doc_ids[0][0], "patient_id": p1, "patient_name": "Sarah Jones",
                                       "appointment_id": None, "diagnosis": "Stage 1 hypertension",
                                       "medicines": [{"name": "Amlodipine", "dosage": "5 mg", "frequency": "Once daily", "duration": "30 days", "instructions": "After breakfast"}],
                                       "notes": "Reduce salt intake, walk 30 min daily.", "date": (today - timedelta(days=20)).isoformat(), "created_at": now_iso()})
    await db.clinical_notes.insert_one({"id": new_id(), "doctor_id": doc_ids[0][0], "patient_id": p1, "appointment_id": None,
                                        "note": "BP 142/90. ECG normal sinus rhythm. Started on Amlodipine.", "observations": "No chest pain at rest.",
                                        "visible_to_patient": True, "created_at": now_iso(), "updated_at": now_iso()})
    await db.reports.insert_one({"id": new_id(), "patient_id": p1, "doctor_id": doc_ids[0][0], "title": "Lipid Profile", "report_type": "Lab",
                                 "observations": "LDL slightly elevated (142 mg/dL).", "file": None, "uploaded_by": doc_ids[0][2], "is_deleted": False, "created_at": now_iso()})
    await db.emergencies.insert_one({"id": new_id(), "code": short_code("ER"), "name": "Arjun Mehta", "phone": "9000000002", "description": "Sudden shortness of breath",
                                     "priority": "high", "location": "Home", "emergency_contact_name": "Neha Mehta", "emergency_contact_phone": "9000000008",
                                     "sos": False, "patient_id": p2, "status": "acknowledged", "assigned_department_id": dep_ids["Emergency"], "assigned_doctor_id": None,
                                     "submitted_by": None, "submitted_role": "public",
                                     "history": [{"status": "acknowledged", "by": "seed", "at": now_iso(), "note": "Demo data"}], "created_at": now_iso(), "updated_at": now_iso()})
