from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..dependencies import require_role
from .. import models
from ..services.notifications import create_notification

router = APIRouter(prefix="/admin", tags=["Admin Verification"])


class VerificationDecision(BaseModel):
    status: str = Field(pattern="^(pending|verified|rejected)$")
    notes: str | None = Field(default=None, max_length=1000)


@router.get("/summary")
def admin_summary(
    user: models.User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    doctors = db.query(models.Doctor).all()
    providers = db.query(models.Provider).all()
    return {
        "admin_name": user.name,
        "users_total": db.query(models.User).count(),
        "patients_total": db.query(models.Patient).count(),
        "assessments_total": db.query(models.Assessment).count(),
        "appointments_total": db.query(models.Appointment).count(),
        "bookings_total": db.query(models.ServiceBooking).count(),
        "doctors": {
            "total": len(doctors),
            "verified": sum(1 for d in doctors if d.verified),
            "pending": sum(1 for d in doctors if (d.verification_status or ("verified" if d.verified else "pending")) == "pending"),
            "rejected": sum(1 for d in doctors if d.verification_status == "rejected"),
        },
        "providers": {
            "total": len(providers),
            "verified": sum(1 for p in providers if p.verified),
            "pending": sum(1 for p in providers if (p.verification_status or ("verified" if p.verified else "pending")) == "pending"),
            "rejected": sum(1 for p in providers if p.verification_status == "rejected"),
        },
    }


@router.get("/doctors")
def list_all_doctors(
    user: models.User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(models.Doctor, models.User)
        .join(models.User, models.Doctor.user_id == models.User.id)
        .order_by(models.Doctor.verified.asc(), models.Doctor.id.desc())
        .all()
    )
    return [
        {
            "doctor_id": d.id,
            "user_id": u.id,
            "name": u.name,
            "email": u.email,
            "specialization": d.specialization,
            "qualification": d.qualification,
            "registration_number": d.registration_number,
            "clinic_name": d.clinic_name,
            "location": d.location,
            "mobile": d.mobile,
            "availability": d.availability,
            "consultation_fee": d.consultation_fee,
            "verified": d.verified,
            "verification_status": d.verification_status or ("verified" if d.verified else "pending"),
            "verification_notes": d.verification_notes,
            "created_at": u.created_at,
        }
        for d, u in rows
    ]


@router.patch("/doctors/{doctor_id}/verify")
def verify_doctor(
    doctor_id: int,
    data: VerificationDecision,
    user: models.User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    doctor = db.query(models.Doctor).filter(models.Doctor.id == doctor_id).first()
    if not doctor:
        raise HTTPException(404, "Doctor not found")

    doctor.verification_status = data.status
    doctor.verified = data.status == "verified"
    doctor.verification_notes = data.notes.strip() if data.notes else None

    create_notification(
        db,
        user_id=doctor.user_id,
        title=f"Doctor Verification: {data.status.capitalize()}",
        body=(
            f"Your doctor account review status is now '{data.status}'."
            + (f" Notes: {doctor.verification_notes}" if doctor.verification_notes else "")
        ),
        category="verification",
        reference_id=doctor.id,
    )
    db.commit()
    db.refresh(doctor)

    return {
        "message": f"Doctor verification updated to {data.status}",
        "doctor_id": doctor.id,
        "verified": doctor.verified,
        "verification_status": doctor.verification_status,
        "verification_notes": doctor.verification_notes,
    }


@router.get("/providers")
def list_all_providers(
    user: models.User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(models.Provider, models.User)
        .join(models.User, models.Provider.user_id == models.User.id)
        .order_by(models.Provider.verified.asc(), models.Provider.id.desc())
        .all()
    )
    return [
        {
            "provider_id": p.id,
            "user_id": u.id,
            "name": u.name,
            "email": u.email,
            "service_type": p.service_type,
            "organization_name": p.organization_name,
            "location": p.location,
            "mobile": p.mobile,
            "availability": p.availability,
            "description": p.description,
            "verified": p.verified,
            "verification_status": p.verification_status or ("verified" if p.verified else "pending"),
            "verification_notes": p.verification_notes,
            "created_at": u.created_at,
        }
        for p, u in rows
    ]


@router.patch("/providers/{provider_id}/verify")
def verify_provider(
    provider_id: int,
    data: VerificationDecision,
    user: models.User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    provider = db.query(models.Provider).filter(models.Provider.id == provider_id).first()
    if not provider:
        raise HTTPException(404, "Service provider not found")

    provider.verification_status = data.status
    provider.verified = data.status == "verified"
    provider.verification_notes = data.notes.strip() if data.notes else None

    create_notification(
        db,
        user_id=provider.user_id,
        title=f"Provider Verification: {data.status.capitalize()}",
        body=(
            f"Your service provider account review status is now '{data.status}'."
            + (f" Notes: {provider.verification_notes}" if provider.verification_notes else "")
        ),
        category="verification",
        reference_id=provider.id,
    )
    db.commit()
    db.refresh(provider)

    return {
        "message": f"Provider verification updated to {data.status}",
        "provider_id": provider.id,
        "verified": provider.verified,
        "verification_status": provider.verification_status,
        "verification_notes": provider.verification_notes,
    }
