# CerviCare AI — Final Hackathon Testing Report

**Date:** 2026-12-27  
**Environment Audited:** Windows 11, Python 3.11.9 (`backend/venv`), PostgreSQL 18.7 (`cervicare_db`, port `5433`), Node v24.21.0, Expo `~58.1.4`, React Native `0.88.2`.  
**Android Device / SDK Available:** **No** (`adb`, `java`, and `ANDROID_HOME` are not installed on this machine).  
Therefore, backend APIs, PostgreSQL persistence, ML/SHAP inference, security controls, and Android Hermes JS bundling are **fully executed & verified**, while physical Android UI/sensor interactions are explicitly marked **Not tested on physical device** below.

---

## Feature-by-Feature Verification Matrix

| Feature | Backend / DB | Mobile Bundle | Physical Android Device | Overall Status |
|---|---|---|---|---|
| Patient registration, Argon2 hash & JSON JWT login | Verified (`201`/`200`) | Bundled (0 errors) | Not tested (no device) | **Working (Backend + Bundle verified)** |
| Doctor registration & login | Verified (`201`/`200`) | Bundled | Not tested (no device) | **Working (Backend + Bundle verified)** |
| Service Provider registration & login | Verified (`201`/`200`) | Bundled | Not tested (no device) | **Working (Backend + Bundle verified)** |
| Admin login (public self-register blocked `400`, non-admin `403`) | Verified | Bundled | Not tested (no device) | **Working (Backend + Bundle verified)** |
| Admin doctor & provider verify / reject / reset pending | Verified (DB + notifications) | Bundled | Not tested (no device) | **Working (Backend + Bundle verified)** |
| Session restoration (`/auth/me`) & logout | Verified | Bundled | Not tested (no device) | **Working (Backend + Bundle verified)** |
| Symptom assessment + mutual exclusivity (`No symptoms`) | Verified (`400` on invalid, unique `CC-SYM-...`) | Bundled | Not tested (no device) | **Working (Backend + Bundle verified)** |
| Real ML Risk Model (UCI ID 383) + leakage check + SHAP | Verified (`RandomForest`, `TreeExplainer`, no `Hinselmann`/`Schiller`/`Citology`) | Bundled | Not tested (no device) | **Working (Backend + Bundle verified)** |
| Assessment history | Verified | Bundled | Not tested (no device) | **Working (Backend + Bundle verified)** |
| Nearby gynecologist search + Haversine distance (`5.3 km` demo) | Verified | `expo-location` bundled | Not tested (needs GPS device) | **Partially verified** *(API verified; GPS prompt untested on hardware)* |
| Appointment booking + status lifecycle (`pending`→`confirmed`→`rescheduled`→`completed`/`cancelled`) | Verified | `@react-native-community/datetimepicker` bundled | Not tested (needs device) | **Partially verified** *(API verified; native picker UI untested on hardware)* |
| Doctor authorized patient view & privacy `403` isolation | Verified | Bundled | Not tested (no device) | **Working (Backend + Bundle verified)** |
| Medical records CRUD + multipart PDF upload/download (`.exe` blocked `400`, cross-patient `403`) | Verified | `expo-document-picker` bundled | Not tested (needs device) | **Partially verified** *(API verified; native picker UI untested on hardware)* |
| Home healthcare / sample collection / vaccination booking lifecycle | Verified (`pending`→`confirmed`→`in_progress`→`completed`) | Bundled | Not tested (no device) | **Working (Backend + Bundle verified)** |
| Government hospital referrals (no invented names) | Verified | Bundled | Not tested (no device) | **Working (Backend + Bundle verified)** |
| Persistent patient-doctor messaging & notifications | Verified | Bundled | Not tested (no device) | **Working (Backend + Bundle verified)** |
| Security: CSPRNG `JWT_SECRET` (64 chars), restricted `CORS_ORIGINS`, root `.gitignore` | Verified (evil origin blocked) | N/A | N/A | **Working** |
| Android APK build | N/A | `eas.json` configured (`preview` APK profile) | Local JDK/Android SDK missing | **Not tested** *(requires `npx eas-cli@latest build -p android --profile preview`)* |

---

## Automated Bugs Caught & Fixed During Final Testing
- **`email-validator` rejected `.local` domain on demo accounts (`422`)**: Updated `backend/seed_demo.py` and the 4 seeded demo rows in PostgreSQL from `@cervicare.local` to RFC-valid `@cervicare-demo.org`. Retested login for all 4 roles → `200 OK`.
- **Placeholder `JWT_SECRET` and wildcard CORS**: Replaced with a 64-character CSPRNG secret in `backend/.env`, added `backend/.env.example`, added root `.gitignore`, and restricted `CORS_ORIGINS` to local web/Expo origins (`https://evil.example.com` verified blocked).

---

## Remaining Limitations & Honest Notes
1. **No physical Android phone / emulator / Android SDK / Java** on this workstation: do a quick Expo Go walk-through on an Android phone before presenting to verify native date/time picker, document picker, and GPS prompt dialogs.
2. **ML discrimination ceiling**: `random_forest_balanced` achieves 5-fold CV ROC-AUC `0.6411 ± 0.1108` and test recall `45.5%` on the public UCI questionnaire dataset (`n=835`, no lab tests/symptoms). Present clearly as *screening-support education*, never diagnosis.
3. **Demo LAN IP**: `mobile-app/src/services/api.js` defaults native requests to `http://192.168.3.90:8000`. Override with `EXPO_PUBLIC_API_URL` if your demo venue Wi-Fi assigns a different IP.
4. **No WebSocket push chat**: Messages persist reliably in PostgreSQL and update on send/refresh.
5. **Pre-existing non-demo DB rows preserved**: The 4 original user accounts (`users` IDs 1–4, `patients` 1–2, `doctors` 1–2) remain untouched alongside the 4 new fictional demo accounts (`*.demo@cervicare-demo.org`).
