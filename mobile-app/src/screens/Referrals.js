import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  Alert,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { COLORS, RADIUS, formatDateTime } from '../theme';
import {
  ScreenHeader,
  Card,
  InputField,
  PrimaryButton,
  Badge,
  EmptyState,
  SegmentedTabs,
} from '../components/UI';
import { getMyReferrals, createReferral } from '../services/api';

export default function Referrals({ onBack }) {
  const [tab, setTab] = useState('list');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [reason, setReason] = useState('');
  const [recommendedTests, setRecommendedTests] = useState('Colposcopy / Biopsy / Pelvic Imaging');
  const [hospitalName, setHospitalName] = useState('');
  const [urgency, setUrgency] = useState('routine');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await getMyReferrals();
      setItems(Array.isArray(res) ? res : []);
    } catch (err) {
      Alert.alert('Referrals', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRequest = async () => {
    if (!reason.trim()) {
      Alert.alert('Required', 'Please explain why hospital-based diagnostic evaluation is needed.');
      return;
    }
    try {
      setSaving(true);
      await createReferral({
        reason: reason.trim(),
        recommended_tests: recommendedTests.trim() || null,
        hospital_name: hospitalName.trim() || null,
        urgency,
        notes: notes.trim() || null,
      });
      setReason('');
      setHospitalName('');
      setNotes('');
      Alert.alert('Saved', 'Hospital referral request recorded.');
      setTab('list');
      load();
    } catch (err) {
      Alert.alert('Failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title="Hospital Referral"
        subtitle="Government hospital referrals for colposcopy, biopsy & equipment-based diagnostics"
        onBack={onBack}
        color={COLORS.purple}
      />

      <ScrollView
        contentContainerStyle={{ padding: 16 }}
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
        <Card style={{ backgroundColor: COLORS.purpleLight, borderColor: '#D6C8ED' }}>
          <Text style={styles.infoTitle}>Why Hospital Referral?</Text>
          <Text style={styles.infoBody}>
            Tests such as colposcopy, cervical biopsy, and imaging require specialized hospital equipment not available via home collection. CerviCare never invents hospital names or confirmed slots.
          </Text>
        </Card>

        <SegmentedTabs
          tabs={[
            { key: 'list', label: `My Referrals (${items.length})` },
            { key: 'new', label: 'Create Request' },
          ]}
          active={tab}
          onChange={setTab}
          activeColor={COLORS.purple}
        />

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.purple} style={{ marginTop: 30 }} />
        ) : tab === 'new' ? (
          <Card>
            <InputField
              label="Reason for Hospital Evaluation"
              required
              multiline
              placeholder="e.g., Doctor advised colposcopy after screening"
              value={reason}
              onChangeText={setReason}
            />
            <InputField
              label="Tests Needed"
              placeholder="Colposcopy / Biopsy / Ultrasound"
              value={recommendedTests}
              onChangeText={setRecommendedTests}
            />
            <InputField
              label="Preferred Government Hospital (Optional)"
              placeholder="Enter hospital name if known (leave blank if undecided)"
              value={hospitalName}
              onChangeText={setHospitalName}
            />
            <Text style={styles.label}>Urgency</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
              {['routine', 'priority', 'urgent'].map((u) => (
                <TouchableOpacity
                  key={u}
                  style={[styles.chip, urgency === u && styles.chipActive]}
                  onPress={() => setUrgency(u)}
                >
                  <Text style={[styles.chipText, urgency === u && { color: '#FFFFFF' }]}>
                    {u.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <InputField
              label="Additional Notes"
              multiline
              placeholder="Optional notes"
              value={notes}
              onChangeText={setNotes}
            />
            <PrimaryButton
              title="Save Referral Record"
              color={COLORS.purple}
              loading={saving}
              onPress={handleRequest}
            />
          </Card>
        ) : items.length === 0 ? (
          <EmptyState
            icon="🏥"
            title="No hospital referrals yet"
            message="Referrals issued by your doctor or requested by you will appear here."
          />
        ) : (
          items.map((ref) => (
            <Card key={ref.id}>
              <View style={styles.topRow}>
                <Badge status={ref.status} />
                <Badge status={ref.urgency} label={`Urgency: ${ref.urgency.toUpperCase()}`} />
              </View>
              <Text style={styles.facility}>{ref.recommended_facility_type}</Text>
              {!!ref.hospital_name && <Text style={styles.detail}>Hospital: {ref.hospital_name}</Text>}
              {!!ref.doctor_name && <Text style={styles.detail}>Referred by: Dr. {ref.doctor_name}</Text>}
              <Text style={styles.detail}>Reason: {ref.reason}</Text>
              {!!ref.recommended_tests && <Text style={styles.detail}>Tests: {ref.recommended_tests}</Text>}
              {!!ref.notes && <Text style={styles.detail}>Notes: {ref.notes}</Text>}
              <Text style={styles.date}>{formatDateTime(ref.created_at)}</Text>
            </Card>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  infoTitle: { fontSize: 14, fontWeight: '800', color: COLORS.purple },
  infoBody: { fontSize: 12, color: '#463761', marginTop: 4, lineHeight: 18 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  chip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  chipActive: { backgroundColor: COLORS.purple, borderColor: COLORS.purple },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  facility: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  detail: { fontSize: 13, color: COLORS.text, marginTop: 4 },
  date: { fontSize: 11, color: COLORS.textMuted, marginTop: 8 },
});
