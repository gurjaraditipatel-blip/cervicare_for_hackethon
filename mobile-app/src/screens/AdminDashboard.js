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
} from 'react-native';
import { COLORS, RADIUS } from '../theme';
import {
  Card,
  StatTile,
  Badge,
  PrimaryButton,
  SecondaryButton,
  InputField,
  EmptyState,
  SegmentedTabs,
} from '../components/UI';
import {
  getAdminSummary,
  getAdminDoctors,
  verifyDoctorAccount,
  getAdminProviders,
  verifyProviderAccount,
} from '../services/api';

export default function AdminDashboard({ onLogout }) {
  const [tab, setTab] = useState('doctors');
  const [summary, setSummary] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [providers, setProviders] = useState([]);
  const [notesByKey, setNotesByKey] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyKey, setBusyKey] = useState(null);

  const load = async () => {
    try {
      const [sum, docs, provs] = await Promise.all([
        getAdminSummary(),
        getAdminDoctors(),
        getAdminProviders(),
      ]);
      setSummary(sum);
      setDoctors(Array.isArray(docs) ? docs : []);
      setProviders(Array.isArray(provs) ? provs : []);
    } catch (err) {
      Alert.alert('Admin Dashboard', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDoctorDecision = async (doctorId, status) => {
    const key = `doc-${doctorId}`;
    try {
      setBusyKey(key);
      await verifyDoctorAccount(doctorId, {
        status,
        notes: (notesByKey[key] || '').trim() || undefined,
      });
      Alert.alert('Verification Updated', `Doctor marked as ${status}.`);
      load();
    } catch (err) {
      Alert.alert('Update Failed', err.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleProviderDecision = async (providerId, status) => {
    const key = `prov-${providerId}`;
    try {
      setBusyKey(key);
      await verifyProviderAccount(providerId, {
        status,
        notes: (notesByKey[key] || '').trim() || undefined,
      });
      Alert.alert('Verification Updated', `Service provider marked as ${status}.`);
      load();
    } catch (err) {
      Alert.alert('Update Failed', err.message);
    } finally {
      setBusyKey(null);
    }
  };

  const pendingDoctors = summary?.doctors?.pending ?? 0;
  const pendingProviders = summary?.providers?.pending ?? 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 34 }}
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
            <Text style={styles.roleTag}>ADMIN VERIFICATION PORTAL</Text>
          </View>
          <TouchableOpacity style={styles.pillBtn} onPress={onLogout}>
            <Text style={styles.pillText}>Logout</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.welcome}>{summary?.admin_name || 'Administrator'}</Text>
        <Text style={styles.subtitle}>
          Review medical registration numbers and approve or reject doctor and provider accounts.
        </Text>
      </View>

      <View style={styles.body}>
        <View style={styles.statsRow}>
          <StatTile label="Patients" value={summary?.patients_total ?? 0} color={COLORS.primary} />
          <StatTile label="Doc Pending" value={pendingDoctors} color={COLORS.teal} />
          <StatTile label="Prov Pending" value={pendingProviders} color={COLORS.purple} />
        </View>

        <SegmentedTabs
          tabs={[
            { key: 'doctors', label: `Doctors (${doctors.length})` },
            { key: 'providers', label: `Providers (${providers.length})` },
          ]}
          active={tab}
          onChange={setTab}
          activeColor={COLORS.text}
        />

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.text} style={{ marginTop: 30 }} />
        ) : tab === 'doctors' ? (
          doctors.length === 0 ? (
            <EmptyState icon="🩺" title="No doctors registered" />
          ) : (
            doctors.map((d) => {
              const key = `doc-${d.doctor_id}`;
              const isBusy = busyKey === key;
              return (
                <Card key={d.doctor_id}>
                  <View style={styles.topRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>Dr. {d.name}</Text>
                      <Text style={styles.spec}>{d.specialization}</Text>
                    </View>
                    <Badge status={d.verification_status} />
                  </View>

                  <Text style={styles.detail}>Qualification: {d.qualification || 'Not provided'}</Text>
                  <Text style={styles.detail}>Reg. No.: {d.registration_number || 'Missing'}</Text>
                  {!!d.clinic_name && <Text style={styles.detail}>Clinic: {d.clinic_name}</Text>}
                  <Text style={styles.detail}>Location: {d.location || 'Not provided'}</Text>
                  <Text style={styles.detail}>Email: {d.email}</Text>
                  {!!d.mobile && <Text style={styles.detail}>Mobile: {d.mobile}</Text>}
                  {!!d.verification_notes && (
                    <Text style={[styles.detail, { color: COLORS.purple, marginTop: 6 }]}>
                      Last Review Note: {d.verification_notes}
                    </Text>
                  )}

                  <InputField
                    label="Review Notes (Optional)"
                    placeholder="e.g., Registration checked against state registry"
                    value={notesByKey[key] || ''}
                    onChangeText={(val) => setNotesByKey((prev) => ({ ...prev, [key]: val }))}
                    style={{ marginTop: 12, marginBottom: 10 }}
                  />

                  <View style={styles.actions}>
                    <PrimaryButton
                      title="Verify"
                      color={COLORS.success}
                      loading={isBusy}
                      style={{ flex: 1 }}
                      onPress={() => handleDoctorDecision(d.doctor_id, 'verified')}
                    />
                    <PrimaryButton
                      title="Reject"
                      color={COLORS.danger}
                      disabled={isBusy}
                      style={{ flex: 1 }}
                      onPress={() => handleDoctorDecision(d.doctor_id, 'rejected')}
                    />
                  </View>
                  {d.verification_status !== 'pending' && (
                    <SecondaryButton
                      title="Set Back to Pending"
                      color={COLORS.warning}
                      style={{ marginTop: 8 }}
                      disabled={isBusy}
                      onPress={() => handleDoctorDecision(d.doctor_id, 'pending')}
                    />
                  )}
                </Card>
              );
            })
          )
        ) : providers.length === 0 ? (
          <EmptyState icon="🏥" title="No service providers registered" />
        ) : (
          providers.map((p) => {
            const key = `prov-${p.provider_id}`;
            const isBusy = busyKey === key;
            return (
              <Card key={p.provider_id}>
                <View style={styles.topRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{p.organization_name || p.name}</Text>
                    <Text style={styles.spec}>{p.service_type}</Text>
                  </View>
                  <Badge status={p.verification_status} />
                </View>

                <Text style={styles.detail}>Contact Person: {p.name}</Text>
                <Text style={styles.detail}>Location: {p.location || 'Not provided'}</Text>
                <Text style={styles.detail}>Email: {p.email}</Text>
                {!!p.mobile && <Text style={styles.detail}>Mobile: {p.mobile}</Text>}
                {!!p.verification_notes && (
                  <Text style={[styles.detail, { color: COLORS.purple, marginTop: 6 }]}>
                    Last Review Note: {p.verification_notes}
                  </Text>
                )}

                <InputField
                  label="Review Notes (Optional)"
                  placeholder="Verification remarks..."
                  value={notesByKey[key] || ''}
                  onChangeText={(val) => setNotesByKey((prev) => ({ ...prev, [key]: val }))}
                  style={{ marginTop: 12, marginBottom: 10 }}
                />

                <View style={styles.actions}>
                  <PrimaryButton
                    title="Verify"
                    color={COLORS.success}
                    loading={isBusy}
                    style={{ flex: 1 }}
                    onPress={() => handleProviderDecision(p.provider_id, 'verified')}
                  />
                  <PrimaryButton
                    title="Reject"
                    color={COLORS.danger}
                    disabled={isBusy}
                    style={{ flex: 1 }}
                    onPress={() => handleProviderDecision(p.provider_id, 'rejected')}
                  />
                </View>
                {p.verification_status !== 'pending' && (
                  <SecondaryButton
                    title="Set Back to Pending"
                    color={COLORS.warning}
                    style={{ marginTop: 8 }}
                    disabled={isBusy}
                    onPress={() => handleProviderDecision(p.provider_id, 'pending')}
                  />
                )}
              </Card>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    backgroundColor: '#1E2433',
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 28,
    borderBottomLeftRadius: RADIUS.xl,
    borderBottomRightRadius: RADIUS.xl,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  brand: { color: '#FFFFFF', fontSize: 22, fontWeight: '900' },
  roleTag: { color: 'rgba(255,255,255,0.75)', fontSize: 10, fontWeight: '700', letterSpacing: 1, marginTop: 2 },
  pillBtn: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  pillText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  welcome: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', marginTop: 18 },
  subtitle: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 5, lineHeight: 19 },
  body: { padding: 16 },
  statsRow: { flexDirection: 'row', gap: 10, marginTop: -22, marginBottom: 14 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  spec: { fontSize: 12, fontWeight: '700', color: COLORS.teal, marginTop: 2 },
  detail: { fontSize: 13, color: COLORS.textMuted, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 10 },
});
