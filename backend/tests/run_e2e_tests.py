"""End-to-end integration test suite for CerviCare AI against live FastAPI + PostgreSQL + ML/SHAP.

Usage:
  backend\\venv\\Scripts\\python.exe backend\\tests\\run_e2e_tests.py
"""
from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

BASE_URL = "http://127.0.0.1:8000"


def request(method: str, path: str, body: dict | None = None, token: str | None = None) -> tuple[int, dict | list | bytes]:
    url = f"{BASE_URL}{path}"
    headers = {"Accept": "application/json"}
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode("utf-8")
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw = resp.read()
            ctype = resp.headers.get("Content-Type", "")
            if "application/json" in ctype:
                return resp.status, json.loads(raw.decode("utf-8"))
            return resp.status, raw
    except urllib.error.HTTPError as err:
        raw = err.read()
        try:
            payload = json.loads(raw.decode("utf-8"))
        except Exception:
            payload = {"raw": raw.decode("utf-8", errors="replace")}
        return err.code, payload


def multipart_upload(path: str, token: str, fields: dict[str, str], filename: str, content: bytes, content_type: str = "application/pdf") -> tuple[int, dict]:
    boundary = f"----CerviCareBoundary{int(time.time() * 1000)}"
    parts: list[bytes] = []
    for k, v in fields.items():
        parts.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode("utf-8")
        )
    parts.append(
        (
            f"--{boundary}\r\n"
            f"Content-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
            f"Content-Type: {content_type}\r\n\r\n"
        ).encode("utf-8")
        + content
        + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    payload = b"".join(parts)

    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=payload,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
            "Accept": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        return err.code, json.loads(err.read().decode("utf-8"))


def run_all():
    stamp = int(time.time())
    p1_email = f"e2e.patient1.{stamp}@cervicare-demo.org"
    p2_email = f"e2e.patient2.{stamp}@cervicare-demo.org"
    doc_email = f"e2e.doctor.{stamp}@cervicare-demo.org"
    prov_email = f"e2e.provider.{stamp}@cervicare-demo.org"
    pw = "TestPass@2026"

    # 1. Health & ML metadata
    st, data = request("GET", "/health")
    assert st == 200 and data["status"] == "healthy", f"/health failed: {st} {data}"
    st, ml_info = request("GET", "/assessments/ml-info")
    assert st == 200 and ml_info["selected_model"] == "random_forest_balanced", f"/ml-info failed: {st}"
    print("[PASS] 1. Health & ML model metadata")

    # 2. Register roles & block public admin registration
    st, _ = request("POST", "/auth/register", {"name": "Bad Admin", "email": f"bad.{stamp}@cervicare-demo.org", "password": pw, "role": "admin"})
    assert st == 400, f"Public admin register should fail with 400, got {st}"

    for payload in [
        {"name": "E2E Patient One", "email": p1_email, "password": pw, "role": "patient", "age": 30, "mobile": "9876543210", "city": "Indore"},
        {"name": "E2E Patient Two", "email": p2_email, "password": pw, "role": "patient", "age": 28, "mobile": "9876543211", "city": "Bhopal"},
        {"name": "E2E Doctor", "email": doc_email, "password": pw, "role": "doctor", "specialization": "Gynecologist", "qualification": "MBBS, MD", "registration_number": f"REG-{stamp}", "location": "Indore", "mobile": "9876543212"},
        {"name": "E2E Provider", "email": prov_email, "password": pw, "role": "provider", "service_type": "Home Sample Collection", "organization_name": "E2E Lab", "location": "Indore", "mobile": "9876543213"},
    ]:
        st, res = request("POST", "/auth/register", payload)
        assert st == 201, f"Register failed for {payload['role']}: {st} {res}"

    # Login all 4 + seeded admin
    _, p1_login = request("POST", "/auth/login", {"email": p1_email, "password": pw})
    _, p2_login = request("POST", "/auth/login", {"email": p2_email, "password": pw})
    _, doc_login = request("POST", "/auth/login", {"email": doc_email, "password": pw})
    _, prov_login = request("POST", "/auth/login", {"email": prov_email, "password": pw})
    st, admin_login = request("POST", "/auth/login", {"email": "admin.demo@cervicare-demo.org", "password": "AdminDemo@2026"})
    assert st == 200, f"Demo admin login failed: {st} {admin_login}"

    p1_tok = p1_login["access_token"]
    p2_tok = p2_login["access_token"]
    doc_tok = doc_login["access_token"]
    prov_tok = prov_login["access_token"]
    admin_tok = admin_login["access_token"]
    print("[PASS] 2. Multi-role registration & JWT login")

    # 3. Verify unverified doctor/provider blocked, then Admin verifies them
    st, doc_me = request("GET", "/doctors/me/profile", token=doc_tok)
    assert st == 200 and doc_me["verified"] is False
    doctor_id = doc_me["doctor_id"]

    st, prov_me = request("GET", "/providers/me/profile", token=prov_tok)
    assert st == 200 and prov_me["verified"] is False
    provider_id = prov_me["provider_id"]

    st, _ = request("GET", "/doctors/me/patients", token=doc_tok)
    assert st == 403, f"Unverified doctor should get 403, got {st}"

    # Non-admin blocked from /admin/summary
    st, _ = request("GET", "/admin/summary", token=p1_tok)
    assert st == 403

    # Admin verifies doctor & provider
    st, v_doc = request("PATCH", f"/admin/doctors/{doctor_id}/verify", {"status": "verified", "notes": "E2E verified"}, token=admin_tok)
    assert st == 200 and v_doc["verified"] is True
    st, v_prov = request("PATCH", f"/admin/providers/{provider_id}/verify", {"status": "verified", "notes": "E2E verified"}, token=admin_tok)
    assert st == 200 and v_prov["verified"] is True
    print("[PASS] 3. Admin verification workflow & unverified RBAC enforcement")

    # 4. Patient profile update (including GPS coordinates)
    st, prof = request("PUT", "/patients/me/profile", {"city": "Indore", "latitude": 22.7533, "longitude": 75.8937}, token=p1_tok)
    assert st == 200 and prof["latitude"] == 22.7533
    print("[PASS] 4. Patient profile & optional GPS coordinates")

    # 5. Symptom assessment + mutual exclusivity + ML/SHAP prediction
    st, _ = request("POST", "/assessments/", {"age": 30, "symptoms": ["No symptoms", "Pelvic pain"]}, token=p1_tok)
    assert st == 400, "Mutual exclusivity check failed"

    st, sym_res = request("POST", "/assessments/", {"age": 30, "symptoms": ["Pelvic pain"], "duration": "2 weeks"}, token=p1_tok)
    assert st == 201 and sym_res["assessment_code"].startswith("CC-SYM-")

    st, ml_res = request("POST", "/assessments/ml-predict", {"age": 34, "num_sexual_partners": 2, "first_sexual_intercourse": 19, "num_pregnancies": 1, "smokes": 0, "hormonal_contraceptives": 1, "hormonal_contraceptives_years": 3, "stds": 0}, token=p1_tok)
    assert st == 201 and len(ml_res["shap_explanation"]) > 0 and "NOT a medical diagnosis" in ml_res["disclaimer"]
    ml_assessment_id = ml_res["assessment_id"]

    # Cross-patient isolation
    st, _ = request("GET", f"/assessments/{ml_assessment_id}", token=p2_tok)
    assert st == 403, f"Cross-patient assessment access should be 403, got {st}"
    print("[PASS] 5. Symptom screening, real ML + SHAP, and cross-patient isolation")

    # 6. Unauthorized doctor blocked before appointment; then Appointment + Reschedule + Patient Confirm + Complete
    _, p1_prof = request("GET", "/patients/me/profile", token=p1_tok)
    p1_id = p1_prof["patient_id"]
    st, _ = request("GET", f"/doctors/me/patients/{p1_id}", token=doc_tok)
    assert st == 403, "Doctor without care relationship should get 403"

    st, appt = request("POST", "/appointments/", {"doctor_id": doctor_id, "appointment_date": "2026-12-30T10:30:00", "reason": "E2E consultation"}, token=p1_tok)
    assert st == 201
    appt_id = appt["appointment_id"]

    # Reschedule -> Patient confirms rescheduled time -> Doctor completes
    st, resch = request("PATCH", f"/appointments/{appt_id}/status", {"status": "rescheduled", "rescheduled_date": "2026-12-31T11:30:00", "doctor_notes": "Moved to morning"}, token=doc_tok)
    assert st == 200 and resch["status"] == "rescheduled"

    st, conf = request("PATCH", f"/appointments/{appt_id}/status", {"status": "confirmed"}, token=p1_tok)
    assert st == 200 and conf["status"] == "confirmed"

    st, comp = request("PATCH", f"/appointments/{appt_id}/status", {"status": "completed"}, token=doc_tok)
    assert st == 200 and comp["status"] == "completed"
    print("[PASS] 6. Appointment booking, reschedule, patient confirm, and completion")

    # 7. Medical record upload + download + cross-patient 403 + doctor detail view
    st, up_res = multipart_upload(
        "/records/upload",
        p1_tok,
        {"record_type": "Pap Smear", "description": "E2E sample PDF", "title": "Pap Report E2E"},
        "e2e_report.pdf",
        b"%PDF-1.4\n%E2E Test PDF\n",
    )
    assert st == 201, f"Upload failed: {st} {up_res}"
    rec_id = up_res["record"]["id"]

    # Reject disallowed executable extension
    st, _ = multipart_upload(
        "/records/upload",
        p1_tok,
        {"record_type": "Test", "description": "Bad"},
        "bad.exe",
        b"MZ",
        content_type="application/octet-stream",
    )
    assert st == 400

    # Patient & authorized doctor can download; Patient 2 gets 403
    st, pdf_bytes = request("GET", f"/records/{rec_id}/download", token=p1_tok)
    assert st == 200 and pdf_bytes.startswith(b"%PDF-1.4")
    st, pdf_doc = request("GET", f"/records/{rec_id}/download", token=doc_tok)
    assert st == 200 and pdf_doc.startswith(b"%PDF-1.4")
    st, _ = request("GET", f"/records/{rec_id}/download", token=p2_tok)
    assert st == 403

    # Doctor clinical record + referral + patient detail view
    st, _ = request("POST", "/records/", {"patient_id": p1_id, "record_type": "Diagnosis", "description": "Routine follow-up", "diagnosis": "Normal screening", "prescription": "None"}, token=doc_tok)
    assert st == 201
    st, _ = request("POST", "/referrals/", {"patient_id": p1_id, "reason": "Colposcopy equipment evaluation", "urgency": "priority"}, token=doc_tok)
    assert st == 201
    st, detail = request("GET", f"/doctors/me/patients/{p1_id}", token=doc_tok)
    assert st == 200 and len(detail["medical_records"]) >= 2 and len(detail["referrals"]) >= 1 and len(detail["assessments"]) >= 2
    print("[PASS] 7. Medical records upload/download, clinical notes, referrals & doctor patient detail")

    # 8. Provider service catalog & booking lifecycle
    st, p_upd = request("PUT", "/providers/me/profile", {"offered_services": ["Home Sample Collection", "HPV Vaccination Visit"], "pricing_info": "Sample: ₹350"}, token=prov_tok)
    assert st == 200 and "HPV Vaccination Visit" in p_upd["provider"]["offered_services"]

    st, bk = request("POST", "/provider-bookings/", {"provider_id": provider_id, "service_type": "Home Sample Collection", "service_date": "2027-01-10", "service_address": "123 Demo Nagar, Indore"}, token=p1_tok)
    assert st == 201
    bk_id = bk["booking_id"]

    for next_st in ("confirmed", "in_progress", "completed"):
        st, upd = request("PATCH", f"/provider-bookings/{bk_id}/status", {"status": next_st}, token=prov_tok)
        assert st == 200 and upd["status"] == next_st
    print("[PASS] 8. Provider service catalog & booking lifecycle")

    # 9. Messaging & Notifications
    st, _ = request("POST", "/messages/", {"doctor_id": doctor_id, "body": "Hello Doctor, I uploaded my report."}, token=p1_tok)
    assert st == 201
    st, thread = request("GET", f"/messages/thread?patient_id={p1_id}", token=doc_tok)
    assert st == 200 and len(thread) == 1
    st, notifs = request("GET", "/notifications/my", token=doc_tok)
    assert st == 200 and len(notifs["notifications"]) >= 1
    print("[PASS] 9. Messaging & notifications")

    print("\nALL 9 END-TO-END TEST SUITES PASSED SUCCESSFULLY!")


if __name__ == "__main__":
    try:
        run_all()
    except AssertionError as exc:
        print(f"\n[FAIL] {exc}", file=sys.stderr)
        sys.exit(1)
    except Exception as exc:
        print(f"\n[ERROR] {exc}", file=sys.stderr)
        sys.exit(2)
