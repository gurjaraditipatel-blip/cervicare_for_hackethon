from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..dependencies import get_current_user, ensure_verified_doctor, doctor_has_care_relationship
from .. import models
from ..schemas import MessageCreate
from ..services.notifications import create_notification

router = APIRouter(prefix="/messages", tags=["Patient-Doctor Communication"])


@router.get("/conversations")
def list_conversations(
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role == "patient":
        patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not patient:
            raise HTTPException(404, "Patient profile not found")
        # Show all doctors the patient has messaged OR booked an appointment with
        doc_ids_appt = {
            r[0]
            for r in db.query(models.Appointment.doctor_id)
            .filter(models.Appointment.patient_id == patient.id)
            .distinct()
            .all()
        }
        doc_ids_msg = {
            r[0]
            for r in db.query(models.Message.doctor_id)
            .filter(models.Message.patient_id == patient.id)
            .distinct()
            .all()
        }
        doc_ids = doc_ids_appt | doc_ids_msg
        if not doc_ids:
            return []

        convos = []
        for doc, d_user in (
            db.query(models.Doctor, models.User)
            .join(models.User, models.Doctor.user_id == models.User.id)
            .filter(models.Doctor.id.in_(doc_ids))
            .all()
        ):
            last_msg = (
                db.query(models.Message)
                .filter(
                    models.Message.patient_id == patient.id,
                    models.Message.doctor_id == doc.id,
                )
                .order_by(models.Message.id.desc())
                .first()
            )
            unread = (
                db.query(models.Message)
                .filter(
                    models.Message.patient_id == patient.id,
                    models.Message.doctor_id == doc.id,
                    models.Message.receiver_user_id == user.id,
                    models.Message.is_read == False,
                )
                .count()
            )
            convos.append({
                "patient_id": patient.id,
                "doctor_id": doc.id,
                "counterpart_name": d_user.name,
                "counterpart_detail": doc.specialization,
                "last_message": last_msg.body if last_msg else None,
                "last_message_at": last_msg.created_at if last_msg else None,
                "unread_count": unread,
            })
        return convos

    if user.role == "doctor":
        doctor = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
        if not doctor:
            raise HTTPException(404, "Doctor profile not found")
        pat_ids_appt = {
            r[0]
            for r in db.query(models.Appointment.patient_id)
            .filter(models.Appointment.doctor_id == doctor.id)
            .distinct()
            .all()
        }
        pat_ids_msg = {
            r[0]
            for r in db.query(models.Message.patient_id)
            .filter(models.Message.doctor_id == doctor.id)
            .distinct()
            .all()
        }
        pat_ids = pat_ids_appt | pat_ids_msg
        if not pat_ids:
            return []

        convos = []
        for pat, p_user in (
            db.query(models.Patient, models.User)
            .join(models.User, models.Patient.user_id == models.User.id)
            .filter(models.Patient.id.in_(pat_ids))
            .all()
        ):
            last_msg = (
                db.query(models.Message)
                .filter(
                    models.Message.patient_id == pat.id,
                    models.Message.doctor_id == doctor.id,
                )
                .order_by(models.Message.id.desc())
                .first()
            )
            unread = (
                db.query(models.Message)
                .filter(
                    models.Message.patient_id == pat.id,
                    models.Message.doctor_id == doctor.id,
                    models.Message.receiver_user_id == user.id,
                    models.Message.is_read == False,
                )
                .count()
            )
            convos.append({
                "patient_id": pat.id,
                "doctor_id": doctor.id,
                "counterpart_name": p_user.name,
                "counterpart_detail": f"Age {pat.age}" if pat.age else "Patient",
                "last_message": last_msg.body if last_msg else None,
                "last_message_at": last_msg.created_at if last_msg else None,
                "unread_count": unread,
            })
        return convos

    raise HTTPException(403, "Messaging is available for patients and doctors")


@router.get("/thread")
def get_message_thread(
    patient_id: int | None = Query(default=None),
    doctor_id: int | None = Query(default=None),
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role == "patient":
        patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not patient or not doctor_id:
            raise HTTPException(400, "doctor_id is required")
        target_patient_id = patient.id
        target_doctor_id = doctor_id
    elif user.role == "doctor":
        doctor = ensure_verified_doctor(db, user)
        if not patient_id:
            raise HTTPException(400, "patient_id is required")
        if not doctor_has_care_relationship(db, doctor.id, patient_id):
            raise HTTPException(403, "No authorized care relationship with this patient")
        target_patient_id = patient_id
        target_doctor_id = doctor.id
    else:
        raise HTTPException(403, "Not authorized")

    msgs = (
        db.query(models.Message)
        .filter(
            models.Message.patient_id == target_patient_id,
            models.Message.doctor_id == target_doctor_id,
        )
        .order_by(models.Message.id.asc())
        .all()
    )

    # Mark incoming messages as read
    changed = False
    for m in msgs:
        if m.receiver_user_id == user.id and not m.is_read:
            m.is_read = True
            changed = True
    if changed:
        db.commit()

    return [
        {
            "id": m.id,
            "sender_user_id": m.sender_user_id,
            "receiver_user_id": m.receiver_user_id,
            "is_mine": m.sender_user_id == user.id,
            "patient_id": m.patient_id,
            "doctor_id": m.doctor_id,
            "body": m.body,
            "is_read": m.is_read,
            "created_at": m.created_at,
        }
        for m in msgs
    ]


@router.post("/", status_code=201)
def send_message(
    data: MessageCreate,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    body = data.body.strip()
    if not body:
        raise HTTPException(400, "Message cannot be empty")

    if user.role == "patient":
        if not data.doctor_id:
            raise HTTPException(400, "doctor_id is required")
        patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        doctor = db.query(models.Doctor).filter(models.Doctor.id == data.doctor_id).first()
        if not patient or not doctor:
            raise HTTPException(404, "Patient or doctor not found")
        receiver_user_id = doctor.user_id
        target_patient_id = patient.id
        target_doctor_id = doctor.id
        sender_label = user.name
    elif user.role == "doctor":
        if not data.patient_id:
            raise HTTPException(400, "patient_id is required")
        doctor = ensure_verified_doctor(db, user)
        patient = db.query(models.Patient).filter(models.Patient.id == data.patient_id).first()
        if not patient:
            raise HTTPException(404, "Patient not found")
        if not doctor_has_care_relationship(db, doctor.id, patient.id):
            raise HTTPException(403, "No authorized care relationship with this patient")
        receiver_user_id = patient.user_id
        target_patient_id = patient.id
        target_doctor_id = doctor.id
        sender_label = f"Dr. {user.name}"
    else:
        raise HTTPException(403, "Messaging is available for patients and doctors")

    msg = models.Message(
        sender_user_id=user.id,
        receiver_user_id=receiver_user_id,
        patient_id=target_patient_id,
        doctor_id=target_doctor_id,
        body=body,
        is_read=False,
    )
    db.add(msg)
    db.flush()

    create_notification(
        db,
        user_id=receiver_user_id,
        title=f"New Message from {sender_label}",
        body=body[:140],
        category="message",
        reference_id=msg.id,
    )

    db.commit()
    db.refresh(msg)

    return {
        "id": msg.id,
        "sender_user_id": msg.sender_user_id,
        "receiver_user_id": msg.receiver_user_id,
        "is_mine": True,
        "patient_id": msg.patient_id,
        "doctor_id": msg.doctor_id,
        "body": msg.body,
        "is_read": msg.is_read,
        "created_at": msg.created_at,
    }
