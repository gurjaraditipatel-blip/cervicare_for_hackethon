import json
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Assessment, Patient, Doctor
from ..dependencies import get_current_user, require_role, ensure_verified_doctor, doctor_has_care_relationship
from ..schemas import AssessmentCreate, MLRiskInput
from ..services.ml_service import predict_with_shap, get_model_metrics

router = APIRouter(prefix="/assessments", tags=["Assessments"])

ALLOWED_SYMPTOMS = {
    "Unusual vaginal bleeding",
    "Bleeding after intercourse",
    "Unusual vaginal discharge",
    "Pelvic pain",
    "Pain during intercourse",
    "No symptoms",
}


def _generate_code(prefix: str = "CC") -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    token = secrets.token_hex(3).upper()
    return f"{prefix}-{stamp}-{token}"


def _serialize_assessment(item: Assessment) -> dict:
    return {
        "assessment_id": item.id,
        "assessment_code": item.assessment_code or f"CC-LEGACY-{item.id}",
        "assessment_type": item.assessment_type or "symptom",
        "age": item.age,
        "symptoms": json.loads(item.symptoms) if item.symptoms else [],
        "duration": item.duration,
        "guidance": item.result,
        "risk_level": item.risk_level,
        "ml_probability": item.ml_probability,
        "ml_percentage": round(item.ml_probability * 100, 1) if item.ml_probability is not None else None,
        "ml_model_version": item.ml_model_version,
        "shap_explanation": json.loads(item.shap_explanation_json) if item.shap_explanation_json else None,
        "created_at": item.created_at,
    }


@router.get("/ml-info")
def ml_model_info():
    """Public metadata about the real trained UCI ML model & honest metrics."""
    try:
        return get_model_metrics()
    except FileNotFoundError as exc:
        raise HTTPException(503, str(exc))


@router.post("/", status_code=201)
def create_assessment(
    data: AssessmentCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_role("patient")),
):
    patient = db.query(Patient).filter(Patient.user_id == current_user.id).first()
    if not patient:
        raise HTTPException(404, "Patient profile not found.")

    if not set(data.symptoms).issubset(ALLOWED_SYMPTOMS):
        raise HTTPException(400, "Invalid symptom selection.")

    if "No symptoms" in data.symptoms and len(data.symptoms) > 1:
        raise HTTPException(400, "'No symptoms' cannot be combined with other symptoms.")

    # Evidence-based symptom screening guidance (NOT an ML prediction or diagnosis)
    if "No symptoms" in data.symptoms:
        risk_level = "Routine Screening Advised"
        guidance = (
            "No symptoms were reported. Having no symptoms does NOT rule out cervical "
            "cancer or precancerous changes, because early cervical disease is often silent. "
            "Continue routine cervical screening (Pap smear / HPV test) as recommended by "
            "a qualified gynecologist."
        )
    else:
        urgent_flags = {"Unusual vaginal bleeding", "Bleeding after intercourse"}
        has_urgent = bool(set(data.symptoms) & urgent_flags)
        if has_urgent or len(data.symptoms) >= 3:
            risk_level = "Prompt Gynecology Consultation Advised"
            guidance = (
                "One or more notable symptoms (such as unusual or post-coital bleeding, or "
                "multiple persistent symptoms) were recorded. These symptoms do NOT confirm "
                "cervical cancer, as many non-cancerous conditions cause similar signs, but "
                "they warrant a prompt in-person evaluation by a qualified gynecologist."
            )
        else:
            risk_level = "Gynecology Consultation Advised"
            guidance = (
                "Symptoms have been recorded. They do NOT confirm cervical cancer, but "
                "persistent discharge, pelvic pain, or discomfort during intercourse should "
                "be evaluated by a qualified gynecologist to determine the underlying cause."
            )

    code = _generate_code("CC-SYM")
    record = Assessment(
        patient_id=patient.id,
        age=data.age,
        symptoms=json.dumps(data.symptoms),
        duration=data.duration.strip() if data.duration else None,
        result=guidance,
        assessment_code=code,
        assessment_type="symptom",
        risk_level=risk_level,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    return {
        "message": "Symptom screening assessment saved successfully.",
        **_serialize_assessment(record),
        "note": (
            "Symptom-based guidance is intentionally kept separate from ML risk-factor "
            "modeling because the public UCI dataset does not contain symptom labels."
        ),
    }


@router.post("/ml-predict", status_code=201)
def run_ml_risk_assessment(
    data: MLRiskInput,
    db: Session = Depends(get_db),
    current_user=Depends(require_role("patient")),
):
    """Run real Scikit-learn + SHAP prediction using UCI risk-factor features."""
    patient = db.query(Patient).filter(Patient.user_id == current_user.id).first()
    if not patient:
        raise HTTPException(404, "Patient profile not found.")

    feature_values = {
        "Age": float(data.age),
        "Number of sexual partners": data.num_sexual_partners,
        "First sexual intercourse": data.first_sexual_intercourse,
        "Num of pregnancies": data.num_pregnancies,
        "Smokes": float(data.smokes) if data.smokes is not None else None,
        "Smokes (years)": data.smokes_years,
        "Hormonal Contraceptives": float(data.hormonal_contraceptives) if data.hormonal_contraceptives is not None else None,
        "Hormonal Contraceptives (years)": data.hormonal_contraceptives_years,
        "IUD": float(data.iud) if data.iud is not None else None,
        "IUD (years)": data.iud_years,
        "STDs": float(data.stds) if data.stds is not None else None,
        "STDs (number)": data.stds_number,
        "STDs:HPV": float(data.stds_hpv) if data.stds_hpv is not None else None,
        "Dx:HPV": float(data.dx_hpv) if data.dx_hpv is not None else None,
        "Dx:CIN": float(data.dx_cin) if data.dx_cin is not None else None,
        "Dx:Cancer": float(data.dx_cancer) if data.dx_cancer is not None else None,
        "Dx": float(data.dx) if data.dx is not None else None,
    }

    try:
        ml_result = predict_with_shap(feature_values)
    except FileNotFoundError as exc:
        raise HTTPException(503, str(exc))

    assessment_id = None
    assessment_code = None
    created_at = None

    if data.save_assessment:
        assessment_code = _generate_code("CC-ML")
        record = Assessment(
            patient_id=patient.id,
            age=data.age,
            symptoms=json.dumps(["ML Clinical Risk-Factor Screening (UCI dataset features)"]),
            duration=None,
            result=ml_result["guidance"],
            assessment_code=assessment_code,
            assessment_type="ml_risk_factors",
            risk_level=ml_result["risk_level"],
            ml_probability=ml_result["risk_probability"],
            ml_model_version=ml_result["model_version"],
            ml_input_json=json.dumps(feature_values),
            shap_explanation_json=json.dumps(ml_result["shap_explanation"]),
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        assessment_id = record.id
        created_at = record.created_at

    return {
        "message": "ML risk-factor assessment completed.",
        "assessment_id": assessment_id,
        "assessment_code": assessment_code,
        "assessment_type": "ml_risk_factors",
        "age": data.age,
        "created_at": created_at,
        **ml_result,
    }


@router.get("/my")
def get_my_assessments(
    db: Session = Depends(get_db),
    current_user=Depends(require_role("patient")),
):
    patient = db.query(Patient).filter(Patient.user_id == current_user.id).first()
    if not patient:
        raise HTTPException(404, "Patient profile not found.")

    records = (
        db.query(Assessment)
        .filter(Assessment.patient_id == patient.id)
        .order_by(Assessment.id.desc())
        .all()
    )
    return [_serialize_assessment(item) for item in records]


@router.get("/{assessment_id}")
def get_assessment_detail(
    assessment_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    record = db.query(Assessment).filter(Assessment.id == assessment_id).first()
    if not record:
        raise HTTPException(404, "Assessment not found")

    if current_user.role == "patient":
        patient = db.query(Patient).filter(Patient.user_id == current_user.id).first()
        if not patient or record.patient_id != patient.id:
            raise HTTPException(403, "You are not authorized to view this assessment")
    elif current_user.role == "doctor":
        doctor = ensure_verified_doctor(db, current_user)
        if not doctor_has_care_relationship(db, doctor.id, record.patient_id):
            raise HTTPException(403, "You are not authorized to view this patient's assessment")
    else:
        raise HTTPException(403, "Not authorized")

    return _serialize_assessment(record)
