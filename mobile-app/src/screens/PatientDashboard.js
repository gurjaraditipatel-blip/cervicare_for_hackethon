import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { COLORS, RADIUS, SHADOW, formatDateTime } from '../theme';
import { StatTile, Badge, DisclaimerBanner, Card } from '../components/UI';
import { getPatientDashboard } from '../services/api';

const QUICK_FEATURES = [
  { key: 'riskAssessment', icon: '🧠', title: 'AI Risk Assessment', desc: 'Symptoms & ML + SHAP', accent: COLORS.primary },
  { key: 'assessmentHistory', icon: '📜', title: 'Assessment History', desc: 'Past screenings & scores', accent: COLORS.purple },
  { key: 'doctorlist', icon: '👩‍⚕️', title: 'Find Gynecologists', desc: 'Search clinics & profiles', accent: COLORS.teal },
  { key: 'Appointment', icon: '📅', title: 'Book Appointment', desc: 'Schedule & manage visits', accent: COLORS.primary },
  { key: 'MedicalRecords', icon: '📋', title: 'Medical Records', desc: 'Reports & prescriptions', accent: COLORS.teal },
  { key: 'messages', icon: '💬', title: 'Doctor Chat', desc: 'Secure messaging', accent: COLORS.purple },
  { key: 'houseService', icon: '🏠', title: 'Home Healthcare', desc: 'Care visits at home', accent: COLORS.teal },
  { key: 'homeSample', icon: '🧪', title: 'Home Sample Test', desc: 'Diagnostic collection', accent: COLORS.primary },
  { key: 'vaccination', icon: '💉', title: 'Vaccination', desc: 'HPV guide & booking', accent: COLORS.purple },
  { key: 'referrals', icon: '🏥', title: 'Hospital Referral', desc: 'Govt. diagnostic care', accent: COLORS.teal },
  { key: 'PatientProfile', icon: '👤', title: 'Patient Profile', desc: 'Personal details', accent: COLORS.primary },
];

export default function PatientDashboard({ patientName = 'Patient', onSelectFeature, onLogout }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const res = await getPatientDashboard();
      setData(res);
    } catch {
      // Keep UI usable even if dashboard refresh transiently fails
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const counts = data?.counts || {};
  const displayName = data?.patient?.name || patientName || 'Patient';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
        />
      }
    >
      <View style={styles.header}>
        <View style={styles.topRow}>
          <View>
            <Text style={styles.brand}>CerviCare AI</Text>
            <Text style={styles.roleTag}>PATIENT PORTAL</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => onSelectFeature('notifications')}
            >
              <Text style={styles.iconBtnText}>
                🔔{counts.unread_notifications > 0 ? ` ${counts.unread_notifications}` : ''}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.logoutPill} onPress={onLogout}>
              <Text style={styles.logoutText}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.welcome}>Hello, {displayName}</Text>
        <Text style={styles.subtitle}>
          Proactive cervical health screening, trusted gynecologists, and home care in one place.
        </Text>
      </View>

      <View style={styles.body}>
        {loading ? (
          <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 14 }} />
        ) : (
          <View style={styles.statsRow}>
            <StatTile label="Assessments" value={counts.assessments ?? 0} color={COLORS.primary} />
            <StatTile label="Appointments" value={counts.appointments ?? 0} color={COLORS.teal} />
            <StatTile label="Records" value={counts.medical_records ?? 0} color={COLORS.purple} />
          </View>
        )}

        {data?.latest_assessment && (
          <Card style={styles.latestCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.latestHeading}>Latest Screening</Text>
              <Badge
                label={data.latest_assessment.assessment_type === 'ml_risk_factors' ? 'ML Model' : 'Symptom Check'}
                bg={data.latest_assessment.assessment_type === 'ml_risk_factors' ? COLORS.tealLight : COLORS.primaryLight}
                color={data.latest_assessment.assessment_type === 'ml_risk_factors' ? COLORS.tealDark : COLORS.primaryDark}
              />
            </View>
            <Text style={styles.latestRisk}>{data.latest_assessment.risk_level || 'Saved'}</Text>
            <Text style={styles.latestMeta}>
              ID: {data.latest_assessment.assessment_code || `#${data.latest_assessment.assessment_id}`} •{' '}
              {formatDateTime(data.latest_assessment.created_at)}
            </Text>
            <TouchableOpacity onPress={() => onSelectFeature('assessmentHistory')}>
              <Text style={styles.viewHistoryLink}>View full assessment history ›</Text>
            </TouchableOpacity>
          </Card>
        )}

        <Text style={styles.sectionTitle}>Healthcare Services</Text>
        <View style={styles.grid}>
          {QUICK_FEATURES.map((item) => (
            <TouchableOpacity
              key={item.key}
              style={styles.gridCard}
              onPress={() => onSelectFeature(item.key)}
            >
              <View style={[styles.iconWrap, { backgroundColor: `${item.accent}18` }]}>
                <Text style={styles.gridIcon}>{item.icon}</Text>
              </View>
              <Text style={styles.gridTitle}>{item.title}</Text>
              <Text style={styles.gridDesc}>{item.desc}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <DisclaimerBanner />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 28,
    borderBottomLeftRadius: RADIUS.xl,
    borderBottomRightRadius: RADIUS.xl,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: '#FFFFFF', fontSize: 22, fontWeight: '900' },
  roleTag: { color: 'rgba(255,255,255,0.85)', fontSize: 10, fontWeight: '700', letterSpacing: 1, marginTop: 2 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  iconBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  logoutPill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  logoutText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  welcome: { color: '#FFFFFF', fontSize: 24, fontWeight: '800', marginTop: 20 },
  subtitle: { color: 'rgba(255,255,255,0.9)', fontSize: 13, marginTop: 6, lineHeight: 19 },
  body: { padding: 16 },
  statsRow: { flexDirection: 'row', gap: 10, marginTop: -22, marginBottom: 14 },
  latestCard: { borderLeftWidth: 4, borderLeftColor: COLORS.teal, marginBottom: 14 },
  latestHeading: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, textTransform: 'uppercase' },
  latestRisk: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginTop: 6 },
  latestMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  viewHistoryLink: { fontSize: 13, color: COLORS.teal, fontWeight: '700', marginTop: 10 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginVertical: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  gridCard: {
    width: '48.2%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOW.card,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  gridIcon: { fontSize: 22 },
  gridTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  gridDesc: { fontSize: 11, color: COLORS.textMuted, marginTop: 3 },
});
