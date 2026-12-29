"""Idempotent seed script for clearly fictional Hackathon Demo Accounts.

Does NOT modify or delete any pre-existing records in cervicare_db.
Doctors and service providers are intentionally kept UNVERIFIED (pending)
so verification can be demonstrated live through the Admin portal.
"""
from pwdlib import PasswordHash
from app.database import SessionLocal
from app.db_migrate import run_additive_migrations
from app import models

ph = PasswordHash.recommended()


def upsert_demo_user(db, *, name, email, password, role):
    email_l = email.lower().strip()
    user = db.query(models.User).filter(models.User.email == email_l).first()
    if user:
        return user, False
    user = models.User(
        name=name,
        email=email_l,
        password_hash=ph.hash(password),
        role=role,
        is_active=True,
    )
    db.add(user)
    db.flush()
    return user, True


def main():
    run_additive_migrations()
    db = SessionLocal()
    try:
        # 1. Admin (never self-registered publicly)
        admin, created = upsert_demo_user(
            db,
            name="CerviCare Demo Admin",
            email="admin.demo@cervicare-demo.org",
            password="AdminDemo@2026",
            role="admin",
        )
        print(f"Admin: {admin.email} ({'created' if created else 'exists'})")

        # 2. Fictional Demo Patient
        pat_user, created = upsert_demo_user(
            db,
            name="Meera Kapoor (Demo)",
            email="meera.demo@cervicare-demo.org",
            password="DemoPass@2026",
            role="patient",
        )
        if not db.query(models.Patient).filter(models.Patient.user_id == pat_user.id).first():
            db.add(models.Patient(
                user_id=pat_user.id,
                age=31,
                mobile="9000000101",
                city="Indore",
                address="Demo Residency, Vijay Nagar, Indore (Fictional Demo Address)",
                latitude=22.7533,
                longitude=75.8937,
            ))
        print(f"Patient: {pat_user.email} ({'created' if created else 'exists'})")

        # 3. Fictional Demo Gynecologist (pending verification intentionally)
        doc_user, created = upsert_demo_user(
            db,
            name="Kavita Deshmukh (Demo)",
            email="dr.kavita.demo@cervicare-demo.org",
            password="DemoPass@2026",
            role="doctor",
        )
        if not db.query(models.Doctor).filter(models.Doctor.user_id == doc_user.id).first():
            db.add(models.Doctor(
                user_id=doc_user.id,
                specialization="Gynecologist & Obstetrician",
                qualification="MBBS, MD (Obstetrics & Gynecology)",
                registration_number="DEMO-MP-2026-001",
                clinic_name="Asha Women's Demo Clinic (Fictional)",
                location="Indore, Madhya Pradesh",
                mobile="9000000202",
                availability="Mon–Sat, 10:00 AM – 6:00 PM (Demo)",
                consultation_fee="₹500 (Demo)",
                bio="Fictional demo gynecologist profile prepared for hackathon judging.",
                latitude=22.7196,
                longitude=75.8577,
                verified=False,
                verification_status="pending",
            ))
        print(f"Doctor: {doc_user.email} ({'created' if created else 'exists'}) [pending verification]")

        # 4. Fictional Demo Service Provider (pending verification intentionally)
        prov_user, created = upsert_demo_user(
            db,
            name="Swasthya Demo Coordinator",
            email="carelab.demo@cervicare-demo.org",
            password="DemoPass@2026",
            role="provider",
        )
        if not db.query(models.Provider).filter(models.Provider.user_id == prov_user.id).first():
            db.add(models.Provider(
                user_id=prov_user.id,
                service_type="Home Sample Collection & Vaccination",
                organization_name="Swasthya Demo Home Diagnostics (Fictional)",
                location="Indore, Madhya Pradesh",
                mobile="9000000303",
                availability="Daily, 7:00 AM – 7:00 PM (Demo)",
                description="Fictional demo home healthcare & sample collection provider.",
                latitude=22.7244,
                longitude=75.8839,
                verified=False,
                verification_status="pending",
            ))
        print(f"Provider: {prov_user.email} ({'created' if created else 'exists'}) [pending verification]")

        # 5. Verified Demo Gynecologist (ready for immediate Patient booking demo)
        vdoc_user, created = upsert_demo_user(
            db,
            name="Ananya Sharma (Demo)",
            email="dr.ananya.demo@cervicare-demo.org",
            password="DemoPass@2026",
            role="doctor",
        )
        if not db.query(models.Doctor).filter(models.Doctor.user_id == vdoc_user.id).first():
            db.add(models.Doctor(
                user_id=vdoc_user.id,
                specialization="Preventive Gynecologic Oncology",
                qualification="MBBS, MS (OBGYN)",
                registration_number="DEMO-MP-2026-002",
                clinic_name="Niramaya Women's Care (Demo)",
                location="Indore, Madhya Pradesh",
                mobile="9000000204",
                availability="Mon–Sat, 9:30 AM – 5:30 PM (Demo)",
                consultation_fee="₹400 (Demo)",
                bio="Fictional verified demo gynecologist for immediate appointment & clinical workflow demo.",
                latitude=22.7310,
                longitude=75.8710,
                verified=True,
                verification_status="verified",
                verification_notes="Demo account pre-verified for live consultation walkthrough.",
            ))
        print(f"Verified Doctor: {vdoc_user.email} ({'created' if created else 'exists'}) [verified]")

        # 6. Verified Demo Service Provider (ready for immediate Home Care / Sample / Vaccine booking)
        vprov_user, created = upsert_demo_user(
            db,
            name="LifeCare Demo Diagnostics",
            email="lifecare.demo@cervicare-demo.org",
            password="DemoPass@2026",
            role="provider",
        )
        if not db.query(models.Provider).filter(models.Provider.user_id == vprov_user.id).first():
            db.add(models.Provider(
                user_id=vprov_user.id,
                service_type="Home Sample Collection & HPV Vaccination",
                organization_name="LifeCare Home Diagnostics (Demo)",
                location="Indore, Madhya Pradesh",
                mobile="9000000304",
                availability="Daily, 7:00 AM – 8:00 PM (Demo)",
                description="Fictional verified demo provider for home sample collection, vaccination visits, and home care.",
                offered_services='["Home Sample Collection", "HPV DNA Sample Pickup", "HPV Vaccination Visit", "Home Healthcare Services"]',
                pricing_info="Home Sample Collection: ₹350 | HPV DNA Pickup: ₹1,200 | Home Care Visit: ₹500 (Demo)",
                latitude=22.7400,
                longitude=75.8800,
                verified=True,
                verification_status="verified",
                verification_notes="Demo provider pre-verified for live booking walkthrough.",
            ))
        print(f"Verified Provider: {vprov_user.email} ({'created' if created else 'exists'}) [verified]")

        db.commit()
        print("Demo accounts seeded safely without modifying existing records.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
