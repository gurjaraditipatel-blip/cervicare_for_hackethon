import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  StatusBar,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

import { COLORS, RADIUS, SHADOW } from './src/theme';
import { InputField, PrimaryButton, DisclaimerBanner } from './src/components/UI';

import PatientDashboard from './src/screens/PatientDashboard';
import RiskAssessment from './src/screens/RiskAssessment';
import AssessmentHistory from './src/screens/AssessmentHistory';
import DoctorList from './src/screens/doctorlist';
import Appointment from './src/screens/Appointment';
import MedicalRecords from './src/screens/MedicalRecords';
import HouseService from './src/screens/houseService';
import PatientProfile from './src/screens/PatientProfile';
import Referrals from './src/screens/Referrals';
import Messages from './src/screens/Messages';
import Notifications from './src/screens/Notifications';
import DoctorDashboard from './src/screens/DoctorDashboard';
import ServiceProviderDashboard from './src/screens/ServiceProviderDashboard';
import AdminDashboard from './src/screens/AdminDashboard';
import VaccinationInfo from './src/screens/VaccinationInfo';

import {
  registerUser,
  loginUser,
  logoutUser,
  getSavedToken,
  getMe,
} from './src/services/api';

const ROLES = [
  {
    key: 'patient',
    name: 'Patient',
    icon: '👩',
    detail: 'AI Screening, Doctors, Records & Home Care',
    color: COLORS.primary,
  },
  {
    key: 'doctor',
    name: 'Doctor / Gynecologist',
    icon: '🩺',
    detail: 'Authorized Patients, Diagnoses & Appointments',
    color: COLORS.teal,
  },
  {
    key: 'provider',
    name: 'Service Provider',
    icon: '🏥',
    detail: 'Home Sample Collection & Vaccination Requests',
    color: COLORS.purple,
  },
  {
    key: 'admin',
    name: 'Admin Verification',
    icon: '🛡️',
    detail: 'Verify Doctor & Provider Credentials (Login Only)',
    color: '#1E2433',
  },
];

export default function App() {
  const [booting, setBooting] = useState(true);
  const [screen, setScreen] = useState('home');
  const [isLogin, setIsLogin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedDoctorForBooking, setSelectedDoctorForBooking] = useState(null);

  // Common user details
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState('patient');
  const [location, setLocation] = useState('');

  // Doctor fields
  const [specialization, setSpecialization] = useState('');
  const [qualification, setQualification] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [clinicName, setClinicName] = useState('');

  // Provider fields
  const [serviceType, setServiceType] = useState('');
  const [organizationName, setOrganizationName] = useState('');

  // Restore existing session on launch
  useEffect(() => {
    (async () => {
      try {
        const token = await getSavedToken();
        if (token) {
          const me = await getMe();
          if (me?.role) {
            setSelectedRole(me.role);
            setName(me.name || '');
            setScreen('dashboard');
          }
        }
      } catch {
        await logoutUser().catch(() => {});
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  const handleRoleSelection = (roleKey) => {
    setSelectedRole(roleKey);
    setIsLogin(true);
    setScreen('auth');
  };

  const handleAuthSubmit = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Required', 'Please enter your email address and password.');
      return;
    }
    if (loading) return;

    try {
      setLoading(true);
      if (isLogin) {
        const result = await loginUser(email.trim(), password);
        if (result.role !== selectedRole) {
          await logoutUser();
          Alert.alert(
            'Role Mismatch',
            `This account is registered as "${result.role}". Please choose the matching portal.`
          );
          return;
        }
        setName(result.name || '');
        setScreen('dashboard');
      } else {
        if (!name.trim()) {
          Alert.alert('Required', 'Please enter your full name.');
          return;
        }
        if (password.length < 8) {
          Alert.alert('Weak Password', 'Password must be at least 8 characters long.');
          return;
        }

        const payload = {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          role: selectedRole,
        };

        if (selectedRole === 'patient') {
          const numAge = Number(age);
          if (!age.trim() || !Number.isInteger(numAge) || numAge < 18 || numAge > 120) {
            Alert.alert('Invalid Age', 'Enter a valid age between 18 and 120.');
            return;
          }
          if (!/^\d{10}$/.test(mobile.trim())) {
            Alert.alert('Invalid Mobile', 'Enter a valid 10-digit mobile number.');
            return;
          }
          payload.age = numAge;
          payload.mobile = mobile.trim();
          payload.city = location.trim() || null;
        }

        if (selectedRole === 'doctor') {
          if (!specialization.trim() || !qualification.trim() || !registrationNumber.trim() || !location.trim()) {
            Alert.alert('Required', 'Please complete specialization, qualification, registration number, and location.');
            return;
          }
          if (mobile.trim() && !/^\d{10}$/.test(mobile.trim())) {
            Alert.alert('Invalid Mobile', 'Mobile number must be 10 digits if provided.');
            return;
          }
          payload.specialization = specialization.trim();
          payload.qualification = qualification.trim();
          payload.registration_number = registrationNumber.trim();
          payload.clinic_name = clinicName.trim() || null;
          payload.mobile = mobile.trim() || null;
          payload.location = location.trim();
        }

        if (selectedRole === 'provider') {
          if (!serviceType.trim() || !location.trim()) {
            Alert.alert('Required', 'Please enter service type and location.');
            return;
          }
          if (mobile.trim() && !/^\d{10}$/.test(mobile.trim())) {
            Alert.alert('Invalid Mobile', 'Mobile number must be 10 digits if provided.');
            return;
          }
          payload.service_type = serviceType.trim();
          payload.organization_name = organizationName.trim() || null;
          payload.mobile = mobile.trim() || null;
          payload.location = location.trim();
        }

        await registerUser(payload);
        Alert.alert(
          'Account Created',
          selectedRole === 'patient'
            ? 'Registration successful! Please login to continue.'
            : 'Registration successful! Your profile is marked Pending Verification until reviewed. You can login now.'
        );
        setIsLogin(true);
      }
    } catch (err) {
      Alert.alert('Authentication Error', err.message || 'Unable to proceed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await logoutUser().catch(() => {});
    setScreen('home');
    setIsLogin(true);
    setSelectedDoctorForBooking(null);
    setPassword('');
  };

  if (booting) {
    return (
      <View style={styles.bootWrap}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.bootText}>Loading CerviCare AI...</Text>
      </View>
    );
  }

  // Role Dashboards & Feature Screens
  if (screen === 'dashboard') {
    if (selectedRole === 'doctor') {
      return <DoctorDashboard onLogout={handleLogout} />;
    }
    if (selectedRole === 'provider') {
      return <ServiceProviderDashboard onLogout={handleLogout} />;
    }
    if (selectedRole === 'admin') {
      return <AdminDashboard onLogout={handleLogout} />;
    }
    return (
      <PatientDashboard
        patientName={name || 'Patient'}
        onSelectFeature={setScreen}
        onLogout={handleLogout}
      />
    );
  }

  if (screen === 'riskAssessment') {
    return (
      <RiskAssessment
        onBack={() => setScreen('dashboard')}
        onViewHistory={() => setScreen('assessmentHistory')}
        onFindDoctors={() => setScreen('doctorlist')}
      />
    );
  }

  if (screen === 'assessmentHistory') {
    return (
      <AssessmentHistory
        onBack={() => setScreen('dashboard')}
        onStartAssessment={() => setScreen('riskAssessment')}
      />
    );
  }

  if (screen === 'doctorlist') {
    return (
      <DoctorList
        onBack={() => setScreen('dashboard')}
        onBookDoctor={(doc) => {
          setSelectedDoctorForBooking(doc);
          setScreen('Appointment');
        }}
      />
    );
  }

  if (screen === 'Appointment') {
    return (
      <Appointment
        initialDoctor={selectedDoctorForBooking}
        onBack={() => {
          setSelectedDoctorForBooking(null);
          setScreen('dashboard');
        }}
      />
    );
  }

  if (screen === 'MedicalRecords') {
    return <MedicalRecords onBack={() => setScreen('dashboard')} />;
  }

  if (screen === 'houseService') {
    return <HouseService initialService="Home Healthcare Services" onBack={() => setScreen('dashboard')} />;
  }

  if (screen === 'homeSample') {
    return <HouseService initialService="Home Sample Collection" onBack={() => setScreen('dashboard')} />;
  }

  if (screen === 'vaccination') {
    return (
      <VaccinationInfo
        onBack={() => setScreen('dashboard')}
        onBookVaccination={() => setScreen('vaccinationBooking')}
        onFindDoctors={() => setScreen('doctorlist')}
      />
    );
  }

  if (screen === 'vaccinationBooking') {
    return (
      <HouseService
        initialService="HPV Vaccination Visit"
        onBack={() => setScreen('vaccination')}
      />
    );
  }

  if (screen === 'referrals') {
    return <Referrals onBack={() => setScreen('dashboard')} />;
  }

  if (screen === 'messages') {
    return <Messages role="patient" onBack={() => setScreen('dashboard')} />;
  }

  if (screen === 'notifications') {
    return <Notifications color={COLORS.primary} onBack={() => setScreen('dashboard')} />;
  }

  if (screen === 'PatientProfile') {
    return (
      <PatientProfile
        patientName={name || 'Patient'}
        onNameUpdated={(updated) => setName(updated)}
        onBack={() => setScreen('dashboard')}
      />
    );
  }

  const activeRoleObj = ROLES.find((r) => r.key === selectedRole) || ROLES[0];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.bg} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.logoWrap}>
          <Text style={styles.logoText}>C+</Text>
        </View>
        <Text style={styles.title}>CerviCare AI</Text>
        <Text style={styles.subtitle}>
          AI-Powered Cervical Health Screening & Healthcare Platform
        </Text>

        {screen === 'home' ? (
          <>
            <View style={styles.heroCard}>
              <Text style={styles.heroTitle}>Early Awareness Saves Lives</Text>
              <Text style={styles.heroText}>
                Real ML risk-factor screening with SHAP explainability, verified gynecologist workflows, medical records, and home care services.
              </Text>
            </View>

            <Text style={styles.sectionLabel}>Choose Your Portal</Text>
            {ROLES.map((role) => (
              <TouchableOpacity
                key={role.key}
                style={[styles.roleCard, { borderLeftColor: role.color }]}
                onPress={() => handleRoleSelection(role.key)}
              >
                <View style={[styles.roleIconWrap, { backgroundColor: `${role.color}18` }]}>
                  <Text style={styles.roleIcon}>{role.icon}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.roleTitle}>{role.name}</Text>
                  <Text style={styles.roleDetail}>{role.detail}</Text>
                </View>
                <Text style={[styles.arrow, { color: role.color }]}>›</Text>
              </TouchableOpacity>
            ))}

            <DisclaimerBanner />
          </>
        ) : (
          <View style={styles.authCard}>
            <TouchableOpacity onPress={() => setScreen('home')}>
              <Text style={[styles.backLink, { color: activeRoleObj.color }]}>‹ Back to Portals</Text>
            </TouchableOpacity>

            <Text style={styles.authTitle}>
              {isLogin ? `${activeRoleObj.name} Login` : `Register ${activeRoleObj.name}`}
            </Text>
            <Text style={styles.authSub}>
              {isLogin
                ? 'Sign in securely using your registered email.'
                : 'Create your persistent account stored in PostgreSQL.'}
            </Text>

            {!isLogin && (
              <>
                <InputField label="Full Name" required placeholder="Enter full name" value={name} onChangeText={setName} />

                {selectedRole === 'patient' && (
                  <>
                    <InputField
                      label="Age"
                      required
                      placeholder="18 - 120"
                      keyboardType="number-pad"
                      value={age}
                      onChangeText={(v) => setAge(v.replace(/[^0-9]/g, '').slice(0, 3))}
                    />
                    <InputField
                      label="Mobile Number"
                      required
                      placeholder="10-digit mobile number"
                      keyboardType="phone-pad"
                      maxLength={10}
                      value={mobile}
                      onChangeText={setMobile}
                    />
                    <InputField label="City / Location" placeholder="e.g., Indore" value={location} onChangeText={setLocation} />
                  </>
                )}

                {selectedRole === 'doctor' && (
                  <>
                    <InputField label="Specialization" required placeholder="e.g., Gynecologist" value={specialization} onChangeText={setSpecialization} />
                    <InputField label="Qualification" required placeholder="e.g., MBBS, MD" value={qualification} onChangeText={setQualification} />
                    <InputField label="Medical Registration Number" required placeholder="MCI / State reg. number" value={registrationNumber} onChangeText={setRegistrationNumber} />
                    <InputField label="Clinic / Hospital Name" placeholder="e.g., Women's Health Clinic" value={clinicName} onChangeText={setClinicName} />
                    <InputField label="Mobile Number" keyboardType="phone-pad" maxLength={10} placeholder="10-digit mobile number" value={mobile} onChangeText={setMobile} />
                    <InputField label="Location / City" required placeholder="e.g., Indore" value={location} onChangeText={setLocation} />
                  </>
                )}

                {selectedRole === 'provider' && (
                  <>
                    <InputField label="Organization / Lab Name" placeholder="e.g., City Diagnostic Care" value={organizationName} onChangeText={setOrganizationName} />
                    <InputField label="Service Type" required placeholder="Home Sample Collection / Vaccination" value={serviceType} onChangeText={setServiceType} />
                    <InputField label="Mobile Number" keyboardType="phone-pad" maxLength={10} placeholder="10-digit mobile number" value={mobile} onChangeText={setMobile} />
                    <InputField label="Service Location / City" required placeholder="e.g., Indore" value={location} onChangeText={setLocation} />
                  </>
                )}
              </>
            )}

            <InputField
              label="Email Address"
              required
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
            />
            <InputField
              label="Password"
              required
              placeholder={isLogin ? 'Enter password' : 'Minimum 8 characters'}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />

            <PrimaryButton
              title={isLogin ? 'Sign In' : 'Create Account'}
              color={activeRoleObj.color}
              loading={loading}
              onPress={handleAuthSubmit}
              style={{ marginTop: 8 }}
            />

            {selectedRole !== 'admin' ? (
              <TouchableOpacity style={styles.switchBtn} onPress={() => setIsLogin(!isLogin)}>
                <Text style={[styles.switchText, { color: activeRoleObj.color }]}>
                  {isLogin ? "Don't have an account? Register" : 'Already have an account? Login'}
                </Text>
              </TouchableOpacity>
            ) : (
              <Text style={{ textAlign: 'center', fontSize: 11, color: COLORS.textMuted, marginTop: 14 }}>
                Admin accounts cannot self-register. Use authorized credentials only.
              </Text>
            )}
          </View>
        )}

        <Text style={styles.footer}>CerviCare AI © 2026 • Cervical Health Screening & Care</Text>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bootWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  bootText: { marginTop: 12, color: COLORS.textMuted, fontWeight: '600' },
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 40, width: '100%', maxWidth: 520, alignSelf: 'center' },
  logoWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: 18,
    borderWidth: 2,
    borderColor: COLORS.primary,
  },
  logoText: { fontSize: 28, fontWeight: '900', color: COLORS.primary },
  title: { fontSize: 30, fontWeight: '900', color: COLORS.text, textAlign: 'center', marginTop: 12 },
  subtitle: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', marginTop: 4 },
  heroCard: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    padding: 20,
    marginTop: 22,
    ...SHADOW.soft,
  },
  heroTitle: { fontSize: 19, fontWeight: '800', color: '#FFFFFF' },
  heroText: { fontSize: 13, color: 'rgba(255,255,255,0.92)', marginTop: 7, lineHeight: 20 },
  sectionLabel: { fontSize: 17, fontWeight: '800', color: COLORS.text, marginTop: 24, marginBottom: 12 },
  roleCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderLeftWidth: 4,
    gap: 12,
    ...SHADOW.card,
  },
  roleIconWrap: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  roleIcon: { fontSize: 24 },
  roleTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  roleDetail: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  arrow: { fontSize: 26, fontWeight: '700' },
  authCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 20,
    marginTop: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOW.card,
  },
  backLink: { fontSize: 14, fontWeight: '700', marginBottom: 12 },
  authTitle: { fontSize: 22, fontWeight: '800', color: COLORS.text },
  authSub: { fontSize: 13, color: COLORS.textMuted, marginTop: 4, marginBottom: 18 },
  switchBtn: { alignItems: 'center', marginTop: 18 },
  switchText: { fontSize: 14, fontWeight: '700' },
  footer: { textAlign: 'center', fontSize: 11, color: COLORS.textLight, marginTop: 26 },
});
