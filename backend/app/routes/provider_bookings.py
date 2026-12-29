from datetime import date, datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Patient, Provider, ServiceBooking, User
from ..dependencies import require_role, get_current_user, ensure_verified_provider
from ..schemas import BookingCreate, BookingUpdate
from ..services.notifications import create_notification

router = APIRouter(prefix="/provider-bookings", tags=["Provider Bookings"])


def _validate_service_date(value: str) -> str:
    cleaned = value.strip()
    try:
        if "T" in cleaned:
            parsed = datetime.fromisoformat(cleaned.replace("Z", "+00:00")).date()
        else:
            parsed = date.fromisoformat(cleaned[:10])
    except ValueError:
        raise HTTPException(400, "Service date must be a valid YYYY-MM-DD date")
    if parsed < date.today():
        raise HTTPException(400, "Service date cannot be in the past")
    return cleaned


@router.post("/", status_code=201)
def create_booking(
    data: BookingCreate,
    db: Session = Depends(get_db),
    user=Depends(require_role("patient")),
):
    patient = db.query(Patient).filter(Patient.user_id == user.id).first()
    if not patient:
        raise HTTPException(404, "Patient profile not found")

    provider = db.query(Provider).filter(Provider.id == data.provider_id).first()
    if not provider:
        raise HTTPException(404, "Service provider not found")
    if not provider.verified:
        raise HTTPException(
            403,
            "This service provider is pending admin verification and cannot accept bookings yet.",
        )

    prov_user = db.query(User).filter(User.id == provider.user_id).first()
    if not prov_user or not prov_user.is_active:
        raise HTTPException(404, "Provider account is inactive")

    validated_date = _validate_service_date(data.service_date)
    booking = ServiceBooking(
        patient_id=patient.id,
        provider_id=provider.id,
        service_type=data.service_type.strip(),
        service_date=validated_date,
        service_address=data.service_address.strip(),
        contact_phone=data.contact_phone.strip() if data.contact_phone else patient.mobile,
        notes=data.notes.strip() if data.notes else None,
        status="pending",
    )
    db.add(booking)
    db.flush()

    create_notification(
        db,
        user_id=prov_user.id,
        title="New Service Request",
        body=f"{user.name} requested {booking.service_type} on {booking.service_date}.",
        category="service_booking",
        reference_id=booking.id,
    )

    db.commit()
    db.refresh(booking)

    return {
        "message": "Service request saved. Awaiting provider acceptance.",
        "booking_id": booking.id,
        "provider_name": prov_user.name,
        "provider_verified": provider.verified,
        "status": booking.status,
    }


@router.get("/my")
def my_bookings(
    db: Session = Depends(get_db),
    user=Depends(require_role("patient")),
):
    patient = db.query(Patient).filter(Patient.user_id == user.id).first()
    if not patient:
        raise HTTPException(404, "Patient profile not found")

    rows = (
        db.query(ServiceBooking, Provider, User)
        .join(Provider, ServiceBooking.provider_id == Provider.id)
        .join(User, Provider.user_id == User.id)
        .filter(ServiceBooking.patient_id == patient.id)
        .order_by(ServiceBooking.id.desc())
        .all()
    )

    return [
        {
            "id": b.id,
            "provider_id": b.provider_id,
            "provider_name": prov_user.name,
            "provider_organization": prov.organization_name,
            "provider_verified": prov.verified,
            "service_type": b.service_type,
            "date": b.service_date,
            "address": b.service_address,
            "contact_phone": b.contact_phone,
            "notes": b.notes,
            "status": b.status,
            "created_at": b.created_at,
        }
        for b, prov, prov_user in rows
    ]


@router.patch("/{booking_id}/status")
def update_booking_status(
    booking_id: int,
    data: BookingUpdate,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    booking = db.query(ServiceBooking).filter(ServiceBooking.id == booking_id).first()
    if not booking:
        raise HTTPException(404, "Booking not found")

    if user.role == "patient":
        patient = db.query(Patient).filter(Patient.user_id == user.id).first()
        if not patient or booking.patient_id != patient.id:
            raise HTTPException(403, "Not authorized to modify this booking")
        if data.status != "cancelled" or booking.status != "pending":
            raise HTTPException(400, "Patients can only cancel pending service requests")
        booking.status = "cancelled"
        prov = db.query(Provider).filter(Provider.id == booking.provider_id).first()
        if prov:
            create_notification(
                db,
                user_id=prov.user_id,
                title="Service Request Cancelled",
                body=f"{user.name} cancelled booking #{booking.id}.",
                category="service_booking",
                reference_id=booking.id,
            )

    elif user.role == "provider":
        allowed = {"confirmed", "rejected", "in_progress", "completed", "cancelled"}
        if data.status not in allowed:
            raise HTTPException(400, f"Invalid booking status. Allowed: {sorted(allowed)}")
        provider = ensure_verified_provider(db, user)
        if booking.provider_id != provider.id:
            raise HTTPException(403, "Not authorized to modify this booking")
        booking.status = data.status
        patient = db.query(Patient).filter(Patient.id == booking.patient_id).first()
        if patient:
            create_notification(
                db,
                user_id=patient.user_id,
                title=f"Service Request {data.status.replace('_', ' ').title()}",
                body=f"{user.name} updated your {booking.service_type} request to {data.status}.",
                category="service_booking",
                reference_id=booking.id,
            )
    else:
        raise HTTPException(403, "Not authorized")

    db.commit()
    db.refresh(booking)

    return {
        "message": "Booking status updated",
        "booking_id": booking.id,
        "status": booking.status,
    }
