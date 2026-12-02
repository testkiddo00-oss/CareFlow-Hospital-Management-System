import re
from datetime import timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from core import (db, new_id, now_iso, short_code, get_current_user, require, check_perm, doctor_of, patient_of,
                  notify, notify_roles, audit, get_settings, hospital_now, rate_limit)
from scheduling import appointment_dt

router = APIRouter(prefix="/api")
PRIORITIES = "^(critical|high|moderate|low)$"
STATUSES = ("new", "acknowledged", "in_progress", "resolved", "closed")


class EmergencyIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    phone: str = Field(min_length=6, max_length=20)
    description: str = Field(min_length=3, max_length=1000)
    priority: str = Field("high", pattern=PRIORITIES)
    location: str = ""
    emergency_contact_name: str = ""
    emergency_contact_phone: str = ""
    sos: bool = False
    patient_id: Optional[str] = None


class EmergencyPatch(BaseModel):
    status: Optional[str] = None
    priority: Optional[str] = Field(None, pattern=PRIORITIES)
    assigned_department_id: Optional[str] = None
    assigned_doctor_id: Optional[str] = None
    note: str = ""


async def create_case(body: EmergencyIn, user: Optional[dict], patient_id: Optional[str]):
    case = {"id": new_id(), "code": short_code("ER"), **body.model_dump(exclude={"patient_id"}), "patient_id": patient_id, "status": "new",
            "assigned_department_id": None, "assigned_doctor_id": None, "submitted_by": user["id"] if user else None,
            "submitted_role": user["role"] if user else "public",
            "history": [{"status": "new", "by": user["name"] if user else body.name, "at": now_iso(), "note": "SOS alert" if body.sos else "Request submitted"}],
            "created_at": now_iso(), "updated_at": now_iso()}
    await db.emergencies.insert_one(case)
    case.pop("_id", None)
    if (await get_settings())["notify_staff_on_emergency"]:
        await notify_roles(["admin", "receptionist"], f"{'SOS' if body.sos else 'Emergency'} · {body.priority.upper()}",
                           f"{body.name}: {body.description[:120]}", "emergency", "/emergencies")
    await audit(user, "create_emergency", "emergency", case["id"], body.priority)
    return case


@router.post("/public/emergency")
async def public_emergency(body: EmergencyIn, request: Request):
    rate_limit(request, "sos", 5, 600)
    case = await create_case(body, None, None)
    return {"code": case["code"], "status": case["status"], "created_at": case["created_at"]}


@router.post("/emergencies")
async def staff_emergency(body: EmergencyIn, user=Depends(get_current_user)):
    pid = body.patient_id
    if user["role"] == "patient":
        pid = (await patient_of(user))["id"]
    elif user["role"] == "receptionist":
        check_perm(user, "emergency")
    return await create_case(body, user, pid)


@router.get("/emergencies/mine")
async def my_emergencies(user=Depends(require("patient"))):
    return await db.emergencies.find({"submitted_by": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)


@router.get("/emergencies")
async def list_emergencies(status: Optional[str] = None, priority: Optional[str] = None, user=Depends(require("admin", "receptionist", "doctor"))):
    filt = {}
    if user["role"] == "receptionist":
        check_perm(user, "emergency")
    if user["role"] == "doctor":
        d = await doctor_of(user)
        filt["$or"] = [{"assigned_doctor_id": d["id"]}, {"assigned_department_id": d.get("department_id")}]
    if status:
        filt["status"] = {"$in": status.split(",")}
    if priority:
        filt["priority"] = priority
    cases = await db.emergencies.find(filt, {"_id": 0}).sort("created_at", -1).to_list(500)
    depts = {d["id"]: d["name"] for d in await db.departments.find({}, {"_id": 0}).to_list(500)}
    docs = {d["id"]: d["name"] for d in await db.doctors.find({}, {"_id": 0, "id": 1, "name": 1}).to_list(1000)}
    rank = {"critical": 0, "high": 1, "moderate": 2, "low": 3}
    for c in cases:
        c["department_name"] = depts.get(c.get("assigned_department_id"), "")
        c["doctor_name"] = docs.get(c.get("assigned_doctor_id"), "")
    cases.sort(key=lambda c: (c["status"] in ("resolved", "closed"), rank.get(c["priority"], 9)))
    return cases


@router.patch("/emergencies/{eid}")
async def patch_emergency(eid: str, body: EmergencyPatch, user=Depends(require("admin", "receptionist", "doctor"))):
    case = await db.emergencies.find_one({"id": eid}, {"_id": 0})
    if not case:
        raise HTTPException(404, "Case not found")
    if user["role"] == "receptionist":
        check_perm(user, "emergency")
    if user["role"] == "doctor":
        d = await doctor_of(user)
        if case.get("assigned_doctor_id") != d["id"] and case.get("assigned_department_id") != d.get("department_id"):
            raise HTTPException(403, "This case is not assigned to you")
        if body.assigned_department_id or body.assigned_doctor_id:
            raise HTTPException(403, "Doctors cannot reassign cases")
    if body.status and body.status not in STATUSES:
        raise HTTPException(400, "Invalid status")
    upd = {k: v for k, v in body.model_dump(exclude={"note"}).items() if v is not None}
    hist = {"status": upd.get("status", case["status"]), "by": user["name"], "at": now_iso(), "note": body.note or ", ".join(f"{k} updated" for k in upd)}
    await db.emergencies.update_one({"id": eid}, {"$set": {**upd, "updated_at": now_iso()}, "$push": {"history": hist}})
    if body.assigned_doctor_id:
        doc = await db.doctors.find_one({"id": body.assigned_doctor_id}, {"_id": 0})
        if doc:
            await notify([doc["user_id"]], "Emergency case assigned", f"{case['code']} · {case['priority'].upper()} · {case['name']}", "emergency", "/doctor/emergencies")
    await notify([case.get("submitted_by")], "Emergency case update", f"Your case {case['code']} is now {hist['status'].replace('_', ' ')}.", "emergency")
    await audit(user, "update_emergency", "emergency", eid, hist["note"])
    return {"ok": True}


@router.post("/emergencies/{eid}/register-patient")
async def register_from_case(eid: str, user=Depends(require("admin", "receptionist"))):
    if user["role"] == "receptionist":
        check_perm(user, "register_patient")
    case = await db.emergencies.find_one({"id": eid}, {"_id": 0})
    if not case:
        raise HTTPException(404, "Case not found")
    if case.get("patient_id"):
        return {"patient_id": case["patient_id"], "existing": True}
    existing = await db.patients.find_one({"phone": case["phone"], "name": {"$regex": f"^{re.escape(case['name'])}$", "$options": "i"}}, {"_id": 0})
    pid = existing["id"] if existing else new_id()
    if not existing:
        await db.patients.insert_one({"id": pid, "user_id": None, "name": case["name"], "phone": case["phone"], "email": None, "dob": None, "gender": None,
                                      "address": case.get("location", ""), "blood_group": None, "allergies": "", "medical_history": "",
                                      "emergency_contact": {"name": case.get("emergency_contact_name", ""), "phone": case.get("emergency_contact_phone", ""), "relation": ""},
                                      "source": "emergency", "created_by": user["id"], "created_at": now_iso(), "updated_at": now_iso()})
    await db.emergencies.update_one({"id": eid}, {"$set": {"patient_id": pid}, "$push": {"history": {"status": case["status"], "by": user["name"], "at": now_iso(), "note": "Patient registered"}}})
    await audit(user, "register_emergency_patient", "emergency", eid)
    return {"patient_id": pid, "existing": bool(existing)}


# ---------- Notifications ----------
async def ensure_reminders(user: dict):
    if user["role"] != "patient" or not (await get_settings())["reminders_enabled"]:
        return
    p = await db.patients.find_one({"user_id": user["id"]}, {"_id": 0, "id": 1})
    if not p:
        return
    now = await hospital_now()
    appts = await db.appointments.find({"patient_id": p["id"], "status": {"$in": ["pending", "confirmed"]}, "reminder_sent": {"$ne": True},
                                        "date": {"$gte": now.date().isoformat(), "$lte": (now.date() + timedelta(days=1)).isoformat()}}, {"_id": 0}).to_list(20)
    for a in appts:
        if timedelta(0) < (await appointment_dt(a)) - now <= timedelta(hours=24):
            await db.appointments.update_one({"id": a["id"]}, {"$set": {"reminder_sent": True}})
            await notify([user["id"]], "Appointment reminder", f"Reminder: {a['code']} on {a['date']} at {a['start_time']}.", "reminder", "/patient/appointments")


@router.get("/notifications")
async def list_notifications(user=Depends(get_current_user)):
    await ensure_reminders(user)
    items = await db.notifications.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).limit(100).to_list(100)
    return {"items": items, "unread": await db.notifications.count_documents({"user_id": user["id"], "read": False})}


@router.post("/notifications/read-all")
async def read_all(user=Depends(get_current_user)):
    await db.notifications.update_many({"user_id": user["id"], "read": False}, {"$set": {"read": True}})
    return {"ok": True}


@router.post("/notifications/{nid}/read")
async def read_one(nid: str, user=Depends(get_current_user)):
    await db.notifications.update_one({"id": nid, "user_id": user["id"]}, {"$set": {"read": True}})
    return {"ok": True}
