import os
import re
import time
import uuid
import secrets
import logging
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

logger = logging.getLogger("careflow")

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]

JWT_ALGORITHM = "HS256"
ROLES = ("admin", "doctor", "patient", "receptionist")
RECEPTION_PERMS = ["walk_in", "register_patient", "check_in", "cancel", "reschedule", "emergency"]
ACTIVE_STATUSES = ["pending", "confirmed", "checked_in"]

INDEXES = {
    "users": [IndexModel([("email", ASCENDING)], name="email", unique=True), IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("role", ASCENDING)], name="role")],
    "patients": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("user_id", ASCENDING)], name="user_id"), IndexModel([("name", ASCENDING)], name="name"), IndexModel([("phone", ASCENDING)], name="phone")],
    "doctors": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("user_id", ASCENDING)], name="user_id", unique=True), IndexModel([("department_id", ASCENDING)], name="dept")],
    "departments": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("name", ASCENDING)], name="name", unique=True)],
    "schedules": [IndexModel([("doctor_id", ASCENDING)], name="doctor_id", unique=True)],
    "schedule_exceptions": [IndexModel([("doctor_id", ASCENDING), ("date", ASCENDING)], name="doc_date")],
    "appointments": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("code", ASCENDING)], name="code", unique=True),
        IndexModel([("doctor_id", ASCENDING), ("date", ASCENDING), ("start_time", ASCENDING)], name="slot_lock", unique=True, partialFilterExpression={"slot_active": True}),
        IndexModel([("patient_id", ASCENDING), ("date", DESCENDING)], name="patient_date"),
        IndexModel([("doctor_id", ASCENDING), ("patient_id", ASCENDING)], name="doctor_patient"),
        IndexModel([("date", ASCENDING), ("status", ASCENDING)], name="date_status"),
    ],
    "clinical_notes": [IndexModel([("patient_id", ASCENDING), ("created_at", DESCENDING)], name="patient")],
    "prescriptions": [IndexModel([("patient_id", ASCENDING), ("created_at", DESCENDING)], name="patient"), IndexModel([("doctor_id", ASCENDING)], name="doctor")],
    "reports": [IndexModel([("patient_id", ASCENDING), ("created_at", DESCENDING)], name="patient")],
    "emergencies": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("status", ASCENDING), ("created_at", DESCENDING)], name="status")],
    "notifications": [IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user")],
    "audit_logs": [IndexModel([("created_at", DESCENDING)], name="created")],
    "login_attempts": [IndexModel([("identifier", ASCENDING)], name="identifier")],
    "password_reset_tokens": [IndexModel([("expires_at", ASCENDING)], name="ttl", expireAfterSeconds=0), IndexModel([("token", ASCENDING)], name="token")],
}


async def ensure_indexes():
    for coll, models in INDEXES.items():
        for m in models:
            try:
                await db[coll].create_indexes([m])
            except Exception as exc:
                logger.error("index %s.%s: %s", coll, m.document["name"], exc)


def new_id() -> str:
    return str(uuid.uuid4())


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def short_code(prefix: str) -> str:
    return f"{prefix}-{secrets.token_hex(3).upper()}"


def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()


def verify_password(p: str, h: str) -> bool:
    return bcrypt.checkpw(p.encode(), h.encode())


def safe_regex(s: str) -> str:
    return re.escape(s.strip()[:60])


def client_ip(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[-1].strip()
    return request.client.host if request.client else "?"


def make_token(user_id: str, kind: str, tv: int = 0) -> str:
    ttl = timedelta(minutes=30) if kind == "access" else timedelta(days=7)
    payload = {"sub": user_id, "type": kind, "tv": tv, "exp": datetime.now(timezone.utc) + ttl}
    return jwt.encode(payload, os.environ["JWT_SECRET"], algorithm=JWT_ALGORITHM)


def decode_token(token: str, kind: str) -> tuple:
    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Session expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid session")
    if payload.get("type") != kind:
        raise HTTPException(401, "Invalid token type")
    return payload["sub"], payload.get("tv", 0)


def public_user(u: dict) -> dict:
    return {k: u.get(k) for k in ("id", "email", "name", "role", "phone", "active", "permissions", "created_at", "photo_url")}


async def revoke_sessions(user_id: str) -> int:
    u = await db.users.find_one_and_update({"id": user_id}, {"$inc": {"token_version": 1}}, projection={"token_version": 1}, return_document=True)
    return (u or {}).get("token_version", 0)


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    auth = request.headers.get("Authorization", "")
    if not token and auth.startswith("Bearer "):
        token = auth[7:]
    if not token:
        raise HTTPException(401, "Not authenticated")
    uid, tv = decode_token(token, "access")
    user = await db.users.find_one({"id": uid}, {"_id": 0, "password_hash": 0})
    if not user or not user.get("active", True):
        raise HTTPException(401, "Account not available")
    if user.get("token_version", 0) != tv:
        raise HTTPException(401, "Session has been revoked")
    return user


def require(*roles):
    async def dep(user: dict = Depends(get_current_user)):
        if user["role"] not in roles:
            raise HTTPException(403, "You do not have permission for this action")
        return user
    return dep


def check_perm(user: dict, perm: str):
    if user["role"] == "receptionist" and perm not in (user.get("permissions") or []):
        raise HTTPException(403, f"Missing reception permission: {perm}")


async def doctor_of(user: dict) -> dict:
    doc = await db.doctors.find_one({"user_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Doctor profile not found")
    return doc


async def patient_of(user: dict) -> dict:
    p = await db.patients.find_one({"user_id": user["id"]}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Patient profile not found")
    return p


async def doctor_has_patient(doctor_id: str, patient_id: str) -> bool:
    # A cancelled/rejected booking does not create an ongoing care relationship.
    return bool(await db.appointments.find_one({"doctor_id": doctor_id, "patient_id": patient_id,
                                                 "status": {"$nin": ["cancelled", "rejected"]}}, {"_id": 1}))


async def notify(user_ids, title: str, message: str, ntype: str = "info", link: str = ""):
    docs = [{"id": new_id(), "user_id": uid, "title": title, "message": message, "type": ntype, "link": link, "read": False, "created_at": now_iso()} for uid in set(u for u in user_ids if u)]
    if docs:
        await db.notifications.insert_many(docs)


async def notify_roles(roles, title, message, ntype="info", link=""):
    users = await db.users.find({"role": {"$in": list(roles)}, "active": True}, {"id": 1, "_id": 0}).to_list(1000)
    await notify([u["id"] for u in users], title, message, ntype, link)


async def audit(user, action: str, entity: str, entity_id: str = "", detail: str = ""):
    await db.audit_logs.insert_one({"id": new_id(), "user_id": user["id"] if user else None, "user_name": user["name"] if user else "public",
                                    "role": user["role"] if user else "public", "action": action, "entity": entity,
                                    "entity_id": entity_id, "detail": detail, "created_at": now_iso()})


DEFAULT_SETTINGS = {
    "key": "hospital", "hospital_name": "CareFlow Hospital", "address": "[Hospital address]", "email": "[contact email]",
    "phone": "7304091426", "emergency_phone": "7304091426", "opening_hours": "Mon–Sat 08:00–20:00 · Emergency 24/7",
    "timezone": "Asia/Kolkata", "cancel_cutoff_hours": 2, "auto_confirm": False, "max_advance_days": 60,
    "reminders_enabled": True, "notify_admin_on_registration": True, "notify_staff_on_emergency": True,
}


async def get_settings() -> dict:
    s = await db.settings.find_one({"key": "hospital"}, {"_id": 0})
    return {**DEFAULT_SETTINGS, **(s or {})}


async def hospital_now() -> datetime:
    s = await get_settings()
    return datetime.now(ZoneInfo(s["timezone"]))


_hits: dict = {}


def rate_limit(request: Request, bucket: str, limit: int, window: int):
    key = f"{bucket}:{client_ip(request)}"
    t = time.time()
    arr = [x for x in _hits.get(key, []) if t - x < window]
    if len(arr) >= limit:
        raise HTTPException(429, "Too many requests. Please wait a moment and try again.")
    arr.append(t)
    _hits[key] = arr
