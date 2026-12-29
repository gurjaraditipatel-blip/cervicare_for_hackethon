import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
  RefreshControl,
  Platform,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as DocumentPicker from 'expo-document-picker';
import { COLORS, RADIUS, formatDateTime } from '../theme';
import {
  Card,
  StatTile,
  Badge,
  PrimaryButton,
  SecondaryButton,
  InputField,
  EmptyState,
  SegmentedTabs,
  ScreenHeader,
} from '../components/UI';
import {
  getDoctorDashboard,
  updateAppointmentStatus,
  getAuthorizedPatients,
  getAuthorizedPatientDetail,
  createMedicalRecord,
  uploadMedicalRecordFile,
  createReferral,
  updateMyDoctorProfile,
} from '../services/api';
import { downloadAuthenticatedRecord } from '../utils/fileDownload';
import Messages from './Messages';
import Notifications from './Notifications';

function toLocalIso(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${h}:${min}:00`;
}

export default function DoctorDashboard({ onLogout }) {
  const [tab, setTab] = useState('appointments');
  const [subScreen, setSubScreen] = useState(null); // null | 'messages' | 'notifications' | 'patient_detail'
  const [chatCounterpart, setChatCounterpart] = useState(null);

  const [data, setData] = useState(null);
  const [patients, setPatients] = useState([]);
  const [selectedPatientDetail, setSelectedPatientDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Reschedule state
  const [rescheduleId, setRescheduleId] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState('2026-12-30T11:00:00');
  const [reschedPickedDate, setReschedPickedDate] = useState(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const [showReschedDatePicker, setShowReschedDatePicker] = useState(false);
  const [showReschedTimePicker, setShowReschedTimePicker] = useState(false);
  const [doctorNotes, setDoctorNotes] = useState('');

  // Add medical record state inside Patient Detail
  const [recTitle, setRecTitle] = useState('');
  const [recType, setRecType] = useState('Consultation Note');
  const [recDesc, setRecDesc] = useState('');
  const [recDiagnosis, setRecDiagnosis] = useState('');
  const [recTests, setRecTests] = useState('');
  const [recRx, setRecRx] = useState('');
  const [recPlan, setRecPlan] = useState('');
  const [recFollowUp, setRecFollowUp] = useState('');
  const [recFile, setRecFile] = useState(null);

  // Referral state inside Patient Detail
  const [refReason, setRefReason] = useState('');
  const [refTests, setRefTests] = useState('Colposcopy / Biopsy');
  const [refHospital, setRefHospital] = useState('');
  const [refUrgency, setRefUrgency] = useState('priority');

  // Profile form state
  const [profName, setProfName] = useState('');
  const [profSpec, setProfSpec] = useState('');
  const [profQual, setProfQual] = useState('');
  const [profReg, setProfReg] = useState('');
  const [profClinic, setProfClinic] = useState('');
  const [profLoc, setProfLoc] = useState('');
  const [profMobile, setProfMobile] = useState('');
  const [profAvail, setProfAvail] = useState('');
  const [profFee, setProfFee] = useState('');
  const [profBio, setProfBio] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    try {
      const dash = await getDoctorDashboard();
      setData(dash);
      const d = dash?.doctor || {};
      if (d.verified) {
        const pts = await getAuthorizedPatients().catch(() => []);
        setPatients(Array.isArray(pts) ? pts : []);
      } else {
        setPatients([]);
      }
      setProfName(d.name || '');
      setProfSpec(d.specialization || '');
      setProfQual(d.qualification || '');
      setProfReg(d.registration_number || '');
      setProfClinic(d.clinic_name || '');
      setProfLoc(d.location || '');
      setProfMobile(d.mobile || '');
      setProfAvail(d.availability || '');
      setProfFee(d.consultation_fee || '');
      setProfBio(d.bio || '');
    } catch (err) {
      Alert.alert('Doctor Dashboard', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleStatusUpdate = (id, status, extra = {}) => {
    const run = async () => {
      try {
        await updateAppointmentStatus(id, { status, ...extra });
        Alert.alert('Updated', `Appointment marked ${status}.`);
        setRescheduleId(null);
        setDoctorNotes('');
        loadAll();
      } catch (err) {
        Alert.alert('Update Failed', err.message);
      }
    };
    if (status === 'rejected') {
      Alert.alert('Reject Appointment', 'Are you sure you want to reject this appointment request?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reject', style: 'destructive', onPress: run },
      ]);
      return;
    }
    run();
  };

  const openPatientDetail = async (patientId) => {
    try {
      setLoading(true);
      const detail = await getAuthorizedPatientDetail(patientId);
      setSelectedPatientDetail(detail);
      setSubScreen('patient_detail');
    } catch (err) {
      Alert.alert('Access Error', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePickRecordFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*', 'text/plain'],
        copyToCacheDirectory: true,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        if (asset.size && asset.size > 10 * 1024 * 1024) {
          Alert.alert('File Too Large', 'Maximum allowed file size is 10 MB.');
          return;
        }
        setRecFile(asset);
      }
    } catch (err) {
      Alert.alert('File Picker Error', err.message || 'Unable to select file.');
    }
  };

  const handleAddRecord = async () => {
    if (!recDesc.trim() || !selectedPatientDetail) {
      Alert.alert('Required', 'Enter clinical description / observation.');
      return;
    }
    try {
      setSaving(true);
      const targetPatientId = selectedPatientDetail.patient.patient_id;
      if (recFile) {
        const fd = new FormData();
        fd.append('patient_id', String(targetPatientId));
        fd.append('record_type', recType.trim());
        fd.append('title', recTitle.trim() || recType.trim());
        fd.append('description', recDesc.trim());
        if (recDiagnosis.trim()) fd.append('diagnosis', recDiagnosis.trim());
        if (recTests.trim()) fd.append('recommended_tests', recTests.trim());
        if (recRx.trim()) fd.append('prescription', recRx.trim());
        if (recPlan.trim()) fd.append('treatment_plan', recPlan.trim());
        if (recFollowUp.trim()) fd.append('follow_up_date', recFollowUp.trim());
        if (recFile.file) {
          fd.append('file', recFile.file, recFile.name || 'report.pdf');
        } else {
          fd.append('file', {
            uri: recFile.uri,
            name: recFile.name || 'report.pdf',
            type: recFile.mimeType || 'application/octet-stream',
          });
        }
        await uploadMedicalRecordFile(fd);
      } else {
        await createMedicalRecord({
          patient_id: targetPatientId,
          title: recTitle.trim() || recType.trim(),
          record_type: recType.trim(),
          description: recDesc.trim(),
          diagnosis: recDiagnosis.trim() || null,
          recommended_tests: recTests.trim() || null,
          prescription: recRx.trim() || null,
          treatment_plan: recPlan.trim() || null,
          follow_up_date: recFollowUp.trim() || null,
        });
      }
      setRecTitle('');
      setRecDesc('');
      setRecDiagnosis('');
      setRecTests('');
      setRecRx('');
      setRecPlan('');
      setRecFollowUp('');
      setRecFile(null);
      Alert.alert('Saved', 'Medical record added and patient notified.');
      openPatientDetail(targetPatientId);
    } catch (err) {
      Alert.alert('Failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenPatientFile = async (record) => {
    try {
      await downloadAuthenticatedRecord(record.id, record.file_name);
    } catch (err) {
      Alert.alert('File Access Error', err.message);
    }
  };

  const handleCreateReferral = async () => {
    if (!refReason.trim() || !selectedPatientDetail) {
      Alert.alert('Required', 'Please specify referral reason.');
      return;
    }
    try {
      setSaving(true);
      await createReferral({
        patient_id: selectedPatientDetail.patient.patient_id,
        reason: refReason.trim(),
        recommended_tests: refTests.trim() || null,
        hospital_name: refHospital.trim() || null,
        urgency: refUrgency,
      });
      setRefReason('');
      setRefHospital('');
      Alert.alert('Referral Issued', 'Government hospital referral saved and patient notified.');
      openPatientDetail(selectedPatientDetail.patient.patient_id);
    } catch (err) {
      Alert.alert('Referral Failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async () => {
    try {
      setSaving(true);
      await updateMyDoctorProfile({
        name: profName.trim() || undefined,
        specialization: profSpec.trim() || undefined,
        qualification: profQual.trim() || undefined,
        registration_number: profReg.trim() || undefined,
        clinic_name: profClinic.trim() || undefined,
        location: profLoc.trim() || undefined,
        mobile: profMobile.trim() || undefined,
        availability: profAvail.trim() || undefined,
        consultation_fee: profFee.trim() || undefined,
        bio: profBio.trim() || undefined,
      });
      Alert.alert('Updated', 'Doctor profile saved to PostgreSQL.');
      loadAll();
    } catch (err) {
      Alert.alert('Profile Update Failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  if (subScreen === 'messages') {
    return (
      <Messages
        role="doctor"
        initialCounterpart={chatCounterpart}
        onBack={() => {
          setChatCounterpart(null);
          setSubScreen(null);
        }}
      />
    );
  }

  if (subScreen === 'notifications') {
    return (
      <Notifications
        color={COLORS.teal}
        onBack={() => {
          setSubScreen(null);
          loadAll();
        }}
      />
    );
  }

  if (subScreen === 'patient_detail' && selectedPatientDetail) {
    const p = selectedPatientDetail.patient;
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
        <ScreenHeader
          title={p.name}
          subtitle={`Patient ID #${p.patient_id} • Age: ${p.age || 'N/A'} • ${p.city || 'City N/A'}`}
          onBack={() => setSubScreen(null)}
          color={COLORS.teal}
        />

        <ScrollView contentContainerStyle={{ padding: 16 }}>
          <Card>
            <Text style={styles.cardHeading}>Authorized Patient Overview</Text>
            <Text style={styles.info}>Email: {p.email}</Text>
            <Text style={styles.info}>Mobile: {p.mobile || 'Not provided'}</Text>
            {!!p.address && <Text style={styles.info}>Address: {p.address}</Text>}
            <PrimaryButton
              title="Message Patient"
              color={COLORS.purple}
              style={{ marginTop: 12 }}
              onPress={() => {
                setChatCounterpart({
                  patient_id: p.patient_id,
                  counterpart_name: p.name,
                  counterpart_detail: `Age ${p.age || 'N/A'}`,
                });
                setSubScreen('messages');
              }}
            />
          </Card>

          <Text style={styles.sectionTitle}>
            Screening Assessment History ({selectedPatientDetail.assessments.length})
          </Text>
          {selectedPatientDetail.assessments.length === 0 ? (
            <EmptyState icon="📜" title="No assessments yet" />
          ) : (
            selectedPatientDetail.assessments.map((a) => (
              <Card key={a.assessment_id}>
                <View style={styles.topRow}>
                  <Badge
                    label={a.assessment_type === 'ml_risk_factors' ? 'ML + SHAP' : 'Symptoms'}
                    bg={a.assessment_type === 'ml_risk_factors' ? COLORS.tealLight : COLORS.primaryLight}
                    color={a.assessment_type === 'ml_risk_factors' ? COLORS.tealDark : COLORS.primaryDark}
                  />
                  <Text style={styles.metaSmall}>{formatDateTime(a.created_at)}</Text>
                </View>
                <Text style={styles.cardHeading}>{a.risk_level || 'Saved'}</Text>
                <Text style={styles.info}>Symptoms/Input: {(a.symptoms || []).join(', ')}</Text>
                {!!a.duration && <Text style={styles.info}>Duration: {a.duration}</Text>}
                {a.ml_probability !== null && a.ml_probability !== undefined && (
                  <Text style={[styles.info, { color: COLORS.tealDark, fontWeight: '700' }]}>
                    ML Score: {(a.ml_probability * 100).toFixed(1)}%
                  </Text>
                )}
                <Text style={[styles.info, { marginTop: 6 }]}>{a.guidance}</Text>

                {Array.isArray(a.shap_explanation) && a.shap_explanation.length > 0 && (
                  <View style={styles.shapBox}>
                    <Text style={styles.shapTitle}>SHAP Factor Contributions</Text>
                    {a.shap_explanation.slice(0, 6).map((sh) => {
                      const maxAbs = Math.max(
                        ...a.shap_explanation.slice(0, 6).map((x) => Math.abs(x.shap_value || 0)),
                        0.001
                      );
                      const pct = Math.max(6, Math.round((Math.abs(sh.shap_value || 0) / maxAbs) * 100));
                      const barColor =
                        sh.impact === 'increases_risk'
                          ? COLORS.danger
                          : sh.impact === 'decreases_risk'
                          ? COLORS.primary
                          : COLORS.textLight;
                      return (
                        <View key={sh.feature} style={{ marginTop: 6 }}>
                          <View style={styles.topRow}>
                            <Text style={styles.shapLabel}>{sh.label}</Text>
                            <Text style={[styles.shapVal, { color: barColor }]}>
                              {sh.shap_value >= 0 ? '+' : ''}{Number(sh.shap_value).toFixed(4)}
                            </Text>
                          </View>
                          <View style={styles.shapTrack}>
                            <View style={[styles.shapBar, { width: `${pct}%`, backgroundColor: barColor }]} />
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </Card>
            ))
          )}

          <Text style={styles.sectionTitle}>
            Patient Medical Records & Reports ({selectedPatientDetail.medical_records?.length || 0})
          </Text>
          {!selectedPatientDetail.medical_records?.length ? (
            <EmptyState icon="📋" title="No medical records yet" />
          ) : (
            selectedPatientDetail.medical_records.map((r) => (
              <Card key={r.id}>
                <View style={styles.topRow}>
                  <Badge label={r.record_type} bg={COLORS.tealLight} color={COLORS.tealDark} />
                  <Text style={styles.metaSmall}>{r.report_date || formatDateTime(r.created_at)}</Text>
                </View>
                <Text style={styles.cardHeading}>{r.title || r.record_type}</Text>
                {!!r.doctor_name && (
                  <Text style={[styles.info, { color: COLORS.teal, fontWeight: '700' }]}>
                    Authored by Dr. {r.doctor_name}
                  </Text>
                )}
                <Text style={[styles.info, { color: COLORS.text }]}>{r.description}</Text>
                {!!r.diagnosis && (
                  <View style={styles.metaBox}>
                    <Text style={styles.metaLabel}>Diagnosis</Text>
                    <Text style={styles.metaVal}>{r.diagnosis}</Text>
                  </View>
                )}
                {!!r.recommended_tests && (
                  <View style={styles.metaBox}>
                    <Text style={styles.metaLabel}>Recommended Tests</Text>
                    <Text style={styles.metaVal}>{r.recommended_tests}</Text>
                  </View>
                )}
                {!!r.prescription && (
                  <View style={styles.metaBox}>
                    <Text style={styles.metaLabel}>Prescription</Text>
                    <Text style={styles.metaVal}>{r.prescription}</Text>
                  </View>
                )}
                {!!r.treatment_plan && (
                  <View style={styles.metaBox}>
                    <Text style={styles.metaLabel}>Treatment Plan</Text>
                    <Text style={styles.metaVal}>{r.treatment_plan}</Text>
                  </View>
                )}
                {!!r.follow_up_date && (
                  <Text style={[styles.info, { color: COLORS.purple, fontWeight: '700' }]}>
                    Follow-up Date: {r.follow_up_date}
                  </Text>
                )}
                {r.has_file && (
                  <SecondaryButton
                    title={`Open / Download (${r.file_name || 'Report'})`}
                    color={COLORS.teal}
                    style={{ marginTop: 10 }}
                    onPress={() => handleOpenPatientFile(r)}
                  />
                )}
              </Card>
            ))
          )}

          <Text style={styles.sectionTitle}>
            Previous Hospital Referrals ({selectedPatientDetail.referrals?.length || 0})
          </Text>
          {!selectedPatientDetail.referrals?.length ? (
            <EmptyState icon="🏥" title="No hospital referrals yet" />
          ) : (
            selectedPatientDetail.referrals.map((ref) => (
              <Card key={ref.id}>
                <View style={styles.topRow}>
                  <Badge status={ref.status} />
                  <Badge status={ref.urgency} label={`Urgency: ${String(ref.urgency || 'routine').toUpperCase()}`} />
                </View>
                <Text style={[styles.cardHeading, { marginTop: 6 }]}>{ref.recommended_facility_type}</Text>
                {!!ref.hospital_name && <Text style={styles.info}>Hospital: {ref.hospital_name}</Text>}
                <Text style={styles.info}>Reason: {ref.reason}</Text>
                {!!ref.recommended_tests && <Text style={styles.info}>Tests: {ref.recommended_tests}</Text>}
                {!!ref.notes && <Text style={styles.info}>Notes: {ref.notes}</Text>}
                <Text style={styles.metaSmall}>{formatDateTime(ref.created_at)}</Text>
              </Card>
            ))
          )}

          <Text style={styles.sectionTitle}>Add Diagnosis / Treatment Record</Text>
          <Card>
            <InputField label="Record Title" placeholder="e.g., Colposcopy Follow-up" value={recTitle} onChangeText={setRecTitle} />
            <InputField label="Record Type" value={recType} onChangeText={setRecType} />
            <InputField label="Clinical Observations" required multiline placeholder="Findings and observations" value={recDesc} onChangeText={setRecDesc} />
            <InputField label="Diagnosis Notes" multiline placeholder="Clinical impression" value={recDiagnosis} onChangeText={setRecDiagnosis} />
            <InputField label="Recommended Tests" placeholder="e.g., HPV DNA test, Pap smear, Colposcopy" value={recTests} onChangeText={setRecTests} />
            <InputField label="Prescription" multiline placeholder="Medications & dosage" value={recRx} onChangeText={setRecRx} />
            <InputField label="Treatment Plan" multiline placeholder="Care plan" value={recPlan} onChangeText={setRecPlan} />
            <InputField label="Follow-up Date (YYYY-MM-DD)" placeholder="2027-01-15" value={recFollowUp} onChangeText={setRecFollowUp} />

            <TouchableOpacity style={styles.filePicker} onPress={handlePickRecordFile}>
              <Text style={{ fontSize: 18 }}>{recFile ? '📎' : '📤'}</Text>
              <Text style={styles.filePickerText}>
                {recFile ? recFile.name : 'Optional: Attach Report File (PDF / Image / TXT)'}
              </Text>
            </TouchableOpacity>
            {recFile && (
              <TouchableOpacity onPress={() => setRecFile(null)} style={{ alignSelf: 'flex-end', marginBottom: 10 }}>
                <Text style={{ color: COLORS.danger, fontSize: 12, fontWeight: '700' }}>Remove Attachment</Text>
              </TouchableOpacity>
            )}

            <PrimaryButton title="Save Medical Record" color={COLORS.teal} loading={saving} onPress={handleAddRecord} />
          </Card>

          <Text style={styles.sectionTitle}>Recommend Government Hospital Referral</Text>
          <Card>
            <InputField
              label="Reason for Hospital Visit"
              required
              multiline
              placeholder="e.g., Requires colposcopy / cervical biopsy equipment"
              value={refReason}
              onChangeText={setRefReason}
            />
            <InputField label="Recommended Tests" value={refTests} onChangeText={setRefTests} />
            <InputField label="Hospital Name (Optional)" placeholder="Leave blank if patient chooses district hospital" value={refHospital} onChangeText={setRefHospital} />
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              {['routine', 'priority', 'urgent'].map((u) => (
                <TouchableOpacity
                  key={u}
                  style={[styles.chip, refUrgency === u && styles.chipActive]}
                  onPress={() => setRefUrgency(u)}
                >
                  <Text style={[styles.chipText, refUrgency === u && { color: '#FFFFFF' }]}>
                    {u.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <PrimaryButton title="Issue Hospital Referral" color={COLORS.purple} loading={saving} onPress={handleCreateReferral} />
          </Card>
        </ScrollView>
      </View>
    );
  }

  const doctorStatus =
    data?.doctor?.verification_status || (data?.doctor?.verified ? 'verified' : 'pending');

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadAll();
          }}
        />
      }
    >
      <View style={styles.header}>
        <View style={styles.topRow}>
          <View>
            <Text style={styles.brand}>CerviCare AI</Text>
            <Text style={styles.roleTag}>DOCTOR PORTAL</Text>
          </View>
          <View style={styles.headerBtns}>
            <TouchableOpacity style={styles.pillBtn} onPress={() => setSubScreen('messages')}>
              <Text style={styles.pillText}>💬</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pillBtn} onPress={() => setSubScreen('notifications')}>
              <Text style={styles.pillText}>
                🔔{data?.unread_notifications > 0 ? ` ${data.unread_notifications}` : ''}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pillBtn} onPress={onLogout}>
              <Text style={styles.pillText}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.welcome}>Dr. {data?.doctor?.name || 'Doctor'}</Text>
        <View style={styles.subtitleRow}>
          <Text style={styles.subtitle}>{data?.doctor?.specialization || 'Gynecology'}</Text>
          <Badge status={doctorStatus} />
        </View>
      </View>

      <View style={styles.body}>
        {data?.doctor && !data.doctor.verified && (
          <Card style={styles.verifyBanner}>
            <Text style={styles.verifyBannerTitle}>
              {doctorStatus === 'rejected'
                ? 'Account Verification Rejected'
                : 'Account Pending Admin Verification'}
            </Text>
            <Text style={styles.verifyBannerText}>
              {doctorStatus === 'rejected'
                ? 'Protected clinical actions and appointments remain locked until an Admin re-verifies your registration.'
                : 'You can update your profile now. Appointment approvals, patient records, and messaging unlock once an Admin verifies your medical registration.'}
              {data.doctor.verification_notes ? `\nAdmin Note: ${data.doctor.verification_notes}` : ''}
            </Text>
          </Card>
        )}

        <View style={styles.statsRow}>
          <StatTile label="Appointments" value={data?.total_appointments ?? 0} color={COLORS.teal} />
          <StatTile label="Pending" value={data?.pending_appointments ?? 0} color={COLORS.primary} />
          <StatTile label="Patients" value={data?.total_patients ?? 0} color={COLORS.purple} />
        </View>

        <SegmentedTabs
          tabs={[
            { key: 'appointments', label: 'Appointments' },
            { key: 'patients', label: `Patients (${patients.length})` },
            { key: 'profile', label: 'Profile' },
          ]}
          active={tab}
          onChange={setTab}
          activeColor={COLORS.teal}
        />

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.teal} style={{ marginTop: 30 }} />
        ) : tab === 'appointments' ? (
          data?.appointments?.length ? (
            data.appointments.map((ap) => (
              <Card key={ap.id}>
                <View style={styles.topRow}>
                  <Text style={styles.cardHeading}>{ap.patient_name}</Text>
                  <Badge status={ap.status} />
                </View>
                <Text style={styles.info}>
                  Patient ID #{ap.patient_id} • Age: {ap.patient_age || 'N/A'}
                </Text>
                <Text style={styles.info}>Requested: {formatDateTime(ap.date)}</Text>
                {!!ap.rescheduled_date && (
                  <Text style={[styles.info, { color: COLORS.info }]}>
                    Rescheduled: {formatDateTime(ap.rescheduled_date)}
                  </Text>
                )}
                {!!ap.doctor_notes && (
                  <Text style={[styles.info, { color: COLORS.tealDark }]}>
                    Notes: {ap.doctor_notes}
                  </Text>
                )}
                <Text style={styles.info}>Reason: {ap.reason || 'Not specified'}</Text>

                {ap.status === 'pending' && (
                  <View style={styles.actionRow}>
                    <PrimaryButton
                      title="Accept"
                      color={COLORS.success}
                      style={{ flex: 1 }}
                      onPress={() => handleStatusUpdate(ap.id, 'confirmed')}
                    />
                    <PrimaryButton
                      title="Reject"
                      color={COLORS.danger}
                      style={{ flex: 1 }}
                      onPress={() => handleStatusUpdate(ap.id, 'rejected')}
                    />
                  </View>
                )}

                {ap.status === 'rescheduled' && (
                  <View style={styles.actionRow}>
                    <PrimaryButton
                      title="Confirm Rescheduled"
                      color={COLORS.success}
                      style={{ flex: 1 }}
                      onPress={() => handleStatusUpdate(ap.id, 'confirmed')}
                    />
                  </View>
                )}

                {(ap.status === 'pending' || ap.status === 'confirmed' || ap.status === 'rescheduled') && (
                  <>
                    <View style={styles.actionRow}>
                      <SecondaryButton
                        title="Reschedule"
                        color={COLORS.info}
                        style={{ flex: 1 }}
                        onPress={() => {
                          if (rescheduleId === ap.id) {
                            setRescheduleId(null);
                          } else {
                            const nextDay = new Date(Date.now() + 24 * 60 * 60 * 1000);
                            nextDay.setHours(11, 0, 0, 0);
                            setReschedPickedDate(nextDay);
                            setRescheduleDate(toLocalIso(nextDay));
                            setRescheduleId(ap.id);
                          }
                        }}
                      />
                      <SecondaryButton
                        title="Open Patient"
                        color={COLORS.purple}
                        style={{ flex: 1 }}
                        onPress={() => openPatientDetail(ap.patient_id)}
                      />
                    </View>

                    {rescheduleId === ap.id && (
                      <View style={styles.reschedBox}>
                        {Platform.OS === 'web' ? (
                          <InputField
                            label="New Date/Time (ISO)"
                            value={rescheduleDate}
                            onChangeText={setRescheduleDate}
                            placeholder="2026-12-30T11:00:00"
                          />
                        ) : (
                          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                            <TouchableOpacity
                              style={styles.pickerBtn}
                              onPress={() => setShowReschedDatePicker(true)}
                            >
                              <Text style={styles.pickerLabel}>📅 Date</Text>
                              <Text style={styles.pickerValue}>{rescheduleDate.slice(0, 10)}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.pickerBtn}
                              onPress={() => setShowReschedTimePicker(true)}
                            >
                              <Text style={styles.pickerLabel}>⏰ Time</Text>
                              <Text style={styles.pickerValue}>{rescheduleDate.slice(11, 16)}</Text>
                            </TouchableOpacity>
                          </View>
                        )}

                        {showReschedDatePicker && Platform.OS !== 'web' && (
                          <DateTimePicker
                            value={reschedPickedDate}
                            mode="date"
                            minimumDate={new Date()}
                            onChange={(e, sel) => {
                              setShowReschedDatePicker(Platform.OS === 'ios');
                              if (sel) {
                                const next = new Date(reschedPickedDate);
                                next.setFullYear(sel.getFullYear(), sel.getMonth(), sel.getDate());
                                setReschedPickedDate(next);
                                setRescheduleDate(toLocalIso(next));
                              }
                            }}
                          />
                        )}

                        {showReschedTimePicker && Platform.OS !== 'web' && (
                          <DateTimePicker
                            value={reschedPickedDate}
                            mode="time"
                            is24Hour
                            onChange={(e, sel) => {
                              setShowReschedTimePicker(Platform.OS === 'ios');
                              if (sel) {
                                const next = new Date(reschedPickedDate);
                                next.setHours(sel.getHours(), sel.getMinutes(), 0, 0);
                                setReschedPickedDate(next);
                                setRescheduleDate(toLocalIso(next));
                              }
                            }}
                          />
                        )}

                        <InputField
                          label="Notes for Patient"
                          value={doctorNotes}
                          onChangeText={setDoctorNotes}
                          placeholder="Optional note"
                        />
                        <PrimaryButton
                          title="Confirm Reschedule"
                          color={COLORS.info}
                          onPress={() =>
                            handleStatusUpdate(ap.id, 'rescheduled', {
                              rescheduled_date: rescheduleDate.trim(),
                              doctor_notes: doctorNotes.trim() || undefined,
                            })
                          }
                        />
                      </View>
                    )}
                  </>
                )}

                {(ap.status === 'confirmed' || ap.status === 'rescheduled') && (
                  <PrimaryButton
                    title="Mark Completed"
                    color={COLORS.teal}
                    style={{ marginTop: 10 }}
                    onPress={() => handleStatusUpdate(ap.id, 'completed')}
                  />
                )}
              </Card>
            ))
          ) : (
            <EmptyState
              icon="📅"
              title="No appointments yet"
              message="Incoming patient consultation requests will appear here."
            />
          )
        ) : tab === 'patients' ? (
          !data?.doctor?.verified ? (
            <EmptyState
              icon="🛡️"
              title={doctorStatus === 'rejected' ? 'Verification Rejected' : 'Pending Admin Verification'}
              message="Patient clinical records and authorized patient lists are unlocked once an Admin verifies your medical registration."
            />
          ) : patients.length === 0 ? (
            <EmptyState
              icon="🔒"
              title="No authorized patients yet"
              message="For patient privacy, you only see patients who have booked an appointment or authorized care relationship with you."
            />
          ) : (
            patients.map((pt) => (
              <TouchableOpacity key={pt.patient_id} onPress={() => openPatientDetail(pt.patient_id)}>
                <Card>
                  <Text style={styles.cardHeading}>{pt.name}</Text>
                  <Text style={styles.info}>
                    Age: {pt.age || 'N/A'} • {pt.city || 'City N/A'} • Mobile: {pt.mobile || 'N/A'}
                  </Text>
                  <Text style={[styles.info, { color: COLORS.teal, fontWeight: '700', marginTop: 6 }]}>
                    {pt.assessments_count} assessments • {pt.medical_records_count} records • Tap to manage ›
                  </Text>
                </Card>
              </TouchableOpacity>
            ))
          )
        ) : (
          <Card>
            <InputField label="Full Name" value={profName} onChangeText={setProfName} />
            <InputField label="Specialization" value={profSpec} onChangeText={setProfSpec} />
            <InputField label="Qualification" value={profQual} onChangeText={setProfQual} />
            <InputField label="Medical Registration Number" value={profReg} onChangeText={setProfReg} />
            <InputField label="Clinic / Hospital Name" value={profClinic} onChangeText={setProfClinic} />
            <InputField label="Location / City" value={profLoc} onChangeText={setProfLoc} />
            <InputField label="Contact Number" value={profMobile} onChangeText={setProfMobile} keyboardType="phone-pad" />
            <InputField label="Availability" placeholder="e.g., Mon-Sat 10 AM - 6 PM" value={profAvail} onChangeText={setProfAvail} />
            <InputField label="Consultation Fee" placeholder="e.g., ₹500" value={profFee} onChangeText={setProfFee} />
            <InputField label="Bio / Summary" multiline value={profBio} onChangeText={setProfBio} />
            <PrimaryButton title="Save Doctor Profile" color={COLORS.teal} loading={saving} onPress={handleSaveProfile} />
          </Card>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    backgroundColor: COLORS.teal,
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 28,
    borderBottomLeftRadius: RADIUS.xl,
    borderBottomRightRadius: RADIUS.xl,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  brand: { color: '#FFFFFF', fontSize: 22, fontWeight: '900' },
  roleTag: { color: 'rgba(255,255,255,0.85)', fontSize: 10, fontWeight: '700', letterSpacing: 1, marginTop: 2 },
  headerBtns: { flexDirection: 'row', gap: 8 },
  pillBtn: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  pillText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  welcome: { color: '#FFFFFF', fontSize: 23, fontWeight: '800', marginTop: 18 },
  subtitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6 },
  subtitle: { color: 'rgba(255,255,255,0.9)', fontSize: 13, flex: 1 },
  body: { padding: 16 },
  verifyBanner: { backgroundColor: COLORS.warningBg, borderLeftWidth: 4, borderLeftColor: COLORS.warning, marginBottom: 14 },
  verifyBannerTitle: { fontSize: 14, fontWeight: '800', color: COLORS.warning },
  verifyBannerText: { fontSize: 12, color: '#5E420A', marginTop: 4, lineHeight: 18 },
  statsRow: { flexDirection: 'row', gap: 10, marginTop: -22, marginBottom: 14 },
  cardHeading: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  info: { fontSize: 13, color: COLORS.textMuted, marginTop: 4, lineHeight: 19 },
  metaSmall: { fontSize: 11, color: COLORS.textMuted, marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginTop: 16, marginBottom: 8 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  reschedBox: {
    backgroundColor: '#F5F7FB',
    padding: 12,
    borderRadius: RADIUS.sm,
    marginTop: 12,
  },
  pickerBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    padding: 10,
    backgroundColor: '#FFFFFF',
  },
  pickerLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  pickerValue: { fontSize: 14, fontWeight: '800', color: COLORS.info, marginTop: 2 },
  chip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  chipActive: { backgroundColor: COLORS.purple, borderColor: COLORS.purple },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  shapBox: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  shapTitle: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  shapLabel: { fontSize: 11, fontWeight: '700', color: COLORS.text },
  shapVal: { fontSize: 11, fontWeight: '800' },
  shapTrack: { height: 6, backgroundColor: '#EDF0F5', borderRadius: 3, overflow: 'hidden', marginTop: 2 },
  shapBar: { height: 6, borderRadius: 3 },
  metaBox: { backgroundColor: '#F5F7FB', borderRadius: 8, padding: 10, marginTop: 8 },
  metaLabel: { fontSize: 11, fontWeight: '800', color: COLORS.textMuted, textTransform: 'uppercase' },
  metaVal: { fontSize: 13, color: COLORS.text, marginTop: 2 },
  filePicker: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.teal,
    backgroundColor: COLORS.tealLight,
    borderRadius: RADIUS.sm,
    padding: 11,
    gap: 8,
    marginBottom: 12,
  },
  filePickerText: { fontSize: 12, fontWeight: '700', color: COLORS.tealDark, flex: 1 },
});
