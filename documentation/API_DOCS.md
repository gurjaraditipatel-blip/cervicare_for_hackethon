# CerviCare AI — REST API Reference

Base URL: `http://<host>:8000` (Interactive OpenAPI docs at `/docs`).

All protected endpoints require header:
```http
Authorization: Bearer <access_token>
```

| Domain | Method | Path | Role | Description |
|---|---|---|---|---|
| Health | GET | `/` | Public | Service status |
| Health | GET | `/health` | Public | Verifies live PostgreSQL connection |
| Auth | POST | `/auth/register` | Public | Register `patient`, `doctor`, or `provider` (Argon2 hash) |
| Auth | POST | `/auth/login` | Public | JSON `{ email, password }` → JWT bearer token |
| Auth | GET | `/auth/me` | Any | Current user + role profile |
| Dashboards | GET | `/dashboard/patient` | Patient | Counts + latest assessment |
| Dashboards | GET | `/dashboard/doctor` | Doctor | Stats + incoming appointments |
| Dashboards | GET | `/dashboard/provider` | Provider | Stats + incoming service bookings |
| Patients | GET | `/patients/me/profile` | Patient | Patient details & stats |
| Patients | PUT | `/patients/me/profile` | Patient | Update patient profile |
| Doctors | GET | `/doctors/` | Public/Auth | Search doctors (`city`, `search`, `verified_only`, `lat`, `lon`) |
| Doctors | GET | `/doctors/{doctor_id}` | Public/Auth | Doctor detail profile |
| Doctors | GET | `/doctors/me/profile` | Doctor | Own doctor profile |
| Doctors | PUT | `/doctors/me/profile` | Doctor | Update clinic, availability, fee, bio, etc. |
| Doctors | GET | `/doctors/me/patients` | Doctor | Authorized patients only (care relationship) |
| Doctors | GET | `/doctors/me/patients/{patient_id}` | Doctor | Patient assessments, records, appts, referrals (403 otherwise) |
| Providers | GET | `/providers/` | Public/Auth | List providers (`service_type`, `city`, `verified_only`) |
| Providers | GET | `/providers/me/profile` | Provider | Own provider profile |
| Providers | PUT | `/providers/me/profile` | Provider | Update org name, service type, offered services, pricing, availability |
| Assessments | GET | `/assessments/ml-info` | Public | Real model metrics, dataset summary & limitations |
| Assessments | POST | `/assessments/` | Patient | Submit symptom screening (enforces mutual exclusivity) |
| Assessments | POST | `/assessments/ml-predict` | Patient | Run real Scikit-learn + SHAP risk-factor prediction |
| Assessments | GET | `/assessments/my` | Patient | Patient assessment history |
| Assessments | GET | `/assessments/{assessment_id}` | Patient / Authorized Doctor | Single assessment detail |
| Appointments | POST | `/appointments/` | Patient | Book appointment (`status=pending`) |
| Appointments | GET | `/appointments/my` | Patient / Doctor | Appointment history |
| Appointments | PATCH | `/appointments/{id}/status` | Patient / Doctor | JSON `{ status, rescheduled_date?, doctor_notes? }` |
| Service Bookings | POST | `/provider-bookings/` | Patient | Request home service (`status=pending`) |
| Service Bookings | GET | `/provider-bookings/my` | Patient | Patient booking history |
| Service Bookings | PATCH | `/provider-bookings/{id}/status` | Patient / Provider | Accept, reject, `in_progress`, complete, cancel |
| Medical Records | GET | `/records/my` | Patient / Doctor | List records |
| Medical Records | POST | `/records/` | Patient / Authorized Doctor | Add record, diagnosis, prescription, follow-up |
| Medical Records | POST | `/records/upload` | Patient / Authorized Doctor | Secure multipart upload (PDF/PNG/JPG/WEBP/TXT, ≤10 MB) |
| Medical Records | GET | `/records/{id}/download` | Patient / Authorized Doctor | Authorized file download |
| Referrals | POST | `/referrals/` | Patient / Authorized Doctor | Create government hospital referral |
| Referrals | GET | `/referrals/my` | Patient / Doctor | List referrals |
| Referrals | PATCH | `/referrals/{id}/status` | Patient / Doctor | Update referral status/hospital name |
| Messaging | GET | `/messages/conversations` | Patient / Doctor | Active conversation threads + unread count |
| Messaging | GET | `/messages/thread` | Patient / Doctor | Fetch thread & mark read |
| Messaging | POST | `/messages/` | Patient / Doctor | Send persistent message + trigger notification |
| Notifications | GET | `/notifications/my` | Any | List own notifications + unread count |
| Notifications | PATCH | `/notifications/{id}/read` | Any | Mark single notification read |
| Notifications | PATCH | `/notifications/read-all` | Any | Mark all notifications read |
| Admin | GET | `/admin/summary` | Admin | Platform counts & pending verification summary |
| Admin | GET | `/admin/doctors` | Admin | List all doctors with registration details & review status |
| Admin | PATCH | `/admin/doctors/{id}/verify` | Admin | Verify / reject / reset doctor (`pending`/`verified`/`rejected`) |
| Admin | GET | `/admin/providers` | Admin | List all providers with details & review status |
| Admin | PATCH | `/admin/providers/{id}/verify` | Admin | Verify / reject / reset provider (`pending`/`verified`/`rejected`) |
