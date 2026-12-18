from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Request, Query
from pydantic import BaseModel, Field
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from core import (db, new_id, now_iso, short_code, get_current_user, require, check_perm, doctor_of, patient_of,
                  notify, notify_roles, audit, get_settings, hospital_now, ACTIVE_STATUSES, safe_regex)
from scheduling import compute_slots, assert_slot, appointment_dt, parse_date, t2m

router = APIRouter(prefix="/api")

PUBLIC_DOC_FIELDS = ("id", "name", "photo_url", "specialization", "qualifications", "experience_years", "department_id", "fee", "bio", "languages")


async def dept_map():
    return {d["id"]: d["name"] for d in await db.departments.find({}, {"_id": 0, "id": 1, "name": 1}).to_list(500)}


async def public_doctor_list(q=None, department_id=None, specialization=None, bookable_only=True):
    filt = {"verification": "verified", "active": True} if bookable_only else {}
    if department_id:
        filt["department_id"] = department_id
    if specialization:
        filt["specialization"] = {"$regex": safe_regex(specialization), "$options": "i"}
    if q:
        filt["$or"] = [{"name": {"$regex": safe_regex(q), "$options": "i"}}, {"specialization": {"$regex": safe_regex(q), "$options": "i"}}]
    docs = await db.doctors.find(filt, {"_id": 0}).sort("name", 1).to_list(500)
    dm = await dept_map()
    return [{**{k: d.get(k) for k in PUBLIC_DOC_FIELDS}, "department_name": dm.get(d.get("department_id"), "")} for d in docs]


@router.get("/public/settings")
async def public_settings():
    s = await get_settings()
    return {k: s[k] for k in ("hospital_name", "address", "email", "phone", "emergency_phone", "opening_hours", "cancel_cutoff_hours", "timezone")}


@router.get("/public/departments")
async def public_departments():
    depts = await db.departments.find({}, {"_id": 0}).sort("name", 1).to_list(500)
    for d in depts:
        d["doctor_count"] = await db.doctors.count_documents({"department_id": d["id"], "verification": "verified", "active": True})
    return depts


@router.get("/public/doctors")
async def public_doctors(q: Optional[str] = None, department_id: Optional[str] = None, specialization: Optional[str] = None,
                         date: Optional[str] = None, time: Optional[str] = None):
    docs = await public_doctor_list(q, department_id, specialization)
    if date:
        out = []
        for d in docs:
            slots = await compute_slots(d["id"], date)
            if time:
                slots = [s for s in slots if t2m(s["start"]) >= t2m(time)]
            if slots:
                out.append({**d, "available_slots": len(slots), "next_slot": slots[0]["start"]})
        return out
    return docs


@router.get("/public/doctors/{doctor_id}")
async def public_doctor(doctor_id: str):
    d = await db.doctors.find_one({"id": doctor_id, "verification": "verified", "active": True}, {"_id": 0})
    if not d:
        raise HTTPException(404, "Doctor not found")
    sched = await db.schedules.find_one({"doctor_id": doctor_id}, {"_id": 0})
    dm = await dept_map()
    return {**{k: d.get(k) for k in PUBLIC_DOC_FIELDS}, "department_name": dm.get(d.get("department_id"), ""),
            "working_days": (sched or {}).get("working_days", []), "start_time": (sched or {}).get("start_time"),
            "end_time": (sched or {}).get("end_time"), "slot_minutes": (sched or {}).get("slot_minutes")}


@router.get("/doctors/{doctor_id}/slots")
async def doctor_slots(doctor_id: str, date: str, exclude: Optional[str] = None):
    d = await db.doctors.find_one({"id": doctor_id, "verification": "verified", "active": True}, {"_id": 0, "id": 1})
    if not d:
        raise HTTPException(404, "Doctor is not available for booking")
    return {"date": date, "slots": await compute_slots(doctor_id, date, exclude)}


# ---------- Schedules ----------
TIME_PATTERN = r"^([01]\d|2[0-3]):[0-5]\d$"


class BreakIn(BaseModel):
    start: str = Field(pattern=TIME_PATTERN)
    end: str = Field(pattern=TIME_PATTERN)


class ScheduleIn(BaseModel):
    working_days: List[int]
    start_time: str = Field(pattern=TIME_PATTERN)
    end_time: str = Field(pattern=TIME_PATTERN)
    slot_minutes: int = Field(ge=10, le=120)
    breaks: List[BreakIn] = []


class ExceptionIn(BaseModel):
    date: str
    type: str = Field(pattern="^(holiday|block)$")
    start_time: Optional[str] = Field(None, pattern=TIME_PATTERN)
    end_time: Optional[str] = Field(None, pattern=TIME_PATTERN)
    reason: str = ""


async def resolve_sched_doctor(doctor_id: str, user: dict) -> dict:
    doc = await db.doctors.find_one({"id": doctor_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Doctor not found")
    if user["role"] == "doctor" and doc["user_id"] != user["id"]:
        raise HTTPException(403, "You can only manage your own schedule")
    return doc


@router.get("/schedules/{doctor_id}")
async def get_schedule(doctor_id: str, user=Depends(require("doctor", "admin"))):
    await resolve_sched_doctor(doctor_id, user)
    sched = await db.schedules.find_one({"doctor_id": doctor_id}, {"_id": 0}) or {}
    excs = await db.schedule_exceptions.find({"doctor_id": doctor_id}, {"_id": 0}).sort("date", 1).to_list(500)
    return {"schedule": sched, "exceptions": excs}


@router.put("/schedules/{doctor_id}")
async def put_schedule(doctor_id: str, body: ScheduleIn, user=Depends(require("doctor", "admin"))):
    doc = await resolve_sched_doctor(doctor_id, user)
    if t2m(body.start_time) >= t2m(body.end_time):
        raise HTTPException(400, "End time must be after start time")
    if any(d < 0 or d > 6 for d in body.working_days):
        raise HTTPException(400, "Invalid working day")
    for b in body.breaks:
        if t2m(b.start) >= t2m(b.end):
            raise HTTPException(400, "Break end must be after break start")
    data = {**body.model_dump(), "doctor_id": doctor_id, "updated_at": now_iso()}
    await db.schedules.update_one({"doctor_id": doctor_id}, {"$set": data}, upsert=True)
    await notify([doc["user_id"]], "Schedule updated", f"Working hours set to {body.start_time}–{body.end_time}.", "schedule", "/doctor/schedule")
    await audit(user, "update_schedule", "schedule", doctor_id)
    return data


@router.post("/schedules/{doctor_id}/exceptions")
async def add_exception(doctor_id: str, body: ExceptionIn, user=Depends(require("doctor", "admin"))):
    doc = await resolve_sched_doctor(doctor_id, user)
    parse_date(body.date)
    if body.type == "block" and (not body.start_time or not body.end_time or t2m(body.start_time) >= t2m(body.end_time)):
        raise HTTPException(400, "Blocked time needs a valid start and end time")
    exc = {"id": new_id(), "doctor_id": doctor_id, **body.model_dump(), "created_at": now_iso()}
    await db.schedule_exceptions.insert_one(exc)
    exc.pop("_id", None)
    q = {"doctor_id": doctor_id, "date": body.date, "status": {"$in": ACTIVE_STATUSES}}
    affected = await db.appointments.count_documents(q)
    await notify([doc["user_id"]], "Schedule change", f"{'Holiday' if body.type == 'holiday' else 'Blocked time'} added for {body.date}.", "schedule", "/doctor/schedule")
    await audit(user, "add_exception", "schedule", doctor_id, body.date)
    return {**exc, "affected_appointments": affected}


@router.delete("/schedules/{doctor_id}/exceptions/{exc_id}")
async def del_exception(doctor_id: str, exc_id: str, user=Depends(require("doctor", "admin"))):
    await resolve_sched_doctor(doctor_id, user)
    r = await db.schedule_exceptions.delete_one({"id": exc_id, "doctor_id": doctor_id})
    if not r.deleted_count:
        raise HTTPException(404, "Not found")
    return {"ok": True}


# ---------- Doctor self profile ----------
class DoctorSelfIn(BaseModel):
    bio: Optional[str] = None
    qualifications: Optional[str] = None
    photo_url: Optional[str] = None
    languages: Optional[str] = None
    phone: Optional[str] = None


@router.get("/doctor/me")
async def doctor_me(user=Depends(require("doctor"))):
    d = await doctor_of(user)
    dm = await dept_map()
    return {**d, "department_name": dm.get(d.get("department_id"), ""), "email": user["email"], "phone": user.get("phone")}


@router.put("/doctor/me")
async def doctor_me_update(body: DoctorSelfIn, user=Depends(require("doctor"))):
    d = await doctor_of(user)
    upd = {k: v for k, v in body.model_dump().items() if v is not None and k != "phone"}
    if upd:
        await db.doctors.update_one({"id": d["id"]}, {"$set": {**upd, "updated_at": now_iso()}})
    if body.phone is not None:
        await db.users.update_one({"id": user["id"]}, {"$set": {"phone": body.phone}})
    return {"ok": True}


# ---------- Appointments ----------
class BookIn(BaseModel):
    doctor_id: str
    date: str
    start_time: str
    reason: str = Field(min_length=3, max_length=500)
    patient_id: Optional[str] = None
    walk_in: bool = False


class CancelIn(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


class RescheduleIn(BaseModel):
    date: str
    start_time: str


class StatusIn(BaseModel):
    status: str
    note: str = ""


async def enrich(appts: list) -> list:
    pids = list({a["patient_id"] for a in appts})
    dids = list({a["doctor_id"] for a in appts})
    pats = {p["id"]: p for p in await db.patients.find({"id": {"$in": pids}}, {"_id": 0, "id": 1, "name": 1, "phone": 1, "user_id": 1}).to_list(5000)}
    docs = {d["id"]: d for d in await db.doctors.find({"id": {"$in": dids}}, {"_id": 0, "id": 1, "name": 1, "specialization": 1, "photo_url": 1, "user_id": 1}).to_list(5000)}
    dm = await dept_map()
    for a in appts:
        p, d = pats.get(a["patient_id"], {}), docs.get(a["doctor_id"], {})
        a.update({"patient_name": p.get("name", "Unknown"), "patient_phone": p.get("phone"), "doctor_name": d.get("name", "Unknown"),
                  "doctor_specialization": d.get("specialization"), "doctor_photo": d.get("photo_url"),
                  "department_name": dm.get(a.get("department_id"), "")})
    return appts


async def get_appt_for(appt_id: str, user: dict) -> dict:
    a = await db.appointments.find_one({"id": appt_id}, {"_id": 0})
    if not a:
        raise HTTPException(404, "Appointment not found")
    if user["role"] == "patient" and a["patient_id"] != (await patient_of(user))["id"]:
        raise HTTPException(403, "Not your appointment")
    if user["role"] == "doctor" and a["doctor_id"] != (await doctor_of(user))["id"]:
        raise HTTPException(403, "Not assigned to you")
    return a


async def parties(a: dict):
    p = await db.patients.find_one({"id": a["patient_id"]}, {"_id": 0, "user_id": 1, "name": 1})
    d = await db.doctors.find_one({"id": a["doctor_id"]}, {"_id": 0, "user_id": 1, "name": 1})
    return (p or {}), (d or {})


@router.post("/appointments")
async def book(body: BookIn, request: Request, user=Depends(require("patient", "receptionist", "admin"))):
    if user["role"] == "patient":
        patient = await patient_of(user)
        source = "online"
    else:
        if user["role"] == "receptionist":
            check_perm(user, "walk_in")
        if not body.patient_id:
            raise HTTPException(400, "Select a patient")
        patient = await db.patients.find_one({"id": body.patient_id}, {"_id": 0})
        if not patient:
            raise HTTPException(404, "Patient not found")
        source = "walk_in" if body.walk_in else "front_desk"
    doctor = await db.doctors.find_one({"id": body.doctor_id, "verification": "verified", "active": True}, {"_id": 0})
    if not doctor:
        raise HTTPException(400, "This doctor is not available for booking")
    slot = await assert_slot(body.doctor_id, body.date, body.start_time)
    settings = await get_settings()
    status = "confirmed" if (source != "online" or settings["auto_confirm"]) else "pending"
    seq = await db.counters.find_one_and_update({"_id": f"{body.doctor_id}:{body.date}"}, {"$inc": {"seq": 1}}, upsert=True, return_document=ReturnDocument.AFTER)
    appt = {"id": new_id(), "code": short_code("CF"), "patient_id": patient["id"], "doctor_id": doctor["id"], "department_id": doctor.get("department_id"),
            "date": body.date, "start_time": slot["start"], "end_time": slot["end"], "reason": body.reason.strip(), "status": status,
            "source": source, "slot_active": True, "queue_number": f"Q-{seq['seq']:02d}", "cancel_reason": None,
            "booked_by": user["id"], "history": [{"status": status, "by": user["name"], "role": user["role"], "at": now_iso(), "note": "Booked"}],
            "created_at": now_iso(), "updated_at": now_iso()}
    try:
        await db.appointments.insert_one(appt)
    except DuplicateKeyError:
        raise HTTPException(409, "Sorry, this slot was just booked by someone else. Please pick another.")
    appt.pop("_id", None)
    when = f"{body.date} at {slot['start']}"
    await notify([patient.get("user_id")], "Appointment booked", f"Your appointment {appt['code']} with {doctor['name']} on {when} is {status}.", "appointment", "/patient/appointments")
    await notify([doctor["user_id"]], "New appointment request" if status == "pending" else "New patient assigned",
                 f"{patient['name']} booked {when}.", "appointment", "/doctor/appointments")
    if source == "walk_in":
        await notify_roles(["receptionist"], "Walk-in registered", f"{patient['name']} → {doctor['name']} ({appt['queue_number']}) {when}.", "walk_in", "/reception/queue")
    else:
        await notify_roles(["receptionist"], "New appointment", f"{patient['name']} with {doctor['name']} on {when}.", "appointment", "/reception/appointments")
    await audit(user, "book", "appointment", appt["id"], appt["code"])
    return (await enrich([appt]))[0]


@router.get("/appointments")
async def list_appts(status: Optional[str] = None, doctor_id: Optional[str] = None, department_id: Optional[str] = None,
                     date_from: Optional[str] = None, date_to: Optional[str] = None, patient_id: Optional[str] = None,
                     q: Optional[str] = None, scope: Optional[str] = None, limit: int = Query(300, le=1000), user=Depends(get_current_user)):
    filt = {}
    if user["role"] == "patient":
        filt["patient_id"] = (await patient_of(user))["id"]
    elif user["role"] == "doctor":
        filt["doctor_id"] = (await doctor_of(user))["id"]
        if patient_id:
            filt["patient_id"] = patient_id
    else:
        if doctor_id:
            filt["doctor_id"] = doctor_id
        if patient_id:
            filt["patient_id"] = patient_id
    if status:
        filt["status"] = {"$in": status.split(",")}
    if department_id:
        filt["department_id"] = department_id
    today = (await hospital_now()).date().isoformat()
    if scope == "upcoming":
        filt["date"] = {"$gte": today}
        filt.setdefault("status", {"$in": ACTIVE_STATUSES})
    elif scope == "past":
        filt["date"] = {"$lt": today}
    if date_from or date_to:
        filt["date"] = {**({"$gte": date_from} if date_from else {}), **({"$lte": date_to} if date_to else {})}
    sort_dir = 1 if scope == "upcoming" else -1
    appts = await db.appointments.find(filt, {"_id": 0}).sort([("date", sort_dir), ("start_time", sort_dir)]).limit(limit).to_list(limit)
    appts = await enrich(appts)
    if q:
        ql = q.lower()
        appts = [a for a in appts if ql in a["patient_name"].lower() or ql in a["doctor_name"].lower() or ql in a["code"].lower()]
    return appts


@router.get("/appointments/{appt_id}")
async def get_appt(appt_id: str, user=Depends(get_current_user)):
    a = await get_appt_for(appt_id, user)
    return (await enrich([a]))[0]


@router.post("/appointments/{appt_id}/cancel")
async def cancel(appt_id: str, body: CancelIn, user=Depends(require("patient", "receptionist", "admin", "doctor"))):
    a = await get_appt_for(appt_id, user)
    if a["status"] not in ("pending", "confirmed"):
        raise HTTPException(400, f"An appointment that is {a['status']} cannot be cancelled")
    if user["role"] == "receptionist":
        check_perm(user, "cancel")
    if user["role"] == "patient":
        cutoff = (await get_settings())["cancel_cutoff_hours"]
        hours_left = ((await appointment_dt(a)) - (await hospital_now())).total_seconds() / 3600
        if hours_left < cutoff:
            raise HTTPException(400, f"Appointments can only be cancelled online at least {cutoff} hours before. Please call the hospital.")
    hist = {"status": "cancelled", "by": user["name"], "role": user["role"], "at": now_iso(), "note": body.reason}
    await db.appointments.update_one({"id": appt_id}, {"$set": {"status": "cancelled", "slot_active": False, "cancel_reason": body.reason,
                                                              "cancelled_by": user["role"], "updated_at": now_iso()}, "$push": {"history": hist}})
    p, d = await parties(a)
    msg = f"Appointment {a['code']} on {a['date']} {a['start_time']} was cancelled. Reason: {body.reason}"
    await notify([p.get("user_id"), d.get("user_id")], "Appointment cancelled", msg, "cancellation")
    await audit(user, "cancel", "appointment", appt_id, body.reason)
    return {"ok": True}


@router.post("/appointments/{appt_id}/reschedule")
async def reschedule(appt_id: str, body: RescheduleIn, user=Depends(require("doctor", "receptionist", "admin"))):
    a = await get_appt_for(appt_id, user)
    if a["status"] not in ("pending", "confirmed"):
        raise HTTPException(400, "Only pending or confirmed appointments can be rescheduled")
    if user["role"] == "receptionist":
        check_perm(user, "reschedule")
    slot = await assert_slot(a["doctor_id"], body.date, body.start_time, appt_id)
    hist = {"status": a["status"], "by": user["name"], "role": user["role"], "at": now_iso(), "note": f"Rescheduled from {a['date']} {a['start_time']} to {body.date} {slot['start']}"}
    try:
        await db.appointments.update_one({"id": appt_id}, {"$set": {"date": body.date, "start_time": slot["start"], "end_time": slot["end"], "updated_at": now_iso()}, "$push": {"history": hist}})
    except DuplicateKeyError:
        raise HTTPException(409, "That slot was just taken. Please pick another.")
    p, d = await parties(a)
    await notify([p.get("user_id"), d.get("user_id")], "Appointment rescheduled", f"{a['code']} moved to {body.date} at {slot['start']}.", "reschedule")
    await audit(user, "reschedule", "appointment", appt_id, hist["note"])
    return {"ok": True}


TRANSITIONS = {
    "confirmed": ({"pending"}, {"doctor", "admin", "receptionist"}, None),
    "rejected": ({"pending"}, {"doctor", "admin"}, None),
    "checked_in": ({"confirmed"}, {"receptionist", "admin"}, "check_in"),
    "completed": ({"confirmed", "checked_in"}, {"doctor", "admin"}, None),
    "no_show": ({"confirmed"}, {"doctor", "admin", "receptionist"}, "check_in"),
}


@router.post("/appointments/{appt_id}/status")
async def set_status(appt_id: str, body: StatusIn, user=Depends(require("doctor", "receptionist", "admin"))):
    if body.status not in TRANSITIONS:
        raise HTTPException(400, "Invalid status")
    a = await get_appt_for(appt_id, user)
    frm, roles, perm = TRANSITIONS[body.status]
    if user["role"] not in roles:
        raise HTTPException(403, "You cannot set this status")
    if perm:
        check_perm(user, perm)
    if a["status"] not in frm:
        raise HTTPException(400, f"Cannot change from {a['status']} to {body.status}")
    upd = {"status": body.status, "updated_at": now_iso()}
    if body.status == "rejected":
        upd["slot_active"] = False
    if body.status == "checked_in":
        upd["checked_in_at"] = now_iso()
    hist = {"status": body.status, "by": user["name"], "role": user["role"], "at": now_iso(), "note": body.note}
    await db.appointments.update_one({"id": appt_id}, {"$set": upd, "$push": {"history": hist}})
    p, d = await parties(a)
    labels = {"confirmed": "confirmed", "rejected": "declined", "checked_in": "checked in", "completed": "completed", "no_show": "marked as no-show"}
    await notify([p.get("user_id")], f"Appointment {labels[body.status]}", f"{a['code']} with {d.get('name')} on {a['date']} {a['start_time']} was {labels[body.status]}.", "appointment", "/patient/appointments")
    if body.status == "checked_in":
        await notify([d.get("user_id")], "Patient checked in", f"{p.get('name')} is waiting ({a['queue_number']}).", "check_in", "/doctor/appointments")
        await notify_roles(["receptionist"], "Patient check-in", f"{p.get('name')} checked in for {d.get('name')}.", "check_in", "/reception/queue")
    await audit(user, f"status_{body.status}", "appointment", appt_id)
    return {"ok": True}


@router.get("/reception/queue")
async def queue(date: Optional[str] = None, doctor_id: Optional[str] = None, user=Depends(require("receptionist", "admin"))):
    d = date or (await hospital_now()).date().isoformat()
    filt = {"date": d, "status": {"$in": ["pending", "confirmed", "checked_in", "completed", "no_show"]}}
    if doctor_id:
        filt["doctor_id"] = doctor_id
    appts = await db.appointments.find(filt, {"_id": 0, "reason": 0}).sort([("start_time", 1)]).to_list(1000)
    return await enrich(appts)
