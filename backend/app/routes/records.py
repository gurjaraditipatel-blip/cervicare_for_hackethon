import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ..config import (
    UPLOADS_DIR,
    MAX_UPLOAD_BYTES,
    ALLOWED_UPLOAD_EXTENSIONS,
    ALLOWED_UPLOAD_MIME_TYPES,
)
from ..database import get_db
from ..dependencies import get_current_user, ensure_verified_doctor, doctor_has_care_relationship
from .. import models
from ..schemas import MedicalRecordCreate
from ..services.notifications import create_notification

router = APIRouter(prefix="/records", tags=["Medical Records"])


def _serialize_record(rec: models.MedicalRecord, doctor_name: str | None = None) -> dict:
    return {
        "id": rec.id,
        "patient_id": rec.patient_id,
        "doctor_id": rec.doctor_id,
        "doctor_name": doctor_name,
        "title": rec.title or rec.record_type,
        "record_type": rec.record_type,
        "description": rec.description,
        "report_date": rec.report_date,
        "diagnosis": rec.diagnosis,
        "prescription": rec.prescription,
        "treatment_plan": rec.treatment_plan,
        "recommended_tests": rec.recommended_tests,
        "follow_up_date": rec.follow_up_date,
        "file_name": rec.file_name,
        "mime_type": rec.mime_type,
        "has_file": bool(rec.file_path),
        "created_at": rec.created_at,
    }


def _check_record_access(db: Session, user: models.User, record: models.MedicalRecord):
    if user.role == "patient":
        patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not patient or record.patient_id != patient.id:
            raise HTTPException(403, "Access denied to this medical record")
        return
    if user.role == "doctor":
        doctor = ensure_verified_doctor(db, user)
        if not doctor_has_care_relationship(db, doctor.id, record.patient_id):
            raise HTTPException(403, "Access denied: no authorized care relationship")
        return
    raise HTTPException(403, "Not authorized")


@router.get("/my")
def list_my_records(
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role == "patient":
        patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not patient:
            raise HTTPException(404, "Patient profile not found")
        records = (
            db.query(models.MedicalRecord)
            .filter(models.MedicalRecord.patient_id == patient.id)
            .order_by(models.MedicalRecord.id.desc())
            .all()
        )
    elif user.role == "doctor":
        doctor = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
        if not doctor:
            raise HTTPException(404, "Doctor profile not found")
        records = (
            db.query(models.MedicalRecord)
            .filter(models.MedicalRecord.doctor_id == doctor.id)
            .order_by(models.MedicalRecord.id.desc())
            .all()
        )
    else:
        raise HTTPException(403, "Medical records are not available for this role")

    doc_ids = {r.doctor_id for r in records if r.doctor_id}
    doc_names = {}
    if doc_ids:
        for d, u in (
            db.query(models.Doctor, models.User)
            .join(models.User, models.Doctor.user_id == models.User.id)
            .filter(models.Doctor.id.in_(doc_ids))
            .all()
        ):
            doc_names[d.id] = u.name

    return [_serialize_record(r, doc_names.get(r.doctor_id)) for r in records]


@router.post("/", status_code=201)
def create_record(
    data: MedicalRecordCreate,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doctor_id = None
    if user.role == "patient":
        patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not patient:
            raise HTTPException(404, "Patient profile not found")
        target_patient_id = patient.id
    elif user.role == "doctor":
        if not data.patient_id:
            raise HTTPException(400, "patient_id is required when a doctor adds a record")
        doctor = ensure_verified_doctor(db, user)
        if not doctor_has_care_relationship(db, doctor.id, data.patient_id):
            raise HTTPException(
                403,
                "Cannot add record: patient has no appointment or authorized care relationship with you.",
            )
        target_patient_id = data.patient_id
        doctor_id = doctor.id
    else:
        raise HTTPException(403, "Not authorized to create medical records")

    record = models.MedicalRecord(
        patient_id=target_patient_id,
        doctor_id=doctor_id,
        title=data.title.strip() if data.title else data.record_type.strip(),
        record_type=data.record_type.strip(),
        description=data.description.strip(),
        report_date=data.report_date.strip() if data.report_date else None,
        diagnosis=data.diagnosis.strip() if data.diagnosis else None,
        prescription=data.prescription.strip() if data.prescription else None,
        treatment_plan=data.treatment_plan.strip() if data.treatment_plan else None,
        recommended_tests=data.recommended_tests.strip() if data.recommended_tests else None,
        follow_up_date=data.follow_up_date.strip() if data.follow_up_date else None,
        uploaded_by_user_id=user.id,
    )
    db.add(record)
    db.flush()

    if user.role == "doctor":
        p = db.query(models.Patient).filter(models.Patient.id == target_patient_id).first()
        if p:
            create_notification(
                db,
                user_id=p.user_id,
                title="New Medical Record Added",
                body=f"Dr. {user.name} added '{record.title}' to your medical records.",
                category="medical_record",
                reference_id=record.id,
            )

    db.commit()
    db.refresh(record)
    return {"message": "Medical record saved", "record": _serialize_record(record, user.name if doctor_id else None)}


@router.post("/upload", status_code=201)
async def upload_record_with_file(
    record_type: str = Form(...),
    description: str = Form(...),
    title: str | None = Form(default=None),
    report_date: str | None = Form(default=None),
    patient_id: int | None = Form(default=None),
    diagnosis: str | None = Form(default=None),
    prescription: str | None = Form(default=None),
    treatment_plan: str | None = Form(default=None),
    recommended_tests: str | None = Form(default=None),
    follow_up_date: str | None = Form(default=None),
    file: UploadFile = File(...),
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doctor_id = None
    if user.role == "patient":
        patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not patient:
            raise HTTPException(404, "Patient profile not found")
        target_patient_id = patient.id
    elif user.role == "doctor":
        if not patient_id:
            raise HTTPException(400, "patient_id is required")
        doctor = ensure_verified_doctor(db, user)
        if not doctor_has_care_relationship(db, doctor.id, patient_id):
            raise HTTPException(403, "No authorized care relationship with this patient")
        target_patient_id = patient_id
        doctor_id = doctor.id
    else:
        raise HTTPException(403, "Not authorized")

    orig_name = Path(file.filename or "report").name
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_UPLOAD_EXTENSIONS:
        raise HTTPException(400, f"Unsupported file type. Allowed: {sorted(ALLOWED_UPLOAD_EXTENSIONS)}")

    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "File exceeds maximum allowed size of 10 MB")
    if len(content) == 0:
        raise HTTPException(400, "Uploaded file is empty")

    if file.content_type and file.content_type not in ALLOWED_UPLOAD_MIME_TYPES:
        raise HTTPException(400, "Unsupported content type")

    safe_filename = f"{uuid.uuid4().hex}{ext}"
    dest = UPLOADS_DIR / safe_filename
    dest.write_bytes(content)

    record = models.MedicalRecord(
        patient_id=target_patient_id,
        doctor_id=doctor_id,
        title=(title or record_type).strip(),
        record_type=record_type.strip(),
        description=description.strip(),
        report_date=report_date.strip() if report_date else None,
        diagnosis=diagnosis.strip() if diagnosis else None,
        prescription=prescription.strip() if prescription else None,
        treatment_plan=treatment_plan.strip() if treatment_plan else None,
        recommended_tests=recommended_tests.strip() if recommended_tests else None,
        follow_up_date=follow_up_date.strip() if follow_up_date else None,
        file_name=orig_name[:255],
        file_path=safe_filename,
        mime_type=file.content_type or "application/octet-stream",
        uploaded_by_user_id=user.id,
    )
    db.add(record)
    db.flush()

    if user.role == "doctor":
        p = db.query(models.Patient).filter(models.Patient.id == target_patient_id).first()
        if p:
            create_notification(
                db,
                user_id=p.user_id,
                title="New Report Uploaded",
                body=f"Dr. {user.name} uploaded report '{orig_name}'.",
                category="medical_record",
                reference_id=record.id,
            )

    db.commit()
    db.refresh(record)
    return {"message": "Report uploaded securely", "record": _serialize_record(record, user.name if doctor_id else None)}


@router.get("/{record_id}/download")
def download_record_file(
    record_id: int,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = db.query(models.MedicalRecord).filter(models.MedicalRecord.id == record_id).first()
    if not record:
        raise HTTPException(404, "Medical record not found")

    _check_record_access(db, user, record)

    if not record.file_path:
        raise HTTPException(404, "No file attached to this record")

    full_path = (UPLOADS_DIR / Path(record.file_path).name).resolve()
    if not str(full_path).startswith(str(UPLOADS_DIR.resolve())) or not full_path.exists():
        raise HTTPException(404, "Stored file not found")

    return FileResponse(
        path=full_path,
        filename=record.file_name or full_path.name,
        media_type=record.mime_type or "application/octet-stream",
    )
