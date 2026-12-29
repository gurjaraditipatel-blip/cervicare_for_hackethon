from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from .. import models
from ..dependencies import require_role, get_current_user, ensure_verified_doctor
from ..schemas import AppointmentRequest, AppointmentStatusUpdate
from ..services.notifications import create_notification

router = APIRouter(prefix="/appointments", tags=["Appointments"])


def _parse_iso_datetime(value: str) -> str:
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).isoformat()
    except ValueError:
        raise HTTPException(
            400, "Date must be valid ISO format, e.g. 2026-12-28T10:30:00"
        )


@router.post("/", status_code=201)
def book_appointment(
    data: AppointmentRequest,
    user=Depends(require_role("patient")),
    db: Session = Depends(get_db),
):
    date_iso = _parse_iso_datetime(data.appointment_date)

    patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
    if not patient:
        raise HTTPException(404, "Patient profile not found")

    doctor = db.query(models.Doctor).filter(models.Doctor.id == data.doctor_id).first()
    if not doctor:
        raise HTTPException(404, "Doctor not found")
    if not doctor.verified:
        raise HTTPException(
            403,
            "This doctor is pending admin verification and cannot accept appointments yet.",
        )

    doc_user = db.query(models.User).filter(models.User.id == doctor.user_id).first()
    if not doc_user or not doc_user.is_active:
        raise HTTPException(404, "Doctor account is inactive")

    appointment = models.Appointment(
        patient_id=patient.id,
        doctor_id=doctor.id,
        appointment_date=date_iso,
        reason=data.reason.strip() if data.reason else None,
        status="pending",
    )
    db.add(appointment)
    db.flush()

    create_notification(
        db,
        user_id=doc_user.id,
        title="New Appointment Request",
        body=f"{user.name} requested an appointment for {date_iso[:16].replace('T', ' ')}.",
        category="appointment",
        reference_id=appointment.id,
    )

    db.commit()
    db.refresh(appointment)

    return {
        "message": "Appointment request saved and sent to the doctor.",
        "appointment_id": appointment.id,
        "doctor_id": doctor.id,
        "doctor_name": doc_user.name,
        "doctor_verified": doctor.verified,
        "appointment_date": appointment.appointment_date,
        "status": appointment.status,
    }


@router.get("/my")
def my_appointments(
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role == "patient":
        patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not patient:
            raise HTTPException(404, "Patient profile not found")
        rows = (
            db.query(models.Appointment, models.Doctor, models.User)
            .join(models.Doctor, models.Appointment.doctor_id == models.Doctor.id)
            .join(models.User, models.Doctor.user_id == models.User.id)
            .filter(models.Appointment.patient_id == patient.id)
            .order_by(models.Appointment.id.desc())
            .all()
        )
        return [
            {
                "id": ap.id,
                "patient_id": ap.patient_id,
                "doctor_id": ap.doctor_id,
                "doctor_user_id": doc_user.id,
                "doctor_name": doc_user.name,
                "doctor_specialization": doc.specialization,
                "doctor_location": doc.location,
                "doctor_clinic": doc.clinic_name,
                "doctor_verified": doc.verified,
                "appointment_date": ap.appointment_date,
                "rescheduled_date": ap.rescheduled_date,
                "reason": ap.reason,
                "doctor_notes": ap.doctor_notes,
                "status": ap.status,
                "created_at": ap.created_at,
            }
            for ap, doc, doc_user in rows
        ]

    if user.role == "doctor":
        doctor = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
        if not doctor:
            raise HTTPException(404, "Doctor profile not found")
        rows = (
            db.query(models.Appointment, models.Patient, models.User)
            .join(models.Patient, models.Appointment.patient_id == models.Patient.id)
            .join(models.User, models.Patient.user_id == models.User.id)
            .filter(models.Appointment.doctor_id == doctor.id)
            .order_by(models.Appointment.id.desc())
            .all()
        )
        return [
            {
                "id": ap.id,
                "patient_id": ap.patient_id,
                "patient_user_id": p_user.id,
                "patient_name": p_user.name,
                "patient_age": p.age,
                "patient_mobile": p.mobile,
                "patient_city": p.city,
                "doctor_id": ap.doctor_id,
                "appointment_date": ap.appointment_date,
                "rescheduled_date": ap.rescheduled_date,
                "reason": ap.reason,
                "doctor_notes": ap.doctor_notes,
                "status": ap.status,
                "created_at": ap.created_at,
            }
            for ap, p, p_user in rows
        ]

    raise HTTPException(403, "Appointments are not available for this role")


@router.patch("/{appointment_id}/status")
def update_appointment(
    appointment_id: int,
    data: AppointmentStatusUpdate,
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    appointment = db.query(models.Appointment).filter(models.Appointment.id == appointment_id).first()
    if not appointment:
        raise HTTPException(404, "Appointment not found")

    if user.role == "patient":
        patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not patient or appointment.patient_id != patient.id:
            raise HTTPException(403, "Not authorized to modify this appointment")
        doc = db.query(models.Doctor).filter(models.Doctor.id == appointment.doctor_id).first()
        if data.status == "cancelled":
            if appointment.status not in ("pending", "rescheduled", "confirmed"):
                raise HTTPException(400, "Only pending, rescheduled, or confirmed appointments can be cancelled")
            appointment.status = "cancelled"
            if doc:
                create_notification(
                    db,
                    user_id=doc.user_id,
                    title="Appointment Cancelled",
                    body=f"{user.name} cancelled appointment #{appointment.id}.",
                    category="appointment",
                    reference_id=appointment.id,
                )
        elif data.status == "confirmed":
            if appointment.status != "rescheduled":
                raise HTTPException(400, "Patients can only confirm a rescheduled appointment time")
            if appointment.rescheduled_date:
                appointment.appointment_date = appointment.rescheduled_date
            appointment.status = "confirmed"
            if doc:
                create_notification(
                    db,
                    user_id=doc.user_id,
                    title="Rescheduled Time Confirmed",
                    body=f"{user.name} confirmed the rescheduled time for appointment #{appointment.id}.",
                    category="appointment",
                    reference_id=appointment.id,
                )
        else:
            raise HTTPException(403, "Patients may only confirm rescheduled visits or cancel appointments")

    elif user.role == "doctor":
        doctor = ensure_verified_doctor(db, user)
        if appointment.doctor_id != doctor.id:
            raise HTTPException(403, "Not authorized to modify this appointment")
        allowed = {"confirmed", "rejected", "rescheduled", "completed", "cancelled"}
        if data.status not in allowed:
            raise HTTPException(400, f"Invalid appointment status. Allowed: {sorted(allowed)}")

        if data.status == "rescheduled":
            if not data.rescheduled_date:
                raise HTTPException(400, "rescheduled_date is required when rescheduling")
            appointment.rescheduled_date = _parse_iso_datetime(data.rescheduled_date)

        appointment.status = data.status
        if data.doctor_notes is not None:
            appointment.doctor_notes = data.doctor_notes.strip() or None

        patient = db.query(models.Patient).filter(models.Patient.id == appointment.patient_id).first()
        if patient:
            create_notification(
                db,
                user_id=patient.user_id,
                title=f"Appointment {data.status.capitalize()}",
                body=f"Dr. {user.name} updated appointment #{appointment.id} to {data.status}.",
                category="appointment",
                reference_id=appointment.id,
            )
    else:
        raise HTTPException(403, "Not authorized")

    db.commit()
    db.refresh(appointment)

    return {
        "message": f"Appointment {appointment.status}",
        "appointment_id": appointment.id,
        "status": appointment.status,
        "rescheduled_date": appointment.rescheduled_date,
        "doctor_notes": appointment.doctor_notes,
    }
