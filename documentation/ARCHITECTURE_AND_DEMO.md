# CerviCare AI — Architecture, Hackathon Demo & Limitations

## System Architecture

```mermaid
flowchart LR
    Mobile["React Native + Expo Mobile App\n(Patient / Doctor / Provider Portals)"]
    API["FastAPI REST Backend\n(JWT + Argon2 + RBAC + Privacy Guardrails)"]
    ML["Real ML Service\n(Scikit-learn RandomForest + SHAP TreeExplainer)"]
    DB[("PostgreSQL 18\ncervicare_db :5433")]
    Files[("Secure Uploads\nbackend/uploads/")]

    Mobile -->|"HTTPS/JSON + Bearer JWT"| API
    API -->|"SQLAlchemy ORM"| DB
    API -->|"Predict & Explain"| ML
    API -->|"Validated UUID files"| Files
```

## 3-Minute Hackathon Judge Demo Script

1. **Portal Launch (10s):** Show unified CerviCare AI design (Patient, Doctor, Service Provider portals + transparent medical disclaimer).
2. **Patient Symptom Screening (25s):** Login as Patient → Open *AI Risk Assessment* → Select *"Unusual vaginal bleeding"* + *"Pelvic pain"*, try selecting *"No symptoms"* to demonstrate mutual exclusivity → Save → Show unique `CC-SYM-...` ID stored in PostgreSQL.
3. **Real AI/ML + SHAP Explainability (45s):** Switch to *ML Model + SHAP* tab → Point out live **5-Fold CV ROC-AUC (0.6411)** & leakage-free UCI dataset notice → Submit risk factors → Show live risk percentage + visual **SHAP contribution bars** explaining *why* each factor raised or lowered the score.
4. **Doctor Discovery & Appointment (30s):** Open *Find Gynecologists* (live PostgreSQL list, honest *Pending Verification* / *Verified* badge) → Book appointment → Login as **Doctor** → Accept appointment → Open **Authorized Patient Detail** showing assessments & ML/SHAP history → Add Diagnosis + Test Recommendations + Government Hospital Referral → Send chat message.
5. **Home Healthcare & Service Provider (30s):** Back as Patient, request **Home Sample Collection** (stays `pending`) → Login as **Service Provider** → Accept → Start Service → Mark Completed. Show Notifications!
6. **Privacy Proof (20s):** Highlight that a second patient cannot read another patient's assessment/files (HTTP `403`) and a doctor cannot open a patient's private records without an active care relationship.

## Verified Automated Test Summary
All **12 end-to-end HTTP integration tests** passed against live `uvicorn`, PostgreSQL 18.7, and the trained `random_forest_balanced` + SHAP model:
- `/health` & `/assessments/ml-info`
- Patient 1, Patient 2, Doctor, Provider registration + Argon2 hashing + JSON JWT login
- Patient profile update
- Symptom assessment creation & mutual exclusivity (`400`)
- Real ML + SHAP prediction & PostgreSQL storage
- Cross-patient & unauthorized-doctor `403` isolation
- Appointment booking → Doctor acceptance → Authorized patient detail view
- Medical record CRUD + multipart file upload/download + cross-patient `403`
- Government hospital referral flow
- Persistent messaging + unread notification counters
- Service provider lifecycle (`pending` → `confirmed` → `in_progress` → `completed`)

## Known Limitations & Production Roadmap
- **Verification Admin UI:** Doctors and providers start as `verified=False` and display *Pending Verification* transparently. A production deployment needs an admin credential-review dashboard to verify medical registration numbers before toggling `verified=True`.
- **Native File Picker & GPS Permission:** Mobile currently uses city/location search and supports multipart file upload on the backend (`/records/upload`) + viewing/downloading attached files. Adding `expo-document-picker` and `expo-location` in a dev build will enable one-tap device PDF uploads and live GPS distance calculation.
- **Real-Time WebSockets:** Messaging is persistent via REST + refresh; adding WebSockets can upgrade it to instant push chat.
- **Production Secrets & CORS:** Set a strong random `JWT_SECRET`, restrict `CORS_ORIGINS`, and terminate TLS behind HTTPS before real patient data is handled.
- **Clinical Validation:** The ML model is a research-dataset prototype (UCI ID 383), not clinically approved software.
