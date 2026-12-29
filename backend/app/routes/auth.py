from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pwdlib import PasswordHash
from jose import jwt

from ..config import JWT_SECRET, JWT_ALGORITHM, ACCESS_TOKEN_EXPIRE_MINUTES
from ..database import get_db
from ..dependencies import get_current_user
from .. import models
from ..schemas import RegisterData, LoginData

router = APIRouter(prefix="/auth", tags=["Authentication"])
password_hash = PasswordHash.recommended()


def create_token(user: models.User) -> str:
    if not JWT_SECRET:
        raise HTTPException(500, "Server authentication configuration error")
    expiry = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    return jwt.encode(
        {"sub": str(user.id), "role": user.role, "exp": expiry},
        JWT_SECRET,
        algorithm=JWT_ALGORITHM,
    )


@router.post("/register", status_code=201)
def register(data: RegisterData, db: Session = Depends(get_db)):
    role = data.role.lower().strip()
    email = data.email.lower().strip()

    if role not in ("patient", "doctor", "provider"):
        raise HTTPException(400, "Invalid account role. Must be patient, doctor, or provider.")

    if db.query(models.User).filter(models.User.email == email).first():
        raise HTTPException(409, "Email already registered")

    if role == "patient":
        if data.mobile and (not data.mobile.isdigit() or len(data.mobile) != 10):
            raise HTTPException(400, "Mobile number must be a valid 10-digit number")

    if role == "doctor" and not all([
        data.specialization,
        data.qualification,
        data.registration_number,
        data.location,
    ]):
        raise HTTPException(
            400,
            "Doctor specialization, qualification, registration number, and location are required",
        )

    if role == "provider" and not all([
        data.service_type,
        data.location,
    ]):
        raise HTTPException(
            400,
            "Service type and location are required",
        )

    user = models.User(
        name=data.name.strip(),
        email=email,
        password_hash=password_hash.hash(data.password),
        role=role,
    )
    db.add(user)
    db.flush()

    if role == "patient":
        db.add(models.Patient(
            user_id=user.id,
            age=data.age,
            mobile=data.mobile.strip() if data.mobile else None,
            city=data.city.strip() if data.city else (data.location.strip() if data.location else None),
            address=data.address.strip() if data.address else None,
            latitude=data.latitude,
            longitude=data.longitude,
        ))
    elif role == "doctor":
        db.add(models.Doctor(
            user_id=user.id,
            specialization=data.specialization.strip(),
            qualification=data.qualification.strip(),
            registration_number=data.registration_number.strip(),
            clinic_name=data.clinic_name.strip() if data.clinic_name else None,
            mobile=data.mobile.strip() if data.mobile else None,
            availability=data.availability.strip() if data.availability else None,
            consultation_fee=data.consultation_fee.strip() if data.consultation_fee else None,
            location=data.location.strip(),
            latitude=data.latitude,
            longitude=data.longitude,
            verified=False,
        ))
    elif role == "provider":
        db.add(models.Provider(
            user_id=user.id,
            service_type=data.service_type.strip(),
            organization_name=data.organization_name.strip() if data.organization_name else None,
            mobile=data.mobile.strip() if data.mobile else None,
            location=data.location.strip(),
            latitude=data.latitude,
            longitude=data.longitude,
            verified=False,
        ))

    db.commit()
    db.refresh(user)

    return {
        "message": "Registration successful",
        "user_id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "verification_status": (
            "pending" if role in ("doctor", "provider") else "not_required"
        ),
    }


@router.post("/login")
def login(data: LoginData, db: Session = Depends(get_db)):
    email = data.email.lower().strip()
    user = db.query(models.User).filter(models.User.email == email).first()

    if not user or not password_hash.verify(data.password, user.password_hash):
        raise HTTPException(401, "Invalid email or password")

    if not user.is_active:
        raise HTTPException(403, "Account is inactive")

    return {
        "message": "Login successful",
        "access_token": create_token(user),
        "token_type": "bearer",
        "user_id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
    }


@router.get("/me")
def get_me(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    profile = None
    if user.role == "patient":
        p = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if p:
            profile = {
                "patient_id": p.id,
                "age": p.age,
                "mobile": p.mobile,
                "city": p.city,
                "address": p.address,
                "latitude": p.latitude,
                "longitude": p.longitude,
            }
    elif user.role == "doctor":
        d = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
        if d:
            profile = {
                "doctor_id": d.id,
                "specialization": d.specialization,
                "qualification": d.qualification,
                "registration_number": d.registration_number,
                "clinic_name": d.clinic_name,
                "mobile": d.mobile,
                "location": d.location,
                "availability": d.availability,
                "consultation_fee": d.consultation_fee,
                "bio": d.bio,
                "verified": d.verified,
                "verification_status": d.verification_status or ("verified" if d.verified else "pending"),
                "verification_notes": d.verification_notes,
            }
    elif user.role == "provider":
        pr = db.query(models.Provider).filter(models.Provider.user_id == user.id).first()
        if pr:
            profile = {
                "provider_id": pr.id,
                "service_type": pr.service_type,
                "organization_name": pr.organization_name,
                "mobile": pr.mobile,
                "location": pr.location,
                "description": pr.description,
                "availability": pr.availability,
                "verified": pr.verified,
                "verification_status": pr.verification_status or ("verified" if pr.verified else "pending"),
                "verification_notes": pr.verification_notes,
            }

    return {
        "user_id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "profile": profile,
    }
