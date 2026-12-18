import os
from pathlib import Path

import pytest
import requests
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

BASE_URL = (os.environ.get("REACT_APP_BACKEND_URL") or "http://localhost:8001").rstrip("/")
# Origin header sent with test requests; defaults to the backend host for the CSRF origin guard.
ORIGIN = os.environ.get("TEST_ORIGIN") or BASE_URL

# Admin credentials must come from the environment (or backend/.env) and match
# ADMIN_EMAIL / ADMIN_PASSWORD used by seed_admin. Never hardcode them here.
ADMIN = {"email": os.environ["ADMIN_EMAIL"], "password": os.environ["ADMIN_PASSWORD"]}
# Synthetic demo accounts created only when SEED_DEMO_DATA=true on an empty database.
DOCTOR = {"email": "sarah.jenkins@careflow.demo", "password": "Doctor@123"}
PENDING_DOC = {"email": "priya.nair@careflow.demo", "password": "Doctor@123"}
RECEPTION = {"email": "reception@careflow.demo", "password": "Reception@123"}
PATIENT = {"email": "patient@careflow.demo", "password": "Patient@123"}


def _session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json", "Origin": ORIGIN})
    return s


def login(creds):
    s = _session()
    r = s.post(f"{BASE_URL}/api/auth/login", json=creds, timeout=20)
    assert r.status_code == 200, f"login failed {creds['email']}: {r.status_code} {r.text}"
    return s


@pytest.fixture(scope="session")
def base_url():
    return BASE_URL


@pytest.fixture(scope="session")
def admin_s():
    return login(ADMIN)


@pytest.fixture(scope="session")
def doctor_s():
    return login(DOCTOR)


@pytest.fixture(scope="session")
def reception_s():
    return login(RECEPTION)


@pytest.fixture(scope="session")
def patient_s():
    return login(PATIENT)


@pytest.fixture(scope="session")
def anon_s():
    return _session()
