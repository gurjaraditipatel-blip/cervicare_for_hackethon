from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..dependencies import require_role
from .. import models
from ..schemas import PatientProfileUpdate

router = APIRouter(prefix="/patients", tags=["Patients"])


@router.get("/me/profile")
def get_patient_profile(
    user: models.User = Depends(require_role("patient")),
    db: Session = Depends(get_db),
):
    patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
    if not patient:
        raise HTTPException(404, "Patient profile not found")

    assessments_count = (
        db.query(models.Assessment).filter(models.Assessment.patient_id == patient.id).count()
    )
    appointments_count = (
        db.query(models.Appointment).filter(models.Appointment.patient_id == patient.id).count()
    )
    records_count = (
        db.query(models.MedicalRecord).filter(models.MedicalRecord.patient_id == patient.id).count()
    )
    bookings_count = (
        db.query(models.ServiceBooking).filter(models.ServiceBooking.patient_id == patient.id).count()
    )

    return {
        "user_id": user.id,
        "patient_id": patient.id,
        "name": user.name,
        "email": user.email,
        "age": patient.age,
        "mobile": patient.mobile,
        "city": patient.city,
        "address": patient.address,
        "latitude": patient.latitude,
        "longitude": patient.longitude,
        "stats": {
            "assessments": assessments_count,
            "appointments": appointments_count,
            "medical_records": records_count,
            "service_bookings": bookings_count,
        },
    }


@router.put("/me/profile")
def update_patient_profile(
    data: PatientProfileUpdate,
    user: models.User = Depends(require_role("patient")),
    db: Session = Depends(get_db),
):
    patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
    if not patient:
        raise HTTPException(404, "Patient profile not found")

    if data.name is not None:
        user.name = data.name.strip()
    if data.age is not None:
        patient.age = data.age
    if data.mobile is not None:
        cleaned = data.mobile.strip()
        if cleaned and (not cleaned.isdigit() or len(cleaned) != 10):
            raise HTTPException(400, "Mobile number must be exactly 10 digits")
        patient.mobile = cleaned or None
    if data.city is not None:
        patient.city = data.city.strip() or None
    if data.address is not None:
        patient.address = data.address.strip() or None
    if data.latitude is not None:
        patient.latitude = data.latitude
    if data.longitude is not None:
        patient.longitude = data.longitude

    db.commit()
    db.refresh(user)
    db.refresh(patient)

    return {
        "message": "Profile updated successfully",
        "user_id": user.id,
        "patient_id": patient.id,
        "name": user.name,
        "email": user.email,
        "age": patient.age,
        "mobile": patient.mobile,
        "city": patient.city,
        "address": patient.address,
        "latitude": patient.latitude,
        "longitude": patient.longitude,
    }
