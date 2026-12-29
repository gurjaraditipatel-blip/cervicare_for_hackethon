# CerviCare AI — PostgreSQL 18 Database Schema

Database: `cervicare_db` (Port `5433`, SQLAlchemy ORM + safe additive migrations in `backend/app/db_migrate.py`).

## Tables (11 Total)

1. **`users`** — Core identity table
   - `id` (PK), `name`, `email` (unique indexed), `password_hash` (Argon2), `role` (`patient`/`doctor`/`provider`), `is_active`, `created_at`
2. **`patients`** — 1:1 with `users`
   - `id` (PK), `user_id` (FK unique), `age`, `mobile`, `city`, `address`, `latitude`, `longitude`
3. **`doctors`** — 1:1 with `users`
   - `id` (PK), `user_id` (FK unique), `specialization`, `qualification`, `registration_number`, `clinic_name`, `location`, `mobile`, `availability`, `consultation_fee`, `bio`, `latitude`, `longitude`, `verified` (boolean, default `false`)
4. **`providers`** — 1:1 with `users`
   - `id` (PK), `user_id` (FK unique), `service_type`, `organization_name`, `location`, `mobile`, `description`, `availability`, `offered_services` (JSON list), `pricing_info`, `latitude`, `longitude`, `verified` (boolean, default `false`)
5. **`assessments`** — Symptom checks & ML risk-factor evaluations
   - `id` (PK), `patient_id` (FK), `age`, `symptoms` (JSON text), `duration`, `result` (guidance text), `created_at`
   - Additive ML fields: `assessment_code` (unique partial index), `assessment_type` (`symptom` / `ml_risk_factors`), `risk_level`, `ml_probability`, `ml_model_version`, `ml_input_json`, `shap_explanation_json`
6. **`appointments`** — Patient ↔ Doctor consultations
   - `id` (PK), `patient_id` (FK), `doctor_id` (FK), `appointment_date`, `rescheduled_date`, `reason`, `doctor_notes`, `status` (`pending`/`confirmed`/`rejected`/`rescheduled`/`completed`/`cancelled`), `created_at`, `updated_at`
7. **`medical_records`** — Clinical records & secure report attachments
   - `id` (PK), `patient_id` (FK), `doctor_id` (FK nullable), `title`, `record_type`, `description`, `report_date`, `diagnosis`, `prescription`, `treatment_plan`, `recommended_tests`, `follow_up_date`, `file_name`, `file_path` (UUID stored outside static root), `mime_type`, `uploaded_by_user_id` (FK), `created_at`
8. **`service_bookings`** — Patient ↔ Service Provider bookings
   - `id` (PK), `patient_id` (FK), `provider_id` (FK), `service_type`, `service_date`, `service_address`, `contact_phone`, `notes`, `status` (`pending`/`confirmed`/`in_progress`/`completed`/`rejected`/`cancelled`), `created_at`, `updated_at`
9. **`hospital_referrals`** — Government hospital diagnostic referrals
   - `id` (PK), `patient_id` (FK), `doctor_id` (FK nullable), `assessment_id` (FK nullable), `recommended_facility_type`, `hospital_name` (nullable — never fabricated), `reason`, `recommended_tests`, `urgency` (`routine`/`priority`/`urgent`), `status`, `notes`, `created_at`, `updated_at`
10. **`messages`** — Persistent patient-doctor messages
    - `id` (PK), `sender_user_id` (FK), `receiver_user_id` (FK), `patient_id` (FK), `doctor_id` (FK), `body`, `is_read`, `created_at`
11. **`notifications`** — User-scoped updates
    - `id` (PK), `user_id` (FK), `title`, `body`, `category`, `is_read`, `reference_id`, `created_at`

## Privacy & Migration Policy
- Zero destructive resets: `db_migrate.py` creates missing tables and runs `ALTER TABLE ... ADD COLUMN` safely, preserving all pre-existing rows.
- Doctors are programmatically restricted (`doctor_has_care_relationship`) to patients with an appointment, referral, or authored record.
