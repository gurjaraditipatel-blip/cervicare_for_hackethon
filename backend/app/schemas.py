from pydantic import BaseModel, EmailStr, Field


class RegisterData(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: str
    age: int | None = Field(default=None, ge=18, le=120)
    mobile: str | None = Field(default=None, max_length=20)
    city: str | None = Field(default=None, max_length=100)
    address: str | None = None
    specialization: str | None = Field(default=None, max_length=120)
    qualification: str | None = Field(default=None, max_length=200)
    registration_number: str | None = Field(default=None, max_length=100)
    clinic_name: str | None = Field(default=None, max_length=200)
    availability: str | None = Field(default=None, max_length=255)
    consultation_fee: str | None = Field(default=None, max_length=50)
    location: str | None = Field(default=None, max_length=200)
    service_type: str | None = Field(default=None, max_length=120)
    organization_name: str | None = Field(default=None, max_length=200)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class LoginData(BaseModel):
    email: EmailStr
    password: str


class PatientProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    age: int | None = Field(default=None, ge=18, le=120)
    mobile: str | None = Field(default=None, max_length=20)
    city: str | None = Field(default=None, max_length=100)
    address: str | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class DoctorProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    specialization: str | None = Field(default=None, max_length=120)
    qualification: str | None = Field(default=None, max_length=200)
    registration_number: str | None = Field(default=None, max_length=100)
    clinic_name: str | None = Field(default=None, max_length=200)
    location: str | None = Field(default=None, max_length=200)
    mobile: str | None = Field(default=None, max_length=20)
    availability: str | None = Field(default=None, max_length=255)
    consultation_fee: str | None = Field(default=None, max_length=50)
    bio: str | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class ProviderProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    service_type: str | None = Field(default=None, max_length=120)
    organization_name: str | None = Field(default=None, max_length=200)
    location: str | None = Field(default=None, max_length=200)
    mobile: str | None = Field(default=None, max_length=20)
    description: str | None = None
    availability: str | None = Field(default=None, max_length=255)
    offered_services: list[str] | None = None
    pricing_info: str | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class AssessmentCreate(BaseModel):
    age: int = Field(ge=18, le=100)
    symptoms: list[str] = Field(min_length=1)
    duration: str | None = Field(default=None, max_length=100)


class MLRiskInput(BaseModel):
    age: int = Field(ge=18, le=100)
    num_sexual_partners: float | None = Field(default=None, ge=0, le=50)
    first_sexual_intercourse: float | None = Field(default=None, ge=10, le=70)
    num_pregnancies: float | None = Field(default=None, ge=0, le=20)
    smokes: int | None = Field(default=None, ge=0, le=1)
    smokes_years: float | None = Field(default=None, ge=0, le=70)
    hormonal_contraceptives: int | None = Field(default=None, ge=0, le=1)
    hormonal_contraceptives_years: float | None = Field(default=None, ge=0, le=50)
    iud: int | None = Field(default=None, ge=0, le=1)
    iud_years: float | None = Field(default=None, ge=0, le=40)
    stds: int | None = Field(default=None, ge=0, le=1)
    stds_number: float | None = Field(default=None, ge=0, le=10)
    stds_hpv: int | None = Field(default=None, ge=0, le=1)
    dx_hpv: int | None = Field(default=None, ge=0, le=1)
    dx_cin: int | None = Field(default=None, ge=0, le=1)
    dx_cancer: int | None = Field(default=None, ge=0, le=1)
    dx: int | None = Field(default=None, ge=0, le=1)
    save_assessment: bool = True


class AppointmentRequest(BaseModel):
    doctor_id: int
    appointment_date: str
    reason: str | None = None


class AppointmentStatusUpdate(BaseModel):
    status: str
    rescheduled_date: str | None = None
    doctor_notes: str | None = None


class BookingCreate(BaseModel):
    provider_id: int
    service_type: str = Field(min_length=2, max_length=120)
    service_date: str = Field(min_length=4, max_length=50)
    service_address: str = Field(min_length=5)
    contact_phone: str | None = Field(default=None, max_length=20)
    notes: str | None = None


class BookingUpdate(BaseModel):
    status: str


class MedicalRecordCreate(BaseModel):
    patient_id: int | None = None
    title: str | None = Field(default=None, max_length=200)
    record_type: str = Field(min_length=2, max_length=100)
    description: str = Field(min_length=2)
    report_date: str | None = Field(default=None, max_length=30)
    diagnosis: str | None = None
    prescription: str | None = None
    treatment_plan: str | None = None
    recommended_tests: str | None = None
    follow_up_date: str | None = Field(default=None, max_length=30)


class ReferralCreate(BaseModel):
    patient_id: int | None = None
    assessment_id: int | None = None
    recommended_facility_type: str = Field(
        default="Government Hospital / District Gynecology Unit", max_length=120
    )
    hospital_name: str | None = Field(default=None, max_length=200)
    reason: str = Field(min_length=5)
    recommended_tests: str | None = None
    urgency: str = Field(default="routine")
    notes: str | None = None


class ReferralStatusUpdate(BaseModel):
    status: str
    hospital_name: str | None = Field(default=None, max_length=200)
    notes: str | None = None


class MessageCreate(BaseModel):
    patient_id: int | None = None
    doctor_id: int | None = None
    body: str = Field(min_length=1, max_length=2000)
