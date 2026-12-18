"""CareFlow backend API regression tests."""
import os
import re
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient

from tests.conftest import BASE_URL, ADMIN, PATIENT, login, _session

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


# ---------- Health & public ----------
class TestHealth:
    def test_root(self):
        r = requests.get(f"{BASE_URL}/api/")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

    def test_public_settings(self):
        r = requests.get(f"{BASE_URL}/api/public/settings")
        assert r.status_code == 200
        assert r.json()["emergency_phone"] == "7304091426"

    def test_public_departments(self):
        r = requests.get(f"{BASE_URL}/api/public/departments")
        assert r.status_code == 200 and len(r.json()) >= 5

    def test_public_doctors_only_verified(self, admin_s):
        docs = admin_s.get(f"{BASE_URL}/api/admin/doctors").json()
        eligible = {d["name"] for d in docs if d["verification"] == "verified" and d["active"]}
        excluded = {d["name"] for d in docs if d["verification"] != "verified" or not d["active"]}
        r = requests.get(f"{BASE_URL}/api/public/doctors")
        assert r.status_code == 200
        public_names = {d["name"] for d in r.json()}
        assert public_names <= eligible
        assert public_names.isdisjoint(excluded)


# ---------- Auth ----------
class TestAuth:
    def test_login_invalid(self):
        s = _session()
        r = s.post(f"{BASE_URL}/api/auth/login", json={"email": PATIENT["email"], "password": "wrong"})
        assert r.status_code == 401

    def test_login_logout_me(self, admin_s):
        r = admin_s.get(f"{BASE_URL}/api/auth/me")
        assert r.status_code == 200 and r.json()["role"] == "admin"

    def test_register_ignores_role(self):
        s = _session()
        email = f"test_reg_{os.urandom(3).hex()}@careflow.demo"
        r = s.post(f"{BASE_URL}/api/auth/register", json={
            "name": "TEST_Reg", "email": email, "password": "Password@123",
            "phone": "9000099999", "role": "admin"})
        assert r.status_code == 200
        assert r.json()["role"] == "patient"

    def test_forgot_password_generic(self):
        s = _session()
        r = s.post(f"{BASE_URL}/api/auth/forgot-password", json={"email": "nonexistent@example.com"})
        assert r.status_code == 200
        assert "If an account exists" in r.json()["message"]


# ---------- RBAC ----------
class TestRBAC:
    def test_patient_cannot_list_patients(self, patient_s):
        r = patient_s.get(f"{BASE_URL}/api/patients")
        assert r.status_code == 403

    def test_patient_cannot_admin(self, patient_s):
        r = patient_s.get(f"{BASE_URL}/api/admin/users")
        assert r.status_code == 403

    def test_receptionist_cannot_notes(self, reception_s):
        r = reception_s.get(f"{BASE_URL}/api/notes")
        assert r.status_code == 403

    def test_receptionist_cannot_settings(self, reception_s):
        r = reception_s.get(f"{BASE_URL}/api/admin/settings")
        assert r.status_code == 403

    def test_patient_cannot_prescriptions_write(self, patient_s):
        r = patient_s.post(f"{BASE_URL}/api/prescriptions", json={
            "patient_id": "x", "diagnosis": "t", "medicines": [{"name": "a", "dosage": "1", "frequency": "d", "duration": "1d"}]})
        assert r.status_code == 403

    def test_doctor_cannot_edit_other_schedule(self, doctor_s, admin_s):
        docs = admin_s.get(f"{BASE_URL}/api/admin/doctors").json()
        me = doctor_s.get(f"{BASE_URL}/api/auth/me").json()
        others = [d for d in docs if d.get("user_id") and d["user_id"] != me["id"]]
        assert others, "need another doctor"
        other_id = others[0]["id"]
        r = doctor_s.put(f"{BASE_URL}/api/schedules/{other_id}", json={
            "working_days": [0, 1], "start_time": "09:00", "end_time": "17:00",
            "slot_minutes": 30, "breaks": []})
        assert r.status_code == 403


# ---------- Slots / Booking ----------
def _verified_doctor(admin_s):
    docs = admin_s.get(f"{BASE_URL}/api/admin/doctors").json()
    return next(d for d in docs if d["verification"] == "verified" and d["active"])


def _future_working_date(offset_start=2):
    # Mon-Sat working days. Pick next non-Sunday from today+offset_start.
    d = date.today() + timedelta(days=offset_start)
    while d.weekday() == 6:
        d += timedelta(days=1)
    return d.isoformat()


def _create_temp_doctor(admin_s, verified=False):
    suffix = os.urandom(3).hex()
    email = f"test_doctor_{suffix}@careflow.demo"
    name = f"TEST Doctor {suffix}"
    r = admin_s.post(f"{BASE_URL}/api/admin/users", json={
        "role": "doctor", "name": name, "email": email, "password": "Doctor@123",
        "specialization": "General Medicine"})
    assert r.status_code == 200, r.text
    user_id = r.json()["id"]
    docs = admin_s.get(f"{BASE_URL}/api/admin/doctors").json()
    doc = next(d for d in docs if d.get("user_id") == user_id)
    if verified:
        vr = admin_s.patch(f"{BASE_URL}/api/admin/doctors/{doc['id']}", json={"verification": "verified"})
        assert vr.status_code == 200, vr.text
    return doc, user_id, email, name


def _delete_temp_doctor(doc_id, user_id, email, name):
    mdb.appointments.delete_many({"doctor_id": doc_id})
    mdb.schedule_exceptions.delete_many({"doctor_id": doc_id})
    mdb.schedules.delete_many({"doctor_id": doc_id})
    mdb.doctors.delete_many({"id": doc_id})
    mdb.notifications.delete_many({"user_id": user_id})
    mdb.notifications.delete_many({"title": "Doctor verification request",
                                   "message": {"$regex": f"^{re.escape(name)} "}})
    mdb.audit_logs.delete_many({"entity_id": {"$in": [user_id, doc_id]}})
    mdb.users.delete_many({"id": user_id})


@pytest.fixture(scope="class")
def slot_doctor(admin_s):
    """Isolated verified doctor with a known schedule for slot-engine assertions."""
    doc, user_id, email, name = _create_temp_doctor(admin_s, verified=True)
    try:
        r = admin_s.put(f"{BASE_URL}/api/schedules/{doc['id']}", json={
            "working_days": [0, 1, 2, 3, 4, 5], "start_time": "09:00", "end_time": "17:00",
            "slot_minutes": 30, "breaks": [{"start": "13:00", "end": "14:00"}]})
        assert r.status_code == 200, r.text
        yield doc
    finally:
        _delete_temp_doctor(doc["id"], user_id, email, name)


class TestSlots:
    def test_no_slots_past(self, slot_doctor):
        past = (date.today() - timedelta(days=3)).isoformat()
        r = requests.get(f"{BASE_URL}/api/doctors/{slot_doctor['id']}/slots", params={"date": past})
        assert r.status_code == 200 and r.json()["slots"] == []

    def test_no_slots_sunday(self, slot_doctor):
        d = date.today() + timedelta(days=1)
        while d.weekday() != 6:
            d += timedelta(days=1)
        r = requests.get(f"{BASE_URL}/api/doctors/{slot_doctor['id']}/slots", params={"date": d.isoformat()})
        assert r.status_code == 200 and r.json()["slots"] == []

    def test_slots_skip_break(self, slot_doctor):
        d = _future_working_date(2)
        slots = requests.get(f"{BASE_URL}/api/doctors/{slot_doctor['id']}/slots", params={"date": d}).json()["slots"]
        starts = [s["start"] for s in slots]
        assert starts, "expected slots on a working day"
        assert "13:00" not in starts and "13:30" not in starts

    def test_pending_doctor_not_bookable(self, admin_s):
        doc, user_id, email, name = _create_temp_doctor(admin_s, verified=False)
        try:
            r = requests.get(f"{BASE_URL}/api/doctors/{doc['id']}/slots", params={"date": _future_working_date(2)})
            assert r.status_code == 404
            public = requests.get(f"{BASE_URL}/api/public/doctors").json()
            assert docs_absent(public, doc["id"])
        finally:
            _delete_temp_doctor(doc["id"], user_id, email, name)


def docs_absent(doctors, doctor_id):
    return all(d.get("id") != doctor_id for d in doctors)


class TestBooking:
    created_ids = []

    def test_book_and_duplicate_and_past(self, patient_s, admin_s):
        doc = _verified_doctor(admin_s)
        d = _future_working_date(3)
        slots = requests.get(f"{BASE_URL}/api/doctors/{doc['id']}/slots", params={"date": d}).json()["slots"]
        assert slots, "need slots"
        slot = slots[0]["start"]
        r = patient_s.post(f"{BASE_URL}/api/appointments", json={
            "doctor_id": doc["id"], "date": d, "start_time": slot, "reason": "TEST_booking regression"})
        assert r.status_code == 200, r.text
        appt = r.json()
        assert appt["code"].startswith("CF-")
        assert appt["status"] == "pending"
        assert appt["queue_number"].startswith("Q-")
        TestBooking.created_ids.append(appt["id"])

        # Duplicate booking (same patient/doctor/date/time)
        r2 = patient_s.post(f"{BASE_URL}/api/appointments", json={
            "doctor_id": doc["id"], "date": d, "start_time": slot, "reason": "TEST_dup"})
        assert r2.status_code == 409

        # Past date
        past = (date.today() - timedelta(days=2)).isoformat()
        r3 = patient_s.post(f"{BASE_URL}/api/appointments", json={
            "doctor_id": doc["id"], "date": past, "start_time": slot, "reason": "TEST_past"})
        assert r3.status_code == 409

    def test_cancel_cutoff_rule(self, patient_s, admin_s):
        doc = _verified_doctor(admin_s)
        d = _future_working_date(4)
        slots = requests.get(f"{BASE_URL}/api/doctors/{doc['id']}/slots", params={"date": d}).json()["slots"]
        if not slots:
            return
        slot = slots[-1]["start"]
        b = patient_s.post(f"{BASE_URL}/api/appointments", json={
            "doctor_id": doc["id"], "date": d, "start_time": slot, "reason": "TEST_cancel"})
        assert b.status_code == 200
        aid = b.json()["id"]
        TestBooking.created_ids.append(aid)
        c = patient_s.post(f"{BASE_URL}/api/appointments/{aid}/cancel", json={"reason": "TEST_change of plan"})
        assert c.status_code == 200

    @classmethod
    def teardown_class(cls):
        try:
            s = login(ADMIN)
            for aid in cls.created_ids:
                s.post(f"{BASE_URL}/api/appointments/{aid}/cancel", json={"reason": "TEST_cleanup"})
        except Exception:
            pass


# ---------- Doctor flow ----------
class TestDoctor:
    def test_doctor_schedule_update_and_holiday(self, doctor_s):
        me = doctor_s.get(f"{BASE_URL}/api/doctor/me").json()
        did = me["id"]
        original = doctor_s.get(f"{BASE_URL}/api/schedules/{did}").json().get("schedule") or {}
        fields = ("working_days", "start_time", "end_time", "slot_minutes", "breaks")
        restore = ({k: original[k] for k in fields} if all(k in original for k in fields) else
                   {"working_days": [0, 1, 2, 3, 4, 5], "start_time": "09:00", "end_time": "17:00",
                    "slot_minutes": 30, "breaks": [{"start": "13:00", "end": "14:00"}]})
        exc_id = None
        try:
            r = doctor_s.put(f"{BASE_URL}/api/schedules/{did}", json={
                "working_days": [0, 1, 2, 3, 4, 5], "start_time": "09:00", "end_time": "17:00",
                "slot_minutes": 30, "breaks": [{"start": "13:00", "end": "14:00"}]})
            assert r.status_code == 200

            holiday = _future_working_date(5)
            r2 = doctor_s.post(f"{BASE_URL}/api/schedules/{did}/exceptions",
                               json={"date": holiday, "type": "holiday", "reason": "TEST_holiday"})
            assert r2.status_code == 200
            exc_id = r2.json()["id"]
            slots = requests.get(f"{BASE_URL}/api/doctors/{did}/slots", params={"date": holiday}).json()["slots"]
            assert slots == []
        finally:
            if exc_id:
                doctor_s.delete(f"{BASE_URL}/api/schedules/{did}/exceptions/{exc_id}")
            doctor_s.put(f"{BASE_URL}/api/schedules/{did}", json=restore)


# ---------- Admin ----------
class TestAdmin:
    def test_stats_overview(self, admin_s):
        r = admin_s.get(f"{BASE_URL}/api/stats/overview")
        assert r.status_code == 200
        assert "patients" in r.json() and "doctors" in r.json()

    def test_analytics(self, admin_s):
        r = admin_s.get(f"{BASE_URL}/api/analytics")
        assert r.status_code == 200
        j = r.json()
        for k in ("daily", "weekly", "monthly", "status"):
            assert k in j

    def test_settings_update(self, admin_s):
        current = admin_s.get(f"{BASE_URL}/api/admin/settings").json()
        payload = {k: current[k] for k in (
            "hospital_name", "address", "email", "phone", "emergency_phone", "opening_hours",
            "cancel_cutoff_hours", "auto_confirm", "max_advance_days", "reminders_enabled",
            "notify_admin_on_registration", "notify_staff_on_emergency")}
        r = admin_s.put(f"{BASE_URL}/api/admin/settings", json=payload)
        assert r.status_code == 200
        assert r.json()["cancel_cutoff_hours"] == payload["cancel_cutoff_hours"]


# ---------- Reception ----------
class TestReception:
    def test_queue(self, reception_s):
        r = reception_s.get(f"{BASE_URL}/api/reception/queue")
        assert r.status_code == 200 and isinstance(r.json(), list)

    def test_patients_list(self, reception_s):
        r = reception_s.get(f"{BASE_URL}/api/patients", params={"q": "Arjun"})
        assert r.status_code == 200


# ---------- Emergency ----------
class TestEmergency:
    def test_public_sos(self):
        s = _session()
        r = s.post(f"{BASE_URL}/api/public/emergency", json={
            "name": "TEST_Anon", "phone": "9000011111",
            "description": "TEST_SOS sudden chest pain", "priority": "high", "sos": True})
        assert r.status_code == 200
        assert r.json()["code"].startswith("ER-")

    def test_patient_my_emergencies(self, patient_s):
        pr = patient_s.post(f"{BASE_URL}/api/emergencies", json={
            "name": "TEST_Patient", "phone": "9000000001",
            "description": "TEST_fever", "priority": "moderate"})
        assert pr.status_code == 200
        r = patient_s.get(f"{BASE_URL}/api/emergencies/mine")
        assert r.status_code == 200 and len(r.json()) >= 1


# ---------- Notifications ----------
class TestNotifications:
    def test_list_and_read_all(self, admin_s):
        # Use an isolated temporary doctor account: no tests know this account,
        # and role broadcasts (registration/emergency) do not target doctors, so
        # parallel tests cannot add notifications between the assertions below.
        suffix = os.urandom(4).hex()
        email = f"test_notif_{suffix}@careflow.demo"
        name = f"TEST_Notif {suffix}"
        r = admin_s.post(f"{BASE_URL}/api/admin/users", json={
            "role": "doctor", "name": name, "email": email,
            "password": "Password@123", "phone": "9000099998"})
        assert r.status_code == 200, r.text
        uid = r.json()["id"]
        try:
            s = login({"email": email, "password": "Password@123"})
            now = datetime.now(timezone.utc).isoformat()
            mdb.notifications.insert_many([
                {"id": os.urandom(8).hex(), "user_id": uid, "title": "TEST_Notif 1",
                 "message": "first", "type": "info", "link": "", "read": False, "created_at": now},
                {"id": os.urandom(8).hex(), "user_id": uid, "title": "TEST_Notif 2",
                 "message": "second", "type": "info", "link": "", "read": False, "created_at": now},
            ])
            r = s.get(f"{BASE_URL}/api/notifications")
            assert r.status_code == 200
            body = r.json()
            assert "items" in body and "unread" in body and body["unread"] == 2
            r2 = s.post(f"{BASE_URL}/api/notifications/read-all")
            assert r2.status_code == 200
            r3 = s.get(f"{BASE_URL}/api/notifications")
            assert r3.status_code == 200 and r3.json()["unread"] == 0
        finally:
            mdb.notifications.delete_many({"user_id": uid})
            mdb.notifications.delete_many({
                "title": "Doctor verification request",
                "message": {"$regex": f"^{re.escape(name)} \\("}})
            doc_ids = [d["id"] for d in mdb.doctors.find({"user_id": uid}, {"id": 1})]
            if doc_ids:
                mdb.schedules.delete_many({"doctor_id": {"$in": doc_ids}})
                mdb.doctors.delete_many({"id": {"$in": doc_ids}})
            mdb.audit_logs.delete_many({"user_id": uid})
            mdb.login_attempts.delete_many({"identifier": email})
            mdb.users.delete_many({"id": uid})
