# Security audit fix verification: SEC-002 regex escaping, SEC-003 session revocation, XFF lockout hardening
import os
import time
import uuid
import secrets
from datetime import datetime, timezone, timedelta

import pytest
import requests
from pymongo import MongoClient
from dotenv import load_dotenv

from .conftest import BASE_URL, ORIGIN, ADMIN, RECEPTION, login, _session

from pathlib import Path
load_dotenv(Path(__file__).resolve().parents[1] / ".env")
mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]

CREATED_EMAILS = []


def register_test_patient(password="TestPass@123"):
    s = _session()
    email = f"test_sec_{uuid.uuid4().hex[:8]}@example.com"
    r = s.post(f"{BASE_URL}/api/auth/register", json={"name": "TEST_Sec User", "email": email, "password": password, "phone": "9990001111"}, timeout=20)
    assert r.status_code == 200, r.text
    CREATED_EMAILS.append(email)
    return s, email, password


@pytest.fixture(scope="module", autouse=True)
def cleanup():
    yield
    for e in CREATED_EMAILS:
        u = mdb.users.find_one({"email": e})
        if u:
            mdb.patients.delete_many({"user_id": u["id"]})
            mdb.password_reset_tokens.delete_many({"user_id": u["id"]})
            mdb.users.delete_one({"id": u["id"]})
        mdb.login_attempts.delete_many({"identifier": {"$regex": f":{e}$"}})


# SEC-002: public doctor search
class TestRegexEscape:
    @pytest.mark.parametrize("q", ["(a+)+$", ".*", "[", "a{1,99999}", "\\"])
    def test_public_doctors_literal(self, q):
        t = time.time()
        r = requests.get(f"{BASE_URL}/api/public/doctors", params={"q": q}, timeout=20)
        assert r.status_code == 200, r.text
        assert time.time() - t < 5
        assert r.json() == []

    def test_public_doctors_spec_bracket(self):
        r = requests.get(f"{BASE_URL}/api/public/doctors", params={"specialization": "["}, timeout=20)
        assert r.status_code == 200 and r.json() == []

    def test_public_doctors_sarah(self):
        r = requests.get(f"{BASE_URL}/api/public/doctors", params={"q": "Sarah"}, timeout=20)
        assert r.status_code == 200
        assert any(d["name"] == "Dr. Sarah Jenkins" for d in r.json())

    def test_patients_literal(self):
        s = login(RECEPTION)
        for q in (".*", "(a+)+$", "["):
            r = s.get(f"{BASE_URL}/api/patients", params={"q": q}, timeout=20)
            assert r.status_code == 200, r.text
            assert r.json() == [], q
        r = s.get(f"{BASE_URL}/api/patients", params={"q": "patient"}, timeout=20)
        assert r.status_code == 200

    def test_admin_users_literal(self):
        s = login(ADMIN)
        for q in (".*", "(a+)+$", "["):
            r = s.get(f"{BASE_URL}/api/admin/users", params={"q": q}, timeout=20)
            assert r.status_code == 200 and r.json() == [], q
        r = s.get(f"{BASE_URL}/api/admin/users", params={"q": "sarah"}, timeout=20)
        assert any("sarah" in u["email"] for u in r.json())


# SEC-003: session revocation
class TestSessionRevocation:
    def test_logout_revokes_copied_cookies(self):
        s, email, pw = register_test_patient()
        s2 = login({"email": email, "password": pw})
        acc, ref = s2.cookies.get("access_token"), s2.cookies.get("refresh_token")
        assert acc and ref
        r = s2.post(f"{BASE_URL}/api/auth/logout", timeout=20)
        assert r.status_code == 200
        old = _session()
        old.cookies.set("access_token", acc)
        assert old.get(f"{BASE_URL}/api/auth/me", timeout=20).status_code == 401
        old2 = _session()
        old2.cookies.set("refresh_token", ref)
        assert old2.post(f"{BASE_URL}/api/auth/refresh", timeout=20).status_code == 401
        # can log in again afterwards
        s3 = login({"email": email, "password": pw})
        assert s3.get(f"{BASE_URL}/api/auth/me", timeout=20).status_code == 200

    def test_change_password_keeps_current_revokes_old(self):
        s, email, pw = register_test_patient()
        other = login({"email": email, "password": pw})
        old_acc = other.cookies.get("access_token")
        old_ref = other.cookies.get("refresh_token")
        r = s.post(f"{BASE_URL}/api/auth/change-password", json={"current_password": pw, "new_password": "NewPass@456"}, timeout=20)
        assert r.status_code == 200, r.text
        assert s.get(f"{BASE_URL}/api/auth/me", timeout=20).status_code == 200
        assert s.post(f"{BASE_URL}/api/auth/refresh", timeout=20).status_code == 200
        o = _session(); o.cookies.set("access_token", old_acc)
        assert o.get(f"{BASE_URL}/api/auth/me", timeout=20).status_code == 401
        o2 = _session(); o2.cookies.set("refresh_token", old_ref)
        assert o2.post(f"{BASE_URL}/api/auth/refresh", timeout=20).status_code == 401
        assert _session().post(f"{BASE_URL}/api/auth/login", json={"email": email, "password": pw}, timeout=20).status_code == 401
        login({"email": email, "password": "NewPass@456"})

    def test_reset_password_revokes(self):
        s, email, pw = register_test_patient()
        acc = s.cookies.get("access_token")
        u = mdb.users.find_one({"email": email})
        tok = secrets.token_urlsafe(32)
        mdb.password_reset_tokens.insert_one({"token": tok, "user_id": u["id"], "used": False, "expires_at": datetime.now(timezone.utc) + timedelta(hours=1)})
        r = _session().post(f"{BASE_URL}/api/auth/reset-password", json={"token": tok, "password": "Reset@7890"}, timeout=20)
        assert r.status_code == 200, r.text
        o = _session(); o.cookies.set("access_token", acc)
        assert o.get(f"{BASE_URL}/api/auth/me", timeout=20).status_code == 401
        # token single-use
        r = _session().post(f"{BASE_URL}/api/auth/reset-password", json={"token": tok, "password": "Reset@7891"}, timeout=20)
        assert r.status_code == 400
        login({"email": email, "password": "Reset@7890"})


# Hardening: XFF spoofing must not bypass lockout
class TestLockout:
    def test_spoofed_xff_does_not_reset_lockout(self):
        _, email, pw = register_test_patient()
        codes = []
        for i in range(7):
            s = _session()
            s.headers["X-Forwarded-For"] = f"10.0.{i}.{i+1}"
            r = s.post(f"{BASE_URL}/api/auth/login", json={"email": email, "password": "wrong-pass"}, timeout=20)
            codes.append(r.status_code)
        print("codes", codes)
        assert codes[:5] == [401] * 5
        assert codes[5] == 429 and codes[6] == 429
        s = _session(); s.headers["X-Forwarded-For"] = "1.2.3.4"
        r = s.post(f"{BASE_URL}/api/auth/login", json={"email": email, "password": pw}, timeout=20)
        assert r.status_code == 429
        print("identifiers", [a["identifier"] for a in mdb.login_attempts.find({"identifier": {"$regex": email}})])


def test_cors_no_localhost():
    # An untrusted origin must never be allowed or reflected for state-changing requests.
    evil = "https://evil.example"
    r = requests.options(f"{BASE_URL}/api/auth/login", headers={"Origin": evil, "Access-Control-Request-Method": "POST"}, timeout=20)
    assert r.headers.get("access-control-allow-origin") != evil
    r = requests.post(f"{BASE_URL}/api/auth/logout", headers={"Origin": evil}, timeout=20)
    assert r.status_code == 403

    # Local development intentionally allowlists http://localhost:3000 for the CRA dev server.
    # Every other configuration (including production) must reject it.
    configured = {o.strip().rstrip("/") for o in (os.environ.get("CORS_ORIGINS") or os.environ.get("FRONTEND_URL") or "").split(",") if o.strip()}
    if "http://localhost:3000" in configured:
        return
    r = requests.options(f"{BASE_URL}/api/auth/login", headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "POST"}, timeout=20)
    assert r.headers.get("access-control-allow-origin") != "http://localhost:3000"
    r = requests.post(f"{BASE_URL}/api/auth/logout", headers={"Origin": "http://localhost:3000"}, timeout=20)
    assert r.status_code == 403


def test_bcrypt_format():
    u = mdb.users.find_one({"email": ADMIN["email"]})
    assert u["password_hash"].startswith("$2b$")
