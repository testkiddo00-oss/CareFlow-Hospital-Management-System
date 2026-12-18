from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Response
from pydantic import BaseModel, Field

from core import db, new_id, now_iso, get_current_user, require, check_perm, doctor_of, patient_of, doctor_has_patient, notify, audit
from storage import put_object, get_object, APP_NAME
import re
from core import get_settings, safe_regex
from pdfs import prescription_pdf

router = APIRouter(prefix="/api")

BASIC = {"_id": 0, "id": 1, "name": 1, "phone": 1, "email": 1, "dob": 1, "gender": 1, "address": 1, "emergency_contact": 1, "source": 1, "created_at": 1, "user_id": 1}


class EmergencyContact(BaseModel):
    name: str = ""
    phone: str = ""
    relation: str = ""


class PatientIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    phone: str = Field(min_length=6, max_length=20)
    email: Optional[str] = None
    dob: Optional[str] = None
    gender: Optional[str] = None
    address: str = ""
    emergency_contact: EmergencyContact = EmergencyContact()


class PatientSelfIn(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    dob: Optional[str] = None
    gender: Optional[str] = None
    blood_group: Optional[str] = None
    address: Optional[str] = None
    allergies: Optional[str] = None
    medical_history: Optional[str] = None
    emergency_contact: Optional[EmergencyContact] = None


async def can_view_patient(user: dict, pid: str, clinical: bool = False):
    p = await db.patients.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Patient not found")
    r = user["role"]
    if r == "admin":
        return p
    if r == "doctor" and await doctor_has_patient((await doctor_of(user))["id"], pid):
        return p
    if r == "receptionist" and not clinical:
        return {k: p.get(k) for k in BASIC if k != "_id"}
    if r == "patient" and p.get("user_id") == user["id"]:
        return p
    raise HTTPException(403, "You are not authorized to view this patient")


@router.get("/patients")
async def list_patients(q: Optional[str] = None, user=Depends(require("admin", "receptionist", "doctor"))):
    filt = {}
    if q:
        rq = safe_regex(q)
        filt["$or"] = [{"name": {"$regex": rq, "$options": "i"}}, {"phone": {"$regex": rq}}, {"email": {"$regex": rq, "$options": "i"}}]
    if user["role"] == "doctor":
        d = await doctor_of(user)
        filt["id"] = {"$in": await db.appointments.distinct("patient_id", {"doctor_id": d["id"]})}
    pats = await db.patients.find(filt, BASIC).sort("created_at", -1).to_list(500)
    ids = [p["id"] for p in pats]
    counts = {c["_id"]: c for c in await db.appointments.aggregate([{"$match": {"patient_id": {"$in": ids}}},
              {"$group": {"_id": "$patient_id", "n": {"$sum": 1}, "last": {"$max": "$date"}}}]).to_list(1000)}
    for p in pats:
        p["appointment_count"] = counts.get(p["id"], {}).get("n", 0)
        p["last_visit"] = counts.get(p["id"], {}).get("last")
        p["has_account"] = bool(p.pop("user_id", None))
    return pats


@router.post("/patients")
async def create_patient(body: PatientIn, user=Depends(require("admin", "receptionist"))):
    check_perm(user, "register_patient")
    if await db.patients.find_one({"phone": body.phone, "name": {"$regex": f"^{re.escape(body.name.strip())}$", "$options": "i"}}):
        raise HTTPException(409, "A patient with this name and phone already exists. Search and select them instead.")
    p = {"id": new_id(), "user_id": None, **body.model_dump(), "name": body.name.strip(), "blood_group": None, "allergies": "",
         "medical_history": "", "source": "front_desk", "created_by": user["id"], "created_at": now_iso(), "updated_at": now_iso()}
    await db.patients.insert_one(p)
    p.pop("_id", None)
    await audit(user, "register_patient", "patient", p["id"], p["name"])
    return p


@router.get("/patients/{pid}")
async def get_patient(pid: str, user=Depends(require("admin", "receptionist", "doctor"))):
    return await can_view_patient(user, pid)


@router.put("/patients/{pid}")
async def update_patient(pid: str, body: PatientIn, user=Depends(require("admin", "receptionist"))):
    check_perm(user, "register_patient")
    r = await db.patients.update_one({"id": pid}, {"$set": {**body.model_dump(), "updated_at": now_iso()}})
    if not r.matched_count:
        raise HTTPException(404, "Patient not found")
    await audit(user, "update_patient", "patient", pid)
    return {"ok": True}


async def records_for(pid: str, user: dict):
    r = user["role"]
    nq = {"patient_id": pid}
    if r == "doctor":
        nq["doctor_id"] = (await doctor_of(user))["id"]
    if r == "patient":
        nq["visible_to_patient"] = True
    notes = await db.clinical_notes.find(nq, {"_id": 0}).sort("created_at", -1).to_list(500)
    rx = await db.prescriptions.find({"patient_id": pid}, {"_id": 0}).sort("created_at", -1).to_list(500)
    reports = await db.reports.find({"patient_id": pid, "is_deleted": False}, {"_id": 0, "file.storage_path": 0}).sort("created_at", -1).to_list(500)
    names = {d["id"]: d["name"] for d in await db.doctors.find({}, {"_id": 0, "id": 1, "name": 1}).to_list(1000)}
    for x in notes + rx + reports:
        x["doctor_name"] = names.get(x.get("doctor_id"), "")
    visits = await db.appointments.find({"patient_id": pid}, {"_id": 0, "history": 0}).sort("date", -1).to_list(500)
    for v in visits:
        v["doctor_name"] = names.get(v["doctor_id"], "")
    return {"notes": notes, "prescriptions": rx, "reports": reports, "appointments": visits}


@router.get("/patients/{pid}/records")
async def patient_records(pid: str, user=Depends(require("admin", "doctor"))):
    p = await can_view_patient(user, pid, clinical=True)
    return {"patient": p, **(await records_for(pid, user))}


@router.get("/me/patient")
async def my_profile(user=Depends(require("patient"))):
    return await patient_of(user)


@router.put("/me/patient")
async def my_profile_update(body: PatientSelfIn, user=Depends(require("patient"))):
    p = await patient_of(user)
    upd = {k: v for k, v in body.model_dump().items() if v is not None}
    if upd:
        await db.patients.update_one({"id": p["id"]}, {"$set": {**upd, "updated_at": now_iso()}})
        if "name" in upd or "phone" in upd:
            await db.users.update_one({"id": user["id"]}, {"$set": {k: upd[k] for k in ("name", "phone") if k in upd}})
    return await patient_of(user)


@router.get("/me/records")
async def my_records(user=Depends(require("patient"))):
    p = await patient_of(user)
    return await records_for(p["id"], user)


# ---------- Clinical notes ----------
class NoteIn(BaseModel):
    patient_id: str
    appointment_id: Optional[str] = None
    note: str = Field(min_length=2, max_length=5000)
    observations: str = ""
    visible_to_patient: bool = False


async def assert_doctor_patient(user, pid) -> dict:
    d = await doctor_of(user)
    if not await doctor_has_patient(d["id"], pid):
        raise HTTPException(403, "This patient is not assigned to you")
    return d


@router.post("/notes")
async def add_note(body: NoteIn, user=Depends(require("doctor"))):
    d = await assert_doctor_patient(user, body.patient_id)
    n = {"id": new_id(), "doctor_id": d["id"], **body.model_dump(), "created_at": now_iso(), "updated_at": now_iso()}
    await db.clinical_notes.insert_one(n)
    n.pop("_id", None)
    await audit(user, "add_note", "clinical_note", n["id"])
    return n


@router.put("/notes/{nid}")
async def edit_note(nid: str, body: NoteIn, user=Depends(require("doctor"))):
    d = await doctor_of(user)
    r = await db.clinical_notes.update_one({"id": nid, "doctor_id": d["id"]}, {"$set": {"note": body.note, "observations": body.observations,
                                           "visible_to_patient": body.visible_to_patient, "updated_at": now_iso()}})
    if not r.matched_count:
        raise HTTPException(404, "Note not found")
    return {"ok": True}


@router.get("/notes")
async def list_notes(patient_id: Optional[str] = None, user=Depends(require("doctor", "admin"))):
    filt = {}
    if user["role"] == "doctor":
        filt["doctor_id"] = (await doctor_of(user))["id"]
    if patient_id:
        filt["patient_id"] = patient_id
    notes = await db.clinical_notes.find(filt, {"_id": 0}).sort("created_at", -1).to_list(500)
    pn = {p["id"]: p["name"] for p in await db.patients.find({"id": {"$in": list({n["patient_id"] for n in notes})}}, {"_id": 0, "id": 1, "name": 1}).to_list(1000)}
    for n in notes:
        n["patient_name"] = pn.get(n["patient_id"], "")
    return notes


# ---------- Prescriptions ----------
class MedicineIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    dosage: str = Field(min_length=1, max_length=60)
    frequency: str = Field(min_length=1, max_length=60)
    duration: str = Field(min_length=1, max_length=60)
    instructions: str = ""


class PrescriptionIn(BaseModel):
    patient_id: str
    appointment_id: Optional[str] = None
    diagnosis: str = Field(min_length=2, max_length=500)
    medicines: List[MedicineIn] = Field(min_length=1)
    notes: str = ""


@router.post("/prescriptions")
async def add_rx(body: PrescriptionIn, user=Depends(require("doctor"))):
    d = await assert_doctor_patient(user, body.patient_id)
    p = await db.patients.find_one({"id": body.patient_id}, {"_id": 0})
    rx = {"id": new_id(), "code": f"RX-{new_id()[:6].upper()}", "doctor_id": d["id"], "patient_name": p["name"], **body.model_dump(),
          "date": now_iso()[:10], "created_at": now_iso()}
    await db.prescriptions.insert_one(rx)
    rx.pop("_id", None)
    await notify([p.get("user_id")], "Prescription available", f"{d['name']} issued a prescription for {body.diagnosis}.", "prescription", "/patient/records")
    await audit(user, "add_prescription", "prescription", rx["id"])
    return rx


@router.get("/prescriptions")
async def list_rx(patient_id: Optional[str] = None, user=Depends(require("doctor", "admin", "patient"))):
    filt = {}
    if user["role"] == "patient":
        filt["patient_id"] = (await patient_of(user))["id"]
    elif user["role"] == "doctor":
        d = await doctor_of(user)
        if patient_id:
            await assert_doctor_patient(user, patient_id)
            filt["patient_id"] = patient_id
        else:
            filt["doctor_id"] = d["id"]
    elif patient_id:
        filt["patient_id"] = patient_id
    rx = await db.prescriptions.find(filt, {"_id": 0}).sort("created_at", -1).to_list(500)
    names = {d["id"]: d["name"] for d in await db.doctors.find({}, {"_id": 0, "id": 1, "name": 1}).to_list(1000)}
    for x in rx:
        x["doctor_name"] = names.get(x["doctor_id"], "")
    return rx


@router.get("/prescriptions/{rx_id}/pdf")
async def rx_pdf(rx_id: str, user=Depends(require("doctor", "admin", "patient"))):
    rx = await db.prescriptions.find_one({"id": rx_id}, {"_id": 0})
    if not rx:
        raise HTTPException(404, "Prescription not found")
    if user["role"] == "patient" and rx["patient_id"] != (await patient_of(user))["id"]:
        raise HTTPException(403, "Not your prescription")
    if user["role"] == "doctor":
        d = await doctor_of(user)
        if rx["doctor_id"] != d["id"] and not await doctor_has_patient(d["id"], rx["patient_id"]):
            raise HTTPException(403, "This patient is not assigned to you")
    patient = await db.patients.find_one({"id": rx["patient_id"]}, {"_id": 0}) or {}
    doctor = await db.doctors.find_one({"id": rx["doctor_id"]}, {"_id": 0}) or {}
    dept = await db.departments.find_one({"id": doctor.get("department_id")}, {"_id": 0, "name": 1}) or {}
    data = prescription_pdf(rx, patient, doctor, dept.get("name", ""), await get_settings())
    await audit(user, "download_prescription", "prescription", rx_id)
    return Response(content=data, media_type="application/pdf",
                    headers={"Content-Disposition": f'inline; filename="CareFlow-{rx["code"]}.pdf"',
                             "Cache-Control": "private, no-store"})


# ---------- Medical reports ----------
ALLOWED = {"pdf": "application/pdf", "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp"}
IMAGE_MAGIC = {
    "png": lambda d: d.startswith(b"\x89PNG\r\n\x1a\n"),
    "jpg": lambda d: d.startswith(b"\xff\xd8\xff"),
    "jpeg": lambda d: d.startswith(b"\xff\xd8\xff"),
    "webp": lambda d: len(d) >= 12 and d[:4] == b"RIFF" and d[8:12] == b"WEBP",
}
MAX_BYTES = 10 * 1024 * 1024


@router.post("/reports")
async def upload_report(patient_id: str = Form(...), title: str = Form(...), report_type: str = Form("Lab"), observations: str = Form(""),
                        file: Optional[UploadFile] = File(None), user=Depends(require("doctor", "admin"))):
    if len(title.strip()) < 2:
        raise HTTPException(400, "Report title is required")
    doctor_id = None
    if user["role"] == "doctor":
        doctor_id = (await assert_doctor_patient(user, patient_id))["id"]
    p = await db.patients.find_one({"id": patient_id}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Patient not found")
    rid = new_id()
    meta = None
    if file and file.filename:
        ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
        if ext not in ALLOWED:
            raise HTTPException(400, "Only PDF, PNG, JPG or WEBP files are allowed")
        data = await file.read()
        if len(data) > MAX_BYTES:
            raise HTTPException(400, "File is larger than 10 MB")
        if ext == "pdf" and not data.startswith(b"%PDF"):
            raise HTTPException(400, "File content does not match a PDF")
        if ext in IMAGE_MAGIC and not IMAGE_MAGIC[ext](data):
            raise HTTPException(400, "File content does not match its file extension")
        res = await put_object(f"{APP_NAME}/reports/{patient_id}/{rid}.{ext}", data, ALLOWED[ext])
        meta = {"storage_path": res["path"], "filename": file.filename[:120], "content_type": ALLOWED[ext], "size": len(data)}
    rep = {"id": rid, "patient_id": patient_id, "doctor_id": doctor_id, "title": title.strip(), "report_type": report_type, "observations": observations,
           "file": meta, "uploaded_by": user["id"], "is_deleted": False, "created_at": now_iso()}
    await db.reports.insert_one(rep)
    await notify([p.get("user_id")], "Medical report available", f"New report: {rep['title']}.", "report", "/patient/records")
    await audit(user, "upload_report", "report", rid)
    return {"id": rid, "title": rep["title"], "has_file": bool(meta)}


@router.get("/reports/{rid}/file")
async def report_file(rid: str, user=Depends(require("doctor", "admin", "patient"))):
    rep = await db.reports.find_one({"id": rid, "is_deleted": False}, {"_id": 0})
    if not rep or not rep.get("file"):
        raise HTTPException(404, "File not found")
    await can_view_patient(user, rep["patient_id"], clinical=True)
    data, _ = await get_object(rep["file"]["storage_path"])
    raw_name = rep["file"].get("filename", "")
    safe_name = re.sub(r"[^A-Za-z0-9._ -]", "_", raw_name).strip(" .")[:120] or f"report-{rid}"
    return Response(content=data, media_type=rep["file"]["content_type"],
                    headers={"Content-Disposition": f'inline; filename="{safe_name}"',
                             "Cache-Control": "private, no-store"})
