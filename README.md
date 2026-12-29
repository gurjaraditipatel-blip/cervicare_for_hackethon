# CerviCare AI — Cervical Health Screening & Healthcare Management Platform

A complete, end-to-end **AI-powered cervical health screening-support and multi-role healthcare management platform** built with **React Native (Expo)**, **FastAPI**, **PostgreSQL 18**, **Scikit-learn**, and **SHAP** explainable AI.

> **Important Medical Notice:** CerviCare AI is a preliminary screening-support and healthcare coordination prototype. It does **not** diagnose cervical cancer, and reporting no symptoms does **not** rule out cervical disease.

---

## Key Features (Hackathon Ready)

### 1. Patient Portal
- Secure registration & JWT login (Argon2 password hashing).
- **Dual AI Risk Assessment**:
  - **Symptom Screening Check**: Multi-select symptoms with mutually exclusive *"No symptoms"*, age & duration validation, unique `CC-SYM-...` assessment ID, evidence-based guidance (kept honestly separate from the ML dataset).
  - **ML Risk-Factor Model + SHAP Explainability**: Real Scikit-learn `RandomForestClassifier` trained on the public **UCI Cervical Cancer (Risk Factors)** dataset (`n=835` after deduplication), returning live risk probability and per-feature SHAP contribution bars.
- **Assessment History**: Expandable timeline of all symptom and ML screenings from PostgreSQL.
- **Find Gynecologists**: Search registered doctors by name, specialization, or city, displaying transparent **Verified / Pending Verification** badges, clinic details, registration number, availability, fee, and distance when coordinates exist.
- **Book Doctor Appointments**: Real PostgreSQL booking, status tracking, reschedule view, doctor notes, and pending cancellation.
- **Medical Records**: Persistent reports, doctor diagnoses, prescriptions, treatment plans, follow-up dates, and secure file download (`PDF`/`PNG`/`JPG`/`TXT`).
- **Home Healthcare / Sample Collection / Vaccination**: Submit requests to registered providers — stays `pending` until the provider accepts.
- **Government Hospital Referral**: Record or view referrals for colposcopy, biopsy, and equipment-based diagnostics (never invents hospital names).
- **Doctor Communication & Notifications**: Persistent threaded messaging and in-app notifications.
- **Patient Profile**: View and update personal details and stats persisted in PostgreSQL.

### 2. Doctor / Gynecologist Portal
- Complete profile (clinic name, registration number, availability, fee, bio).
- **Appointment Management**: Accept, Reject, Reschedule (with date/time + doctor notes), and Mark Completed.
- **Privacy-Preserving Authorized Patient List**: Doctors can **only** view patients who have booked an appointment, received a referral, or have an authored medical record with them (403 enforced server-side otherwise).
- **Patient Clinical Workspace**: Inspect assessment history (including ML/SHAP scores), add diagnoses, prescriptions, test recommendations, treatment plans, follow-ups, issue government hospital referrals, and chat with the patient.

### 3. Service Provider Portal
- Complete profile (organization/lab name, service type, location, availability, contact).
- **Incoming Service Requests**: Manage Home Sample Collection, Diagnostic Testing, Home Healthcare, and Vaccination requests.
- **Status Lifecycle**: `pending` → `confirmed` → `in_progress` → `completed` (or `rejected` / `cancelled`).
- **Service History** and **Notifications**.

---

## Technology Stack
- **Mobile Frontend**: React Native `0.88.2`, Expo `~58.1.4`, JavaScript, `expo-secure-store`
- **Backend API**: Python 3.11, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy ORM
- **Database**: PostgreSQL 18 (`cervicare_db`, port `5433`)
- **AI / ML**: Pandas, NumPy, Scikit-learn, SHAP, Joblib
- **Auth & Security**: JWT (`python-jose`), Argon2 (`pwdlib[argon2]`), RBAC & care-relationship authorization

---

## Project Structure

```text
CerviCare/
├── ai-model/
│   ├── data/risk_factors_cervical_cancer.csv   # Real UCI dataset (ID 383)
│   ├── models/
│   │   ├── cervicare_risk_model.joblib         # Trained Scikit-learn bundle
│   │   └── metrics.json                        # Honest CV/test metrics & SHAP
│   └── train_model.py                          # Reproducible ML training pipeline
├── backend/
│   ├── app/
│   │   ├── config.py                           # Centralized env & upload config
│   │   ├── database.py                         # PostgreSQL SQLAlchemy engine
│   │   ├── db_migrate.py                       # Safe additive schema migration
│   │   ├── dependencies.py                     # JWT, RBAC & privacy helpers
│   │   ├── models.py                           # 11 ORM tables
│   │   ├── schemas.py                          # Pydantic request schemas
│   │   ├── services/
│   │   │   ├── ml_service.py                   # Live model inference + SHAP
│   │   │   └── notifications.py                # DB notification helper
│   │   └── routes/                             # 12 modular REST routers (40 paths)
│   ├── requirements.txt
│   └── .env                                    # Local DB & JWT config (do not commit)
├── mobile-app/
│   ├── App.js                                  # Portal selection, Auth & routing
│   └── src/
│       ├── theme.js                            # Unified pink/teal/purple/white theme
│       ├── components/UI.js                    # Reusable design-system components
│       ├── services/api.js                     # Full REST API client
│       └── screens/                            # Patient, Doctor, Provider & shared screens
└── documentation/
    ├── API_DOCS.md
    ├── DATABASE_SCHEMA.md
    ├── ML_MODEL_REPORT.md
    └── ARCHITECTURE_AND_DEMO.md
```

---

## Setup & Run Instructions

### 1. Database (PostgreSQL 18)
Ensure PostgreSQL 18 is running on `localhost:5433` with database `cervicare_db`.
Configure `backend/.env`:
```env
DB_HOST=localhost
DB_PORT=5433
DB_NAME=cervicare_db
DB_USER=postgres
DB_PASSWORD=<your-password>
JWT_SECRET=<long-random-secret>
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
```

### 2. Backend & ML Pipeline
```powershell
cd C:\Users\vrath\CerviCare\backend
.\venv\Scripts\python.exe -m pip install -r requirements.txt

# (Optional) Re-run safe additive DB migration
.\venv\Scripts\python.exe -m app.db_migrate

# (Optional) Re-train real ML model + compute SHAP
.\venv\Scripts\python.exe ..\ai-model\train_model.py

# Start FastAPI server (accessible to LAN devices / Expo Go)
.\venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
Interactive Swagger API docs: `http://localhost:8000/docs`

### 3. Mobile App (React Native + Expo)
```powershell
cd C:\Users\vrath\CerviCare\mobile-app
npm install
npx expo start
```
- On physical phones via **Expo Go**, `src/services/api.js` points to `http://192.168.3.90:8000` (update or set `EXPO_PUBLIC_API_URL` if your laptop IP changes).
- On **Web** (`npx expo start --web`), it automatically defaults to `http://127.0.0.1:8000`.

---

## Documentation Index
- [API Documentation](documentation/API_DOCS.md)
- [Database Schema](documentation/DATABASE_SCHEMA.md)
- [ML Model & SHAP Report](documentation/ML_MODEL_REPORT.md)
- [Architecture, Demo Script & Known Limitations](documentation/ARCHITECTURE_AND_DEMO.md)
- [Final Testing Report (Honest Feature Matrix)](documentation/FINAL_TESTING_REPORT.md)

---

## Fictional Hackathon Demo Accounts (Seeded via `backend/seed_demo.py`)

| Role | Email | Password | Notes |
|---|---|---|---|
| **Patient** | `meera.demo@cervicare-demo.org` | `DemoPass@2026` | Meera Kapoor (Demo), Indore |
| **Gynecologist** | `dr.kavita.demo@cervicare-demo.org` | `DemoPass@2026` | Starts `pending` until Admin verifies |
| **Service Provider** | `carelab.demo@cervicare-demo.org` | `DemoPass@2026` | Starts `pending` until Admin verifies |
| **Admin** | `admin.demo@cervicare-demo.org` | `AdminDemo@2026` | Verification portal (login only) |

To build an Android APK in the cloud (since this machine has no local Android SDK/Java):
```powershell
cd C:\Users\vrath\CerviCare\mobile-app
npx eas-cli@latest build -p android --profile preview
```
