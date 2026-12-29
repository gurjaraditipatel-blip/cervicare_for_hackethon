from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from .config import CORS_ORIGINS
from .database import engine
from .db_migrate import run_additive_migrations
from .routes import (
    auth,
    patients,
    doctors,
    providers,
    appointments,
    dashboard,
    provider_bookings,
    assessments,
    records,
    referrals,
    messages,
    notifications,
    admin,
)

app = FastAPI(
    title="CerviCare AI API",
    description="AI-Powered Cervical Health Screening & Healthcare Management Platform",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    run_additive_migrations()


app.include_router(auth.router)
app.include_router(patients.router)
app.include_router(doctors.router)
app.include_router(providers.router)
app.include_router(appointments.router)
app.include_router(dashboard.router)
app.include_router(provider_bookings.router)
app.include_router(assessments.router)
app.include_router(records.router)
app.include_router(referrals.router)
app.include_router(messages.router)
app.include_router(notifications.router)
app.include_router(admin.router)


@app.get("/")
def home():
    return {
        "name": "CerviCare AI API",
        "version": "2.0.0",
        "status": "running",
        "docs": "/docs",
    }


@app.get("/health")
def health():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return {
        "status": "healthy",
        "database": "PostgreSQL 18 connected",
    }
