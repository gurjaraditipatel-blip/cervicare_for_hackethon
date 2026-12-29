import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    User,
    Doctor,
    Provider,
    Patient,
    Appointment,
    ServiceBooking,
    Assessment,
    MedicalRecord,
    HospitalReferral,
    Notification,
)
from ..dependencies import require_role, get_authorized_patient_ids_for_doctor

router = APIRouter(prefix="/dashboard", tags=["Role Dashboards"])


@router.get("/patient")
def patient_dashboard(
    db: Session = Depends(get_db),
    user: User = Depends(require_role("patient")),
):
    patient = db.query(Patient).filter(Patient.user_id == user.id).first()
    if not patient:
        raise HTTPException(404, "Patient profile not found")

    assessments_count = db.query(Assessment).filter(Assessment.patient_id == patient.id).count()
    appointments_count = db.query(Appointment).filter(Appointment.patient_id == patient.id).count()
    records_count = db.query(MedicalRecord).filter(MedicalRecord.patient_id == patient.id).count()
    bookings_count = db.query(ServiceBooking).filter(ServiceBooking.patient_id == patient.id).count()
    referrals_count = db.query(HospitalReferral).filter(HospitalReferral.patient_id == patient.id).count()
    unread_notifs = (
        db.query(Notification)
        .filter(Notification.user_id == user.id, Notification.is_read == False)
        .count()
    )
    last_assessment = (
        db.query(Assessment)
        .filter(Assessment.patient_id == patient.id)
        .order_by(Assessment.id.desc())
        .first()
    )

    return {
        "patient": {
            "id": patient.id,
            "name": user.name,
            "email": user.email,
            "age": patient.age,
            "city": patient.city,
        },
        "counts": {
            "assessments": assessments_count,
            "appointments": appointments_count,
            "medical_records": records_count,
            "service_bookings": bookings_count,
            "referrals": referrals_count,
            "unread_notifications": unread_notifs,
        },
        "latest_assessment": (
            {
                "assessment_id": last_assessment.id,
                "assessment_code": last_assessment.assessment_code,
                "assessment_type": last_assessment.assessment_type,
                "risk_level": last_assessment.risk_level,
                "created_at": last_assessment.created_at,
            }
            if last_assessment
            else None
        ),
    }


@router.get("/doctor")
def doctor_dashboard(
    db: Session = Depends(get_db),
    user: User = Depends(require_role("doctor")),
):
    doctor = db.query(Doctor).filter(Doctor.user_id == user.id).first()
    if not doctor:
        raise HTTPException(404, "Doctor profile not found")

    appointments = (
        db.query(Appointment, Patient, User)
        .join(Patient, Appointment.patient_id == Patient.id)
        .join(User, Patient.user_id == User.id)
        .filter(Appointment.doctor_id == doctor.id)
        .order_by(Appointment.id.desc())
        .all()
    )

    auth_patients = get_authorized_patient_ids_for_doctor(db, doctor.id)
    unread_notifs = (
        db.query(Notification)
        .filter(Notification.user_id == user.id, Notification.is_read == False)
        .count()
    )
    pending_count = sum(1 for ap, _, _ in appointments if ap.status == "pending")

    return {
        "doctor": {
            "id": doctor.id,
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
        },
        "total_appointments": len(appointments),
        "pending_appointments": pending_count,
        "total_patients": len(auth_patients),
        "unread_notifications": unread_notifs,
        "appointments": [
            {
                "id": ap.id,
                "patient_name": patient_user.name,
                "patient_id": patient.id,
                "patient_age": patient.age,
                "date": ap.appointment_date,
                "rescheduled_date": ap.rescheduled_date,
                "reason": ap.reason,
                "doctor_notes": ap.doctor_notes,
                "status": ap.status,
            }
            for ap, patient, patient_user in appointments
        ],
    }


@router.get("/provider")
def provider_dashboard(
    db: Session = Depends(get_db),
    user: User = Depends(require_role("provider")),
):
    provider = db.query(Provider).filter(Provider.user_id == user.id).first()
    if not provider:
        raise HTTPException(404, "Provider profile not found")

    bookings = (
        db.query(ServiceBooking, Patient, User)
        .join(Patient, ServiceBooking.patient_id == Patient.id)
        .join(User, Patient.user_id == User.id)
        .filter(ServiceBooking.provider_id == provider.id)
        .order_by(ServiceBooking.id.desc())
        .all()
    )

    unread_notifs = (
        db.query(Notification)
        .filter(Notification.user_id == user.id, Notification.is_read == False)
        .count()
    )
    pending_count = sum(1 for b, _, _ in bookings if b.status == "pending")
    completed_count = sum(1 for b, _, _ in bookings if b.status == "completed")

    return {
        "provider": {
            "id": provider.id,
            "name": user.name,
            "email": user.email,
            "service_type": provider.service_type,
            "organization_name": provider.organization_name,
            "location": provider.location,
            "mobile": provider.mobile,
            "availability": provider.availability,
            "description": provider.description,
            "offered_services": json.loads(provider.offered_services) if provider.offered_services and provider.offered_services.startswith("[") else ([s.strip() for s in provider.offered_services.split(",") if s.strip()] if provider.offered_services else []),
            "pricing_info": provider.pricing_info,
            "verified": provider.verified,
            "verification_status": provider.verification_status or ("verified" if provider.verified else "pending"),
            "verification_notes": provider.verification_notes,
        },
        "total_bookings": len(bookings),
        "pending_bookings": pending_count,
        "completed_bookings": completed_count,
        "unread_notifications": unread_notifs,
        "bookings": [
            {
                "id": booking.id,
                "patient_name": patient_user.name,
                "patient_id": patient.id,
                "contact_phone": booking.contact_phone or patient.mobile,
                "service_type": booking.service_type,
                "date": booking.service_date,
                "address": booking.service_address,
                "notes": booking.notes,
                "status": booking.status,
                "created_at": booking.created_at,
            }
            for booking, patient, patient_user in bookings
        ],
    }
