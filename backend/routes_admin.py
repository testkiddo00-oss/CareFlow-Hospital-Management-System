import re
from collections import Counter, defaultdict
from datetime import timedelta, date as Date
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field

from core import (db, new_id, now_iso, hash_password, public_user, require, get_current_user, doctor_of, patient_of,
                  notify, notify_roles, audit, get_settings, hospital_now, RECEPTION_PERMS, ACTIVE_STATUSES)
from scheduling import DEFAULT_SCHEDULE, compute_slots

router = APIRouter(prefix="/api")


class UserCreateIn(BaseModel):
    role: str = Field(pattern="^(doctor|receptionist|admin)$")
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str = ""
    permissions: List[str] = []
    department_id: Optional[str] = None
    specialization: str = ""
    qualifications: str = ""
    experience_years: int = 0
    fee: int = 0
    bio: str = ""
    photo_url: str = ""


class UserPatchIn(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    active: Optional[bool] = None
    permissions: Optional[List[str]] = None


class DoctorPatchIn(BaseModel):
    name: Optional[str] = None
    department_id: Optional[str] = None
    specialization: Optional[str] = None
    qualifications: Optional[str] = None
    experience_years: Optional[int] = None
    fee: Optional[int] = None
    bio: Optional[str] = None
    photo_url: Optional[str] = None
    verification: Optional[str] = Field(None, pattern="^(pending|verified|rejected)$")
    active: Optional[bool] = None


class DeptIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    description: str = ""
    location: str = ""
    head_doctor_id: Optional[str] = None


class SettingsIn(BaseModel):
    hospital_name: str
    address: str
    email: str
    phone: str
    emergency_phone: str
    opening_hours: str
    cancel_cutoff_hours: int = Field(ge=0, le=72)
    auto_confirm: bool
    max_advance_days: int = Field(ge=1, le=365)
    reminders_enabled: bool
    notify_admin_on_registration: bool
    notify_staff_on_emergency: bool


@router.get("/admin/users")
async def list_users(role: Optional[str] = None, q: Optional[str] = None, user=Depends(require("admin"))):
    filt = {"role": role} if role else {}
    if q:
        filt["$or"] = [{"name": {"$regex": re.escape(q.strip()[:60]), "$options": "i"}}, {"email": {"$regex": re.escape(q.strip()[:60]), "$options": "i"}}]
    users = await db.users.find(filt, {"_id": 0, "password_hash": 0}).sort("created_at", -1).to_list(1000)
    return [public_user(u) for u in users]


@router.post("/admin/users")
async def create_user(body: UserCreateIn, user=Depends(require("admin"))):
    email = body.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Email already in use")
    perms = [p for p in body.permissions if p in RECEPTION_PERMS] if body.role == "receptionist" else []
    uid = new_id()
    u = {"id": uid, "email": email, "password_hash": hash_password(body.password), "name": body.name.strip(), "role": body.role,
         "phone": body.phone, "active": True, "permissions": perms, "created_at": now_iso()}
    await db.users.insert_one(u)
    if body.role == "doctor":
        did = new_id()
        await db.doctors.insert_one({"id": did, "user_id": uid, "name": u["name"], "department_id": body.department_id, "specialization": body.specialization,
                                     "qualifications": body.qualifications, "experience_years": body.experience_years, "fee": body.fee, "bio": body.bio,
                                     "photo_url": body.photo_url, "languages": "English", "verification": "pending", "active": True, "created_at": now_iso()})
        await db.schedules.insert_one({"doctor_id": did, **DEFAULT_SCHEDULE, "updated_at": now_iso()})
        await notify_roles(["admin"], "Doctor verification request", f"{u['name']} ({body.specialization}) is awaiting verification.", "verification", "/admin/doctors")
    await audit(user, "create_user", "user", uid, body.role)
    return public_user(u)


@router.patch("/admin/users/{uid}")
async def patch_user(uid: str, body: UserPatchIn, user=Depends(require("admin"))):
    target = await db.users.find_one({"id": uid}, {"_id": 0})
    if not target:
        raise HTTPException(404, "User not found")
    if uid == user["id"] and body.active is False:
        raise HTTPException(400, "You cannot deactivate your own account")
    upd = {k: v for k, v in body.model_dump().items() if v is not None}
    if "permissions" in upd:
        upd["permissions"] = [p for p in upd["permissions"] if p in RECEPTION_PERMS]
    await db.users.update_one({"id": uid}, {"$set": upd})
    if target["role"] == "doctor" and ("active" in upd or "name" in upd):
        await db.doctors.update_one({"user_id": uid}, {"$set": {k: upd[k] for k in ("active", "name") if k in upd}})
    await audit(user, "update_user", "user", uid, ",".join(upd.keys()))
    return {"ok": True}


@router.get("/admin/doctors")
async def admin_doctors(user=Depends(require("admin", "receptionist"))):
    docs = await db.doctors.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    users = {u["id"]: u for u in await db.users.find({"role": "doctor"}, {"_id": 0, "id": 1, "email": 1, "phone": 1}).to_list(1000)}
    depts = {d["id"]: d["name"] for d in await db.departments.find({}, {"_id": 0}).to_list(500)}
    stats = defaultdict(Counter)
    for a in await db.appointments.find({}, {"_id": 0, "doctor_id": 1, "status": 1}).to_list(20000):
        stats[a["doctor_id"]][a["status"]] += 1
    scheds = {s["doctor_id"]: s for s in await db.schedules.find({}, {"_id": 0}).to_list(1000)}
    out = []
    for d in docs:
        st = stats[d["id"]]
        row = {**d, "email": users.get(d["user_id"], {}).get("email"), "department_name": depts.get(d.get("department_id"), ""),
               "schedule": scheds.get(d["id"]), "stats": {"total": sum(st.values()), **st}}
        if user["role"] == "receptionist":
            row = {k: row[k] for k in ("id", "name", "specialization", "department_id", "department_name", "verification", "active", "schedule", "photo_url")}
        out.append(row)
    return out


@router.patch("/admin/doctors/{did}")
async def patch_doctor(did: str, body: DoctorPatchIn, user=Depends(require("admin"))):
    d = await db.doctors.find_one({"id": did}, {"_id": 0})
    if not d:
        raise HTTPException(404, "Doctor not found")
    upd = {k: v for k, v in body.model_dump().items() if v is not None}
    await db.doctors.update_one({"id": did}, {"$set": {**upd, "updated_at": now_iso()}})
    if "active" in upd or "name" in upd:
        await db.users.update_one({"id": d["user_id"]}, {"$set": {k: upd[k] for k in ("active", "name") if k in upd}})
    if "verification" in upd and upd["verification"] != d.get("verification"):
        await notify([d["user_id"]], f"Account {upd['verification']}", f"Your doctor profile is now {upd['verification']}.", "verification", "/doctor")
    await audit(user, "update_doctor", "doctor", did, ",".join(upd.keys()))
    return {"ok": True}


@router.post("/admin/departments")
async def add_dept(body: DeptIn, user=Depends(require("admin"))):
    if await db.departments.find_one({"name": {"$regex": f"^{re.escape(body.name.strip())}$", "$options": "i"}}):
        raise HTTPException(400, "Department already exists")
    dep = {"id": new_id(), **body.model_dump(), "created_at": now_iso()}
    await db.departments.insert_one(dep)
    dep.pop("_id", None)
    await audit(user, "create_department", "department", dep["id"], body.name)
    return dep


@router.put("/admin/departments/{dep_id}")
async def edit_dept(dep_id: str, body: DeptIn, user=Depends(require("admin"))):
    r = await db.departments.update_one({"id": dep_id}, {"$set": body.model_dump()})
    if not r.matched_count:
        raise HTTPException(404, "Department not found")
    await audit(user, "update_department", "department", dep_id)
    return {"ok": True}


@router.delete("/admin/departments/{dep_id}")
async def del_dept(dep_id: str, user=Depends(require("admin"))):
    if await db.doctors.count_documents({"department_id": dep_id}):
        raise HTTPException(400, "Reassign this department's doctors before removing it")
    await db.departments.delete_one({"id": dep_id})
    await audit(user, "delete_department", "department", dep_id)
    return {"ok": True}


@router.get("/admin/settings")
async def read_settings(user=Depends(require("admin"))):
    return await get_settings()


@router.put("/admin/settings")
async def write_settings(body: SettingsIn, user=Depends(require("admin"))):
    await db.settings.update_one({"key": "hospital"}, {"$set": body.model_dump()}, upsert=True)
    await audit(user, "update_settings", "settings", "hospital")
    return await get_settings()


@router.get("/admin/audit-logs")
async def audit_logs(role: Optional[str] = None, user=Depends(require("admin"))):
    filt = {"role": role} if role else {}
    return await db.audit_logs.find(filt, {"_id": 0}).sort("created_at", -1).limit(200).to_list(200)


@router.get("/stats/overview")
async def overview(user=Depends(get_current_user)):
    today = (await hospital_now()).date().isoformat()
    A = db.appointments
    r = user["role"]
    if r == "admin":
        return {"patients": await db.patients.count_documents({}), "doctors": await db.doctors.count_documents({"active": True}),
                "appointments": await A.count_documents({}), "today": await A.count_documents({"date": today}),
                "pending": await A.count_documents({"status": "pending"}), "completed": await A.count_documents({"status": "completed"}),
                "cancelled": await A.count_documents({"status": "cancelled"}),
                "emergencies_open": await db.emergencies.count_documents({"status": {"$nin": ["resolved", "closed"]}}),
                "verification_pending": await db.doctors.count_documents({"verification": "pending"})}
    if r == "doctor":
        d = await doctor_of(user)
        q = {"doctor_id": d["id"]}
        return {"today": await A.count_documents({**q, "date": today, "status": {"$nin": ["cancelled", "rejected"]}}),
                "upcoming": await A.count_documents({**q, "date": {"$gte": today}, "status": {"$in": ACTIVE_STATUSES}}),
                "patients": len(await A.distinct("patient_id", q)), "completed": await A.count_documents({**q, "status": "completed"}),
                "pending": await A.count_documents({**q, "status": "pending"}),
                "waiting": await A.count_documents({**q, "date": today, "status": "checked_in"})}
    if r == "receptionist":
        doctors = await db.doctors.find({"verification": "verified", "active": True}, {"_id": 0, "id": 1}).to_list(500)
        avail = 0
        for d in doctors:
            if await compute_slots(d["id"], today):
                avail += 1
        return {"today": await A.count_documents({"date": today, "status": {"$nin": ["cancelled", "rejected"]}}),
                "waiting": await A.count_documents({"date": today, "status": {"$in": ["pending", "confirmed"]}}),
                "checked_in": await A.count_documents({"date": today, "status": "checked_in"}),
                "walk_ins": await A.count_documents({"date": today, "source": "walk_in"}),
                "available_doctors": avail, "cancelled": await A.count_documents({"date": today, "status": "cancelled"}),
                "emergencies_open": await db.emergencies.count_documents({"status": {"$nin": ["resolved", "closed"]}})}
    p = await patient_of(user)
    return {"upcoming": await A.count_documents({"patient_id": p["id"], "date": {"$gte": today}, "status": {"$in": ACTIVE_STATUSES}}),
            "prescriptions": await db.prescriptions.count_documents({"patient_id": p["id"]}),
            "reports": await db.reports.count_documents({"patient_id": p["id"], "is_deleted": False}),
            "visits": await A.count_documents({"patient_id": p["id"], "status": "completed"})}


@router.get("/analytics")
async def analytics(user=Depends(require("admin", "doctor", "receptionist"))):
    now = (await hospital_now()).date()
    filt = {"date": {"$gte": (now - timedelta(days=200)).isoformat()}}
    if user["role"] == "doctor":
        filt["doctor_id"] = (await doctor_of(user))["id"]
    appts = await db.appointments.find(filt, {"_id": 0, "date": 1, "status": 1, "doctor_id": 1, "department_id": 1, "source": 1}).to_list(50000)
    daily = [{"label": (now - timedelta(days=i)).strftime("%d %b"), "key": (now - timedelta(days=i)).isoformat()} for i in range(13, -7, -1)]
    dc = Counter(a["date"] for a in appts)
    daily = [{"label": d["label"], "appointments": dc.get(d["key"], 0)} for d in daily]
    weekly = []
    for i in range(7, -1, -1):
        ws = now - timedelta(days=now.weekday() + 7 * i)
        we = ws + timedelta(days=6)
        weekly.append({"label": ws.strftime("%d %b"), "appointments": sum(1 for a in appts if ws.isoformat() <= a["date"] <= we.isoformat())})
    months = []
    for i in range(5, -1, -1):
        y, m = now.year, now.month - i
        while m <= 0:
            m += 12
            y -= 1
        months.append(f"{y}-{m:02d}")
    mc = Counter(a["date"][:7] for a in appts)
    mcan = Counter(a["date"][:7] for a in appts if a["status"] == "cancelled")
    monthly = [{"label": Date(int(k[:4]), int(k[5:]), 1).strftime("%b"), "appointments": mc.get(k, 0), "cancelled": mcan.get(k, 0)} for k in months]
    status = Counter(a["status"] for a in appts)
    total = len(appts) or 1
    out = {"daily": daily, "weekly": weekly, "monthly": monthly, "status": [{"name": k, "value": v} for k, v in status.items()],
           "cancellation_rate": round(100 * status.get("cancelled", 0) / total, 1), "total": len(appts),
           "sources": [{"name": k, "value": v} for k, v in Counter(a.get("source", "online") for a in appts).items()]}
    if user["role"] == "admin":
        names = {d["id"]: d["name"] for d in await db.doctors.find({}, {"_id": 0, "id": 1, "name": 1}).to_list(1000)}
        depts = {d["id"]: d["name"] for d in await db.departments.find({}, {"_id": 0}).to_list(500)}
        bydoc = defaultdict(Counter)
        bydep = defaultdict(Counter)
        for a in appts:
            bydoc[a["doctor_id"]][a["status"]] += 1
            bydep[a.get("department_id")][a["status"]] += 1
        out["by_doctor"] = [{"name": names.get(k, "?"), "total": sum(v.values()), "completed": v["completed"], "cancelled": v["cancelled"]} for k, v in bydoc.items()]
        out["by_department"] = [{"name": depts.get(k, "Unassigned"), "total": sum(v.values()), "completed": v["completed"],
                                 "cancelled": v["cancelled"]} for k, v in bydep.items()]
        regs = Counter(p["created_at"][:7] for p in await db.patients.find({}, {"_id": 0, "created_at": 1}).to_list(50000))
        out["registrations"] = [{"label": Date(int(k[:4]), int(k[5:]), 1).strftime("%b"), "patients": regs.get(k, 0)} for k in months]
    return out
