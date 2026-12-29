from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..dependencies import get_current_user, ensure_verified_doctor, doctor_has_care_relationship
from .. import models
from ..schemas import ReferralCreate, ReferralStatusUpdate
from ..services.notifications import create_notification

router = APIRouter(prefix="/referrals", tags=["Government Hospital Referrals"])


def _serialize_referral(ref: models.HospitalReferral, doctor_name: str | None = None, patient_name: str | None = None):
    return {
        "id": ref.id,
        "patient_id": ref.patient_id,
        "patient_name": patient_name,
        "doctor_id": ref.doctor_id,
        "doctor_name": doctor_name,
        "assessment_id": ref.assessment_id,
        "recommended_facility_type": ref.recommended_facility_type,
        "hospital_name": ref.hospital_name,
        "reason": ref.reason,
        "recommended_tests": ref.recommended_tests,
        "urgency": ref.urgency,
        "status": ref.status,
        "notes": ref.notes,
        "created_at": ref.created_at,
        "note": (
            "Hospital names and confirmed slots are never auto-generated. "
            "Please visit a government district hospital or authorized gynecology "
            "center with this referral summary for colposcopy, biopsy, or imaging."
        ),
    }


@router.post("/", status_code=201)
def create_referral(
    data: ReferralCreate,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.urgency not in ("routine", "priority", "urgent"):
        raise HTTPException(400, "Urgency must be routine, priority, or urgent")

    doctor_id = None
    if user.role == "patient":
        patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not patient:
            raise HTTPException(404, "Patient profile not found")
        target_patient_id = patient.id
        status = "requested"
    elif user.role == "doctor":
        if not data.patient_id:
            raise HTTPException(400, "patient_id is required when a doctor creates a referral")
        doctor = ensure_verified_doctor(db, user)
        if not doctor_has_care_relationship(db, doctor.id, data.patient_id):
            raise HTTPException(403, "No authorized care relationship with this patient")
        target_patient_id = data.patient_id
        doctor_id = doctor.id
        status = "recommended"
    else:
        raise HTTPException(403, "Not authorized to create referrals")

    ref = models.HospitalReferral(
        patient_id=target_patient_id,
        doctor_id=doctor_id,
        assessment_id=data.assessment_id,
        recommended_facility_type=data.recommended_facility_type.strip(),
        hospital_name=data.hospital_name.strip() if data.hospital_name else None,
        reason=data.reason.strip(),
        recommended_tests=data.recommended_tests.strip() if data.recommended_tests else None,
        urgency=data.urgency,
        status=status,
        notes=data.notes.strip() if data.notes else None,
    )
    db.add(ref)
    db.flush()

    if user.role == "doctor":
        p = db.query(models.Patient).filter(models.Patient.id == target_patient_id).first()
        if p:
            create_notification(
                db,
                user_id=p.user_id,
                title="Hospital Referral Recommended",
                body=f"Dr. {user.name} issued a referral for hospital-based diagnostic evaluation.",
                category="referral",
                reference_id=ref.id,
            )

    db.commit()
    db.refresh(ref)
    return {"message": "Referral saved", "referral": _serialize_referral(ref, user.name if doctor_id else None)}


@router.get("/my")
def list_my_referrals(
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role == "patient":
        patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not patient:
            raise HTTPException(404, "Patient profile not found")
        refs = (
            db.query(models.HospitalReferral)
            .filter(models.HospitalReferral.patient_id == patient.id)
            .order_by(models.HospitalReferral.id.desc())
            .all()
        )
    elif user.role == "doctor":
        doctor = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
        if not doctor:
            raise HTTPException(404, "Doctor profile not found")
        refs = (
            db.query(models.HospitalReferral)
            .filter(models.HospitalReferral.doctor_id == doctor.id)
            .order_by(models.HospitalReferral.id.desc())
            .all()
        )
    else:
        raise HTTPException(403, "Referrals not available for this role")

    doc_names = {}
    pat_names = {}
    doc_ids = {r.doctor_id for r in refs if r.doctor_id}
    pat_ids = {r.patient_id for r in refs}
    if doc_ids:
        for d, u in (
            db.query(models.Doctor, models.User)
            .join(models.User, models.Doctor.user_id == models.User.id)
            .filter(models.Doctor.id.in_(doc_ids))
            .all()
        ):
            doc_names[d.id] = u.name
    if pat_ids:
        for p, u in (
            db.query(models.Patient, models.User)
            .join(models.User, models.Patient.user_id == models.User.id)
            .filter(models.Patient.id.in_(pat_ids))
            .all()
        ):
            pat_names[p.id] = u.name

    return [
        _serialize_referral(r, doc_names.get(r.doctor_id), pat_names.get(r.patient_id))
        for r in refs
    ]


@router.patch("/{referral_id}/status")
def update_referral_status(
    referral_id: int,
    data: ReferralStatusUpdate,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    allowed = {"requested", "recommended", "scheduled", "completed", "cancelled"}
    if data.status not in allowed:
        raise HTTPException(400, f"Invalid status. Allowed: {sorted(allowed)}")

    ref = db.query(models.HospitalReferral).filter(models.HospitalReferral.id == referral_id).first()
    if not ref:
        raise HTTPException(404, "Referral not found")

    if user.role == "patient":
        patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not patient or ref.patient_id != patient.id:
            raise HTTPException(403, "Not authorized")
    elif user.role == "doctor":
        doctor = ensure_verified_doctor(db, user)
        if ref.doctor_id != doctor.id:
            raise HTTPException(403, "Not authorized")
    else:
        raise HTTPException(403, "Not authorized")

    ref.status = data.status
    if data.hospital_name is not None:
        ref.hospital_name = data.hospital_name.strip() or None
    if data.notes is not None:
        ref.notes = data.notes.strip() or None

    db.commit()
    db.refresh(ref)
    return {"message": "Referral updated", "referral": _serialize_referral(ref)}
