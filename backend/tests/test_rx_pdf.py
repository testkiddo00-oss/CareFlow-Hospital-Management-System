# Printable prescriptions: GET /api/prescriptions/{id}/pdf access control + content
import os
import io
import pytest
import requests
from tests.conftest import BASE_URL, login, _session, ADMIN, DOCTOR, RECEPTION, PATIENT

CHEN = {"email": "michael.chen@careflow.demo", "password": "Doctor@123"}
VANCE = {"email": "marcus.vance@careflow.demo", "password": "Doctor@123"}


@pytest.fixture(scope="module")
def rx_demo():
    s = login(PATIENT)
    rx = s.get(f"{BASE_URL}/api/prescriptions").json()
    demo = [r for r in rx if r["code"] == "RX-DEMO01"]
    assert demo, "seed RX-DEMO01 missing"
    return demo[0]


def _assert_pdf(r, code):
    assert r.status_code == 200, r.text
    assert r.headers["content-type"].startswith("application/pdf")
    assert r.content.startswith(b"%PDF")
    assert f"CareFlow-{code}.pdf" in r.headers.get("content-disposition", "")


def _pdf_text(content):
    from pypdf import PdfReader
    return "".join(p.extract_text() for p in PdfReader(io.BytesIO(content)).pages)


# Allowed roles
@pytest.mark.parametrize("creds", [PATIENT, DOCTOR, CHEN, ADMIN], ids=["patient_owner", "author_doctor", "chen_has_appt", "admin"])
def test_pdf_allowed(creds, rx_demo):
    s = login(creds)
    r = s.get(f"{BASE_URL}/api/prescriptions/{rx_demo['id']}/pdf")
    _assert_pdf(r, "RX-DEMO01")


def test_pdf_content_seed(rx_demo):
    r = login(PATIENT).get(f"{BASE_URL}/api/prescriptions/{rx_demo['id']}/pdf")
    txt = _pdf_text(r.content)
    assert "RX-DEMO01" in txt and "Sarah Jones" in txt and "Sarah Jenkins" in txt
    for m in rx_demo["medicines"]:
        assert m["name"] in txt


# Denied roles
def test_pdf_reception_403(rx_demo):
    assert login(RECEPTION).get(f"{BASE_URL}/api/prescriptions/{rx_demo['id']}/pdf").status_code == 403


def test_pdf_unassigned_doctor_403(rx_demo):
    assert login(VANCE).get(f"{BASE_URL}/api/prescriptions/{rx_demo['id']}/pdf").status_code == 403


def test_pdf_other_patient_403(rx_demo):
    s = _session()
    email = f"test_rxpdf_{os.urandom(3).hex()}@careflow.demo"
    r = s.post(f"{BASE_URL}/api/auth/register", json={"name": "TEST_RxPdf", "email": email, "password": "Password@123", "phone": "9000011111"})
    assert r.status_code == 200, r.text
    s2 = login({"email": email, "password": "Password@123"})
    assert s2.get(f"{BASE_URL}/api/prescriptions/{rx_demo['id']}/pdf").status_code == 403


def test_pdf_unknown_404():
    assert login(ADMIN).get(f"{BASE_URL}/api/prescriptions/does-not-exist/pdf").status_code == 404


def test_pdf_anon_401(rx_demo):
    assert _session().get(f"{BASE_URL}/api/prescriptions/{rx_demo['id']}/pdf").status_code == 401


# New Rx with 2 medicines -> PDF lists both
def test_new_rx_pdf_two_meds(rx_demo):
    s = login(DOCTOR)
    body = {"patient_id": rx_demo["patient_id"], "diagnosis": "TEST_PdfDiag", "notes": "TEST notes",
            "medicines": [{"name": "TESTMedAlpha", "dosage": "500mg", "frequency": "BID", "duration": "5 days", "instructions": "After food"},
                          {"name": "TESTMedBeta", "dosage": "10mg", "frequency": "OD", "duration": "7 days"}]}
    r = s.post(f"{BASE_URL}/api/prescriptions", json=body)
    assert r.status_code == 200, r.text
    rx = r.json()
    with open("/tmp/test_rx_ids.txt", "a") as f:
        f.write(rx["id"] + "\n")
    p = login(PATIENT).get(f"{BASE_URL}/api/prescriptions/{rx['id']}/pdf")
    _assert_pdf(p, rx["code"])
    txt = _pdf_text(p.content)
    assert "TESTMedAlpha" in txt and "TESTMedBeta" in txt and "TEST_PdfDiag" in txt
