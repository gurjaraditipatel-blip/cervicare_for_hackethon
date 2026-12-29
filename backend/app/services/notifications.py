from sqlalchemy.orm import Session
from .. import models


def create_notification(
    db: Session,
    user_id: int,
    title: str,
    body: str,
    category: str = "general",
    reference_id: int | None = None,
) -> models.Notification:
    notif = models.Notification(
        user_id=user_id,
        title=title[:160],
        body=body,
        category=category[:50],
        reference_id=reference_id,
    )
    db.add(notif)
    return notif
