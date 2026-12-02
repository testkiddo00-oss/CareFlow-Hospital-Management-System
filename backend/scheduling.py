from datetime import date, datetime, timedelta
from fastapi import HTTPException
from core import db, get_settings, hospital_now

DEFAULT_SCHEDULE = {"working_days": [0, 1, 2, 3, 4], "start_time": "09:00", "end_time": "17:00", "slot_minutes": 30,
                    "breaks": [{"start": "13:00", "end": "14:00"}]}


def t2m(s: str) -> int:
    h, m = s.split(":")
    return int(h) * 60 + int(m)


def m2t(m: int) -> str:
    return f"{m // 60:02d}:{m % 60:02d}"


def parse_date(s: str) -> date:
    try:
        return date.fromisoformat(s)
    except (ValueError, TypeError):
        raise HTTPException(400, "Invalid date, use YYYY-MM-DD")


async def compute_slots(doctor_id: str, date_str: str, exclude_appt_id: str | None = None) -> list:
    d = parse_date(date_str)
    sched = await db.schedules.find_one({"doctor_id": doctor_id}, {"_id": 0})
    if not sched or d.weekday() not in sched.get("working_days", []):
        return []
    now = await hospital_now()
    settings = await get_settings()
    if d < now.date() or d > now.date() + timedelta(days=int(settings["max_advance_days"])):
        return []
    excs = await db.schedule_exceptions.find({"doctor_id": doctor_id, "date": date_str}, {"_id": 0}).to_list(100)
    if any(e["type"] == "holiday" for e in excs):
        return []
    blocks = [(t2m(b["start"]), t2m(b["end"])) for b in sched.get("breaks", [])]
    blocks += [(t2m(e["start_time"]), t2m(e["end_time"])) for e in excs if e["type"] == "block"]
    q = {"doctor_id": doctor_id, "date": date_str, "slot_active": True}
    if exclude_appt_id:
        q["id"] = {"$ne": exclude_appt_id}
    booked = {a["start_time"] for a in await db.appointments.find(q, {"start_time": 1, "_id": 0}).to_list(500)}
    step = int(sched["slot_minutes"])
    cur, end = t2m(sched["start_time"]), t2m(sched["end_time"])
    now_min = now.hour * 60 + now.minute if d == now.date() else -1
    slots = []
    while cur + step <= end:
        s, e = cur, cur + step
        if s > now_min and not any(s < be and e > bs for bs, be in blocks) and m2t(s) not in booked:
            slots.append({"start": m2t(s), "end": m2t(e)})
        cur += step
    return slots


async def assert_slot(doctor_id: str, date_str: str, start: str, exclude_appt_id: str | None = None) -> dict:
    for s in await compute_slots(doctor_id, date_str, exclude_appt_id):
        if s["start"] == start:
            return s
    raise HTTPException(409, "This time slot is not available. Please choose another slot.")


async def appointment_dt(appt: dict) -> datetime:
    now = await hospital_now()
    d = parse_date(appt["date"])
    m = t2m(appt["start_time"])
    return datetime(d.year, d.month, d.day, m // 60, m % 60, tzinfo=now.tzinfo)
