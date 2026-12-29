import json
import math
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..dependencies import (
    require_role,
    ensure_verified_doctor,
    doctor_has_care_relationship,
    get_authorized_patient_ids_for_doctor,
)
from .. import models
from ..schemas import DoctorProfileUpdate

router = APIRouter(prefix="/doctors", tags=["Doctors"])


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = (
        math.sin(dphi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    )
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 1)


def _serialize_doctor(doctor: models.Doctor, user: models.User, lat: float | None = None, lon: float | None = None):
    distance_km = None
    if (
        lat is not None
        and lon is not None
        and doctor.latitude is not None
        and doctor.longitude is not None
    ):
        distance_km = _haversine_km(lat, lon, doctor.latitude, doctor.longitude)

    return {
        "doctor_id": doctor.id,
        "user_id": user.id,
        "name": user.name,
        "email": user.email,
        "specialization": doctor.specialization,
        "qualification": doctor.qualification,
        "registration_number": doctor.registration_number,
        "clinic_name": doctor.clinic_name,
        "location": doctor.location,
        "mobile": doctor.mobile,
        "availability": doctor.availability,
        "consultation_fee": doctor.consultation_fee,
        "bio": doctor.bio,
        "verified": doctor.verified,
        "verification_status": doctor.verification_status or ("verified" if doctor.verified else "pending"),
        "verification_notes": doctor.verification_notes,
        "latitude": doctor.latitude,
        "longitude": doctor.longitude,
        "distance_km": distance_km,
    }


@router.get("/")
def list_doctors(
    city: str | None = Query(default=None),
    search: str | None = Query(default=None),
    verified_only: bool = Query(default=False),
    lat: float | None = Query(default=None, ge=-90, le=90),
    lon: float | None = Query(default=None, ge=-180, le=180),
    db: Session = Depends(get_db),
):
    q = (
        db.query(models.Doctor, models.User)
        .join(models.User, models.Doctor.user_id == models.User.id)
        .filter(models.User.is_active == True)
    )
    if verified_only:
        q = q.filter(models.Doctor.verified == True)

    rows = q.all()
    results = []
    for doctor, user in rows:
        if city:
            loc = (doctor.location or "").lower()
            clinic = (doctor.clinic_name or "").lower()
            if city.lower() not in loc and city.lower() not in clinic:
                continue
        if search:
            term = search.lower()
            hay = " ".join([
                user.name or "",
                doctor.specialization or "",
                doctor.qualification or "",
                doctor.clinic_name or "",
                doctor.location or "",
            ]).lower()
            if term not in hay:
                continue
        results.append(_serialize_doctor(doctor, user, lat, lon))

    # Sort: verified first, then distance (if available), then name
    results.sort(
        key=lambda d: (
            0 if d["verified"] else 1,
            d["distance_km"] if d["distance_km"] is not None else 999999,
            (d["name"] or "").lower(),
        )
    )
    return results


@router.get("/me/profile")
def get_my_doctor_profile(
    user: models.User = Depends(require_role("doctor")),
    db: Session = Depends(get_db),
):
    doctor = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
    if not doctor:
        raise HTTPException(404, "Doctor profile not found")
    return _serialize_doctor(doctor, user)


@router.put("/me/profile")
def update_my_doctor_profile(
    data: DoctorProfileUpdate,
    user: models.User = Depends(require_role("doctor")),
    db: Session = Depends(get_db),
):
    doctor = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
    if not doctor:
        raise HTTPException(404, "Doctor profile not found")

    if data.name is not None:
        user.name = data.name.strip()
    if data.specialization is not None:
        doctor.specialization = data.specialization.strip()
    if data.qualification is not None:
        doctor.qualification = data.qualification.strip() or None
    if data.registration_number is not None:
        doctor.registration_number = data.registration_number.strip() or None
    if data.clinic_name is not None:
        doctor.clinic_name = data.clinic_name.strip() or None
    if data.location is not None:
        doctor.location = data.location.strip() or None
    if data.mobile is not None:
        doctor.mobile = data.mobile.strip() or None
    if data.availability is not None:
        doctor.availability = data.availability.strip() or None
    if data.consultation_fee is not None:
        doctor.consultation_fee = data.consultation_fee.strip() or None
    if data.bio is not None:
        doctor.bio = data.bio.strip() or None
    if data.latitude is not None:
        doctor.latitude = data.latitude
    if data.longitude is not None:
        doctor.longitude = data.longitude

    db.commit()
    db.refresh(user)
    db.refresh(doctor)
    return {"message": "Doctor profile updated", "doctor": _serialize_doctor(doctor, user)}


@router.get("/me/patients")
def list_authorized_patients(
    user: models.User = Depends(require_role("doctor")),
    db: Session = Depends(get_db),
):
    """Privacy-preserving: returns ONLY patients who have an active care
    relationship (appointment, referral, or authored record) with this doctor.
    """
    doctor = ensure_verified_doctor(db, user)

    patient_ids = get_authorized_patient_ids_for_doctor(db, doctor.id)
    if not patient_ids:
        return []

    rows = (
        db.query(models.Patient, models.User)
        .join(models.User, models.Patient.user_id == models.User.id)
        .filter(models.Patient.id.in_(patient_ids))
        .all()
    )

    result = []
    for patient, p_user in rows:
        appts_count = (
            db.query(models.Appointment)
            .filter(
                models.Appointment.doctor_id == doctor.id,
                models.Appointment.patient_id == patient.id,
            )
            .count()
        )
        assess_count = (
            db.query(models.Assessment)
            .filter(models.Assessment.patient_id == patient.id)
            .count()
        )
        records_count = (
            db.query(models.MedicalRecord)
            .filter(models.MedicalRecord.patient_id == patient.id)
            .count()
        )
        result.append({
            "patient_id": patient.id,
            "user_id": p_user.id,
            "name": p_user.name,
            "email": p_user.email,
            "age": patient.age,
            "mobile": patient.mobile,
            "city": patient.city,
            "appointments_count": appts_count,
            "assessments_count": assess_count,
            "medical_records_count": records_count,
        })
    return result


@router.get("/me/patients/{patient_id}")
def get_authorized_patient_detail(
    patient_id: int,
    user: models.User = Depends(require_role("doctor")),
    db: Session = Depends(get_db),
):
    doctor = ensure_verified_doctor(db, user)

    if not doctor_has_care_relationship(db, doctor.id, patient_id):
        raise HTTPException(
            403,
            "Access denied. Patient must have an appointment or authorized care relationship with you.",
        )

    row = (
        db.query(models.Patient, models.User)
        .join(models.User, models.Patient.user_id == models.User.id)
        .filter(models.Patient.id == patient_id)
        .first()
    )
    if not row:
        raise HTTPException(404, "Patient not found")
    patient, p_user = row

    assessments = (
        db.query(models.Assessment)
        .filter(models.Assessment.patient_id == patient.id)
        .order_by(models.Assessment.id.desc())
        .all()
    )
    records = (
        db.query(models.MedicalRecord)
        .filter(models.MedicalRecord.patient_id == patient.id)
        .order_by(models.MedicalRecord.id.desc())
        .all()
    )
    appointments = (
        db.query(models.Appointment)
        .filter(
            models.Appointment.patient_id == patient.id,
            models.Appointment.doctor_id == doctor.id,
        )
        .order_by(models.Appointment.id.desc())
        .all()
    )
    referrals = (
        db.query(models.HospitalReferral)
        .filter(models.HospitalReferral.patient_id == patient.id)
        .order_by(models.HospitalReferral.id.desc())
        .all()
    )

    doc_ids = {r.doctor_id for r in records if r.doctor_id} | {rf.doctor_id for rf in referrals if rf.doctor_id}
    doc_names = {}
    if doc_ids:
        for d_obj, u_obj in (
            db.query(models.Doctor, models.User)
            .join(models.User, models.Doctor.user_id == models.User.id)
            .filter(models.Doctor.id.in_(doc_ids))
            .all()
        ):
            doc_names[d_obj.id] = u_obj.name

    return {
        "patient": {
            "patient_id": patient.id,
            "user_id": p_user.id,
            "name": p_user.name,
            "email": p_user.email,
            "age": patient.age,
            "mobile": patient.mobile,
            "city": patient.city,
            "address": patient.address,
        },
        "assessments": [
            {
                "assessment_id": a.id,
                "assessment_code": a.assessment_code,
                "assessment_type": a.assessment_type or "symptom",
                "age": a.age,
                "symptoms": json.loads(a.symptoms) if a.symptoms else [],
                "duration": a.duration,
                "guidance": a.result,
                "risk_level": a.risk_level,
                "ml_probability": a.ml_probability,
                "ml_model_version": a.ml_model_version,
                "shap_explanation": json.loads(a.shap_explanation_json) if a.shap_explanation_json else None,
                "created_at": a.created_at,
            }
            for a in assessments
        ],
        "medical_records": [
            {
                "id": r.id,
                "title": r.title,
                "record_type": r.record_type,
                "description": r.description,
                "report_date": r.report_date,
                "diagnosis": r.diagnosis,
                "prescription": r.prescription,
                "treatment_plan": r.treatment_plan,
                "recommended_tests": r.recommended_tests,
                "follow_up_date": r.follow_up_date,
                "file_name": r.file_name,
                "mime_type": r.mime_type,
                "has_file": bool(r.file_path),
                "doctor_id": r.doctor_id,
                "doctor_name": doc_names.get(r.doctor_id),
                "created_at": r.created_at,
            }
            for r in records
        ],
        "appointments": [
            {
                "id": ap.id,
                "appointment_date": ap.appointment_date,
                "rescheduled_date": ap.rescheduled_date,
                "reason": ap.reason,
                "status": ap.status,
                "doctor_notes": ap.doctor_notes,
            }
            for ap in appointments
        ],
        "referrals": [
            {
                "id": ref.id,
                "recommended_facility_type": ref.recommended_facility_type,
                "hospital_name": ref.hospital_name,
                "reason": ref.reason,
                "recommended_tests": ref.recommended_tests,
                "urgency": ref.urgency,
                "status": ref.status,
                "notes": ref.notes,
                "doctor_id": ref.doctor_id,
                "doctor_name": doc_names.get(ref.doctor_id),
                "created_at": ref.created_at,
            }
            for ref in referrals
        ],
    }


@router.get("/{doctor_id}")
def get_doctor_detail(doctor_id: int, db: Session = Depends(get_db)):
    row = (
        db.query(models.Doctor, models.User)
        .join(models.User, models.Doctor.user_id == models.User.id)
        .filter(models.Doctor.id == doctor_id, models.User.is_active == True)
        .first()
    )
    if not row:
        raise HTTPException(404, "Doctor not found")
    return _serialize_doctor(row[0], row[1])
