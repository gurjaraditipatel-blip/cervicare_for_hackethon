"""Safe, additive schema migration helper for PostgreSQL.

Creates any missing tables and adds any missing nullable columns to existing
tables without dropping or modifying existing records.
"""
from sqlalchemy import inspect, text
from .database import engine, Base
from . import models  # noqa: F401 - ensure all models are registered


ADDITIVE_COLUMNS: dict[str, list[tuple[str, str]]] = {
    "patients": [
        ("address", "TEXT"),
        ("latitude", "DOUBLE PRECISION"),
        ("longitude", "DOUBLE PRECISION"),
    ],
    "doctors": [
        ("verification_status", "VARCHAR(30) DEFAULT 'pending'"),
        ("verification_notes", "TEXT"),
        ("clinic_name", "VARCHAR(200)"),
        ("mobile", "VARCHAR(20)"),
        ("availability", "VARCHAR(255)"),
        ("consultation_fee", "VARCHAR(50)"),
        ("bio", "TEXT"),
        ("latitude", "DOUBLE PRECISION"),
        ("longitude", "DOUBLE PRECISION"),
    ],
    "providers": [
        ("verification_status", "VARCHAR(30) DEFAULT 'pending'"),
        ("verification_notes", "TEXT"),
        ("organization_name", "VARCHAR(200)"),
        ("mobile", "VARCHAR(20)"),
        ("description", "TEXT"),
        ("availability", "VARCHAR(255)"),
        ("offered_services", "TEXT"),
        ("pricing_info", "TEXT"),
        ("latitude", "DOUBLE PRECISION"),
        ("longitude", "DOUBLE PRECISION"),
    ],
    "assessments": [
        ("assessment_code", "VARCHAR(40)"),
        ("assessment_type", "VARCHAR(30) DEFAULT 'symptom'"),
        ("risk_level", "VARCHAR(40)"),
        ("ml_probability", "DOUBLE PRECISION"),
        ("ml_model_version", "VARCHAR(100)"),
        ("ml_input_json", "TEXT"),
        ("shap_explanation_json", "TEXT"),
    ],
    "appointments": [
        ("rescheduled_date", "VARCHAR(30)"),
        ("doctor_notes", "TEXT"),
        ("created_at", "TIMESTAMPTZ DEFAULT NOW()"),
        ("updated_at", "TIMESTAMPTZ DEFAULT NOW()"),
    ],
    "medical_records": [
        ("title", "VARCHAR(200)"),
        ("diagnosis", "TEXT"),
        ("prescription", "TEXT"),
        ("treatment_plan", "TEXT"),
        ("recommended_tests", "TEXT"),
        ("follow_up_date", "VARCHAR(30)"),
        ("file_name", "VARCHAR(255)"),
        ("file_path", "VARCHAR(500)"),
        ("mime_type", "VARCHAR(100)"),
        ("uploaded_by_user_id", "INTEGER REFERENCES users(id)"),
    ],
    "service_bookings": [
        ("contact_phone", "VARCHAR(20)"),
        ("created_at", "TIMESTAMPTZ DEFAULT NOW()"),
        ("updated_at", "TIMESTAMPTZ DEFAULT NOW()"),
    ],
}


def run_additive_migrations() -> list[str]:
    """Create missing tables and add missing columns safely."""
    changes: list[str] = []
    Base.metadata.create_all(bind=engine)

    with engine.begin() as conn:
        inspector = inspect(conn)
        existing_tables = set(inspector.get_table_names())

        for table_name, columns in ADDITIVE_COLUMNS.items():
            if table_name not in existing_tables:
                continue
            existing_cols = {c["name"] for c in inspector.get_columns(table_name)}
            for col_name, col_ddl in columns:
                if col_name not in existing_cols:
                    conn.execute(
                        text(f'ALTER TABLE "{table_name}" ADD COLUMN "{col_name}" {col_ddl}')
                    )
                    changes.append(f"Added {table_name}.{col_name}")

        # Ensure unique index on assessments.assessment_code when present
        conn.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS ix_assessments_assessment_code "
                "ON assessments (assessment_code) WHERE assessment_code IS NOT NULL"
            )
        )

    return changes


if __name__ == "__main__":
    applied = run_additive_migrations()
    print("Migration complete. Applied:", applied or "no new columns needed")
