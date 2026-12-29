import json
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..dependencies import require_role
from .. import models
from ..schemas import ProviderProfileUpdate

router = APIRouter(prefix="/providers", tags=["Service Providers"])


def _parse_offered_services(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(x).strip() for x in parsed if str(x).strip()]
    except (ValueError, TypeError):
        pass
    return [s.strip() for s in raw.split(",") if s.strip()]


def _serialize_provider(provider: models.Provider, user: models.User):
    return {
        "provider_id": provider.id,
        "user_id": user.id,
        "name": user.name,
        "email": user.email,
        "service_type": provider.service_type,
        "organization_name": provider.organization_name,
        "location": provider.location,
        "mobile": provider.mobile,
        "description": provider.description,
        "availability": provider.availability,
        "offered_services": _parse_offered_services(provider.offered_services),
        "pricing_info": provider.pricing_info,
        "verified": provider.verified,
        "verification_status": provider.verification_status or ("verified" if provider.verified else "pending"),
        "verification_notes": provider.verification_notes,
    }


@router.get("/")
def list_providers(
    service_type: str | None = Query(default=None),
    city: str | None = Query(default=None),
    verified_only: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    q = (
        db.query(models.Provider, models.User)
        .join(models.User, models.Provider.user_id == models.User.id)
        .filter(models.User.is_active == True)
    )
    if verified_only:
        q = q.filter(models.Provider.verified == True)

    rows = q.all()
    results = []
    for provider, user in rows:
        if service_type and service_type.lower() not in (provider.service_type or "").lower():
            continue
        if city and city.lower() not in (provider.location or "").lower():
            continue
        results.append(_serialize_provider(provider, user))

    results.sort(key=lambda p: (0 if p["verified"] else 1, (p["name"] or "").lower()))
    return results


@router.get("/me/profile")
def get_my_provider_profile(
    user: models.User = Depends(require_role("provider")),
    db: Session = Depends(get_db),
):
    provider = db.query(models.Provider).filter(models.Provider.user_id == user.id).first()
    if not provider:
        raise HTTPException(404, "Provider profile not found")
    return _serialize_provider(provider, user)


@router.put("/me/profile")
def update_my_provider_profile(
    data: ProviderProfileUpdate,
    user: models.User = Depends(require_role("provider")),
    db: Session = Depends(get_db),
):
    provider = db.query(models.Provider).filter(models.Provider.user_id == user.id).first()
    if not provider:
        raise HTTPException(404, "Provider profile not found")

    if data.name is not None:
        user.name = data.name.strip()
    if data.service_type is not None:
        provider.service_type = data.service_type.strip()
    if data.organization_name is not None:
        provider.organization_name = data.organization_name.strip() or None
    if data.location is not None:
        provider.location = data.location.strip() or None
    if data.mobile is not None:
        provider.mobile = data.mobile.strip() or None
    if data.description is not None:
        provider.description = data.description.strip() or None
    if data.availability is not None:
        provider.availability = data.availability.strip() or None
    if data.offered_services is not None:
        cleaned = [s.strip() for s in data.offered_services if s and s.strip()]
        provider.offered_services = json.dumps(cleaned) if cleaned else None
    if data.pricing_info is not None:
        provider.pricing_info = data.pricing_info.strip() or None
    if data.latitude is not None:
        provider.latitude = data.latitude
    if data.longitude is not None:
        provider.longitude = data.longitude

    db.commit()
    db.refresh(user)
    db.refresh(provider)
    return {"message": "Provider profile updated", "provider": _serialize_provider(provider, user)}
