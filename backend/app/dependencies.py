from jose import jwt, JWTError
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from .config import JWT_SECRET, JWT_ALGORITHM
from .database import get_db
from . import models

security = HTTPBearer()


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
):
    if not JWT_SECRET:
        raise HTTPException(500, "Server authentication configuration error")
    try:
        payload = jwt.decode(
            credentials.credentials,
            JWT_SECRET,
            algorithms=[JWT_ALGORITHM],
        )
        user_id = int(payload["sub"])
    except (JWTError, ValueError, KeyError):
        raise HTTPException(401, "Invalid or expired token")

    user = (
        db.query(models.User)
        .filter(models.User.id == user_id, models.User.is_active == True)
        .first()
    )
    if not user:
        raise HTTPException(401, "User not found or inactive")
    return user


def require_role(*roles: str):
    def checker(user=Depends(get_current_user)):
        if user.role not in roles:
            raise HTTPException(403, "You are not authorized for this action")
        return user

    return checker


def ensure_verified_doctor(db: Session, user: models.User) -> models.Doctor:
    doctor = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
    if not doctor:
        raise HTTPException(404, "Doctor profile not found")
    if not doctor.verified:
        status_label = doctor.verification_status or "pending"
        raise HTTPException(
            403,
            f"Your doctor account is currently '{status_label}'. Protected clinical services are unlocked only after admin verification.",
        )
    return doctor


def ensure_verified_provider(db: Session, user: models.User) -> models.Provider:
    provider = db.query(models.Provider).filter(models.Provider.user_id == user.id).first()
    if not provider:
        raise HTTPException(404, "Provider profile not found")
    if not provider.verified:
        status_label = provider.verification_status or "pending"
        raise HTTPException(
            403,
            f"Your service provider account is currently '{status_label}'. Protected booking actions are unlocked only after admin verification.",
        )
    return provider


def doctor_has_care_relationship(
    db: Session, doctor_id: int, patient_id: int
) -> bool:
    """Enforce patient privacy: doctor can only access patients who have
    booked an appointment with them, share a referral, or have an existing
    medical record authored by them.
    """
    has_appt = (
        db.query(models.Appointment.id)
        .filter(
            models.Appointment.doctor_id == doctor_id,
            models.Appointment.patient_id == patient_id,
        )
        .first()
        is not None
    )
    if has_appt:
        return True

    has_ref = (
        db.query(models.HospitalReferral.id)
        .filter(
            models.HospitalReferral.doctor_id == doctor_id,
            models.HospitalReferral.patient_id == patient_id,
        )
        .first()
        is not None
    )
    if has_ref:
        return True

    has_record = (
        db.query(models.MedicalRecord.id)
        .filter(
            models.MedicalRecord.doctor_id == doctor_id,
            models.MedicalRecord.patient_id == patient_id,
        )
        .first()
        is not None
    )
    return has_record


def get_authorized_patient_ids_for_doctor(
    db: Session, doctor_id: int
) -> set[int]:
    appt_ids = {
        row[0]
        for row in db.query(models.Appointment.patient_id)
        .filter(models.Appointment.doctor_id == doctor_id)
        .distinct()
        .all()
    }
    ref_ids = {
        row[0]
        for row in db.query(models.HospitalReferral.patient_id)
        .filter(models.HospitalReferral.doctor_id == doctor_id)
        .distinct()
        .all()
    }
    rec_ids = {
        row[0]
        for row in db.query(models.MedicalRecord.patient_id)
        .filter(models.MedicalRecord.doctor_id == doctor_id)
        .distinct()
        .all()
    }
    return appt_ids | ref_ids | rec_ids
