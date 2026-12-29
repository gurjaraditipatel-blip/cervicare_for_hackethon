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
  InputField,
  EmptyState,
  SegmentedTabs,
} from '../components/UI';
import {
  getProviderDashboard,
  updateServiceBookingStatus,
  updateMyProviderProfile,
} from '../services/api';
import Notifications from './Notifications';

const SERVICE_CATALOG_OPTIONS = [
  'Home Sample Collection',
  'HPV DNA Sample Pickup',
  'Diagnostic Testing Services',
  'Home Healthcare Services',
  'HPV Vaccination Visit',
  'Post-Screening Care Support',
];

export default function ServiceProviderDashboard({ onLogout }) {
  const [tab, setTab] = useState('active');
  const [showNotifs, setShowNotifs] = useState(false);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Profile & service catalog fields
  const [name, setName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [location, setLocation] = useState('');
  const [mobile, setMobile] = useState('');
  const [availability, setAvailability] = useState('');
  const [description, setDescription] = useState('');
  const [offeredServices, setOfferedServices] = useState([]);
  const [customService, setCustomService] = useState('');
  const [pricingInfo, setPricingInfo] = useState('');

  const load = async () => {
    try {
      const res = await getProviderDashboard();
      setData(res);
      const p = res?.provider || {};
      setName(p.name || '');
      setOrgName(p.organization_name || '');
      setServiceType(p.service_type || '');
      setLocation(p.location || '');
      setMobile(p.mobile || '');
      setAvailability(p.availability || '');
      setDescription(p.description || '');
      setOfferedServices(Array.isArray(p.offered_services) ? p.offered_services : []);
      setPricingInfo(p.pricing_info || '');
    } catch (err) {
      Alert.alert('Provider Dashboard', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleStatus = (id, status) => {
    const runUpdate = async () => {
      try {
        await updateServiceBookingStatus(id, status);
        Alert.alert('Updated', `Service request updated to ${status.replace('_', ' ')}.`);
        load();
      } catch (err) {
        Alert.alert('Update Failed', err.message);
      }
    };
    if (status === 'rejected') {
      Alert.alert(
        'Reject Service Request',
        'Are you sure you want to reject this patient request?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Reject', style: 'destructive', onPress: runUpdate },
        ]
      );
      return;
    }
    runUpdate();
  };

  const toggleOfferedService = (svc) => {
    setOfferedServices((prev) =>
      prev.includes(svc) ? prev.filter((item) => item !== svc) : [...prev, svc]
    );
  };

  const addCustomService = () => {
    const val = customService.trim();
    if (!val) return;
    if (!offeredServices.includes(val)) {
      setOfferedServices((prev) => [...prev, val]);
    }
    setCustomService('');
  };

  const handleSaveProfile = async () => {
    try {
      setSaving(true);
      await updateMyProviderProfile({
        name: name.trim() || undefined,
        organization_name: orgName.trim() || undefined,
        service_type: serviceType.trim() || undefined,
        location: location.trim() || undefined,
        mobile: mobile.trim() || undefined,
        availability: availability.trim() || undefined,
        description: description.trim() || undefined,
        offered_services: offeredServices,
        pricing_info: pricingInfo.trim() || '',
      });
      Alert.alert('Updated', 'Provider profile & services saved to PostgreSQL.');
      load();
    } catch (err) {
      Alert.alert('Update Failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  if (showNotifs) {
    return (
      <Notifications
        color={COLORS.purple}
        onBack={() => {
          setShowNotifs(false);
          load();
        }}
      />
    );
  }

  const allBookings = data?.bookings || [];
  const activeBookings = allBookings.filter((b) =>
    ['pending', 'confirmed', 'in_progress'].includes(b.status)
  );
  const historyBookings = allBookings.filter((b) =>
    ['completed', 'rejected', 'cancelled'].includes(b.status)
  );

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
            <Text style={styles.roleTag}>SERVICE PROVIDER PORTAL</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity style={styles.pillBtn} onPress={() => setShowNotifs(true)}>
              <Text style={styles.pillText}>
                🔔{data?.unread_notifications > 0 ? ` ${data.unread_notifications}` : ''}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pillBtn} onPress={onLogout}>
              <Text style={styles.pillText}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.welcome}>{data?.provider?.organization_name || data?.provider?.name || 'Provider'}</Text>
        <View style={styles.subtitleRow}>
          <Text style={styles.subtitle}>{data?.provider?.service_type || 'Home Healthcare'}</Text>
          <Badge
            status={data?.provider?.verification_status || (data?.provider?.verified ? 'verified' : 'pending')}
          />
        </View>
      </View>

      <View style={styles.body}>
        {data?.provider && !data.provider.verified && (
          <Card style={styles.verifyBanner}>
            <Text style={styles.verifyBannerTitle}>
              {data.provider.verification_status === 'rejected'
                ? 'Account Verification Rejected'
                : 'Account Pending Admin Verification'}
            </Text>
            <Text style={styles.verifyBannerText}>
              {data.provider.verification_status === 'rejected'
                ? 'Your provider profile cannot accept bookings until an Admin re-verifies your credentials.'
                : 'Patients cannot book your services until an Admin verifies your provider account.'}
              {data.provider.verification_notes ? `\nAdmin Note: ${data.provider.verification_notes}` : ''}
            </Text>
          </Card>
        )}
        <View style={styles.statsRow}>
          <StatTile label="Total" value={data?.total_bookings ?? 0} color={COLORS.purple} />
          <StatTile label="Pending" value={data?.pending_bookings ?? 0} color={COLORS.primary} />
          <StatTile label="Completed" value={data?.completed_bookings ?? 0} color={COLORS.teal} />
        </View>

        <SegmentedTabs
          tabs={[
            { key: 'active', label: `Active (${activeBookings.length})` },
            { key: 'history', label: `History (${historyBookings.length})` },
            { key: 'profile', label: 'Profile' },
          ]}
          active={tab}
          onChange={setTab}
          activeColor={COLORS.purple}
        />

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.purple} style={{ marginTop: 30 }} />
        ) : tab === 'active' ? (
          activeBookings.length === 0 ? (
            <EmptyState
              icon="🏠"
              title="No active service requests"
              message="Incoming home sample collection, vaccination, and home healthcare requests will appear here."
            />
          ) : (
            activeBookings.map((b) => (
              <Card key={b.id}>
                <View style={styles.topRow}>
                  <Text style={styles.cardTitle}>{b.service_type}</Text>
                  <Badge status={b.status} />
                </View>
                <Text style={styles.info}>Patient: {b.patient_name} (ID #{b.patient_id})</Text>
                <Text style={styles.info}>Date: {b.date}</Text>
                <Text style={styles.info}>Address: {b.address}</Text>
                {!!b.contact_phone && <Text style={styles.info}>Phone: {b.contact_phone}</Text>}
                {!!b.notes && <Text style={styles.info}>Notes: {b.notes}</Text>}

                {b.status === 'pending' && (
                  <View style={styles.actions}>
                    <PrimaryButton
                      title="Accept Request"
                      color={COLORS.success}
                      style={{ flex: 1 }}
                      onPress={() => handleStatus(b.id, 'confirmed')}
                    />
                    <PrimaryButton
                      title="Reject"
                      color={COLORS.danger}
                      style={{ flex: 1 }}
                      onPress={() => handleStatus(b.id, 'rejected')}
                    />
                  </View>
                )}

                {b.status === 'confirmed' && (
                  <View style={styles.actions}>
                    <PrimaryButton
                      title="Start Service"
                      color={COLORS.info}
                      style={{ flex: 1 }}
                      onPress={() => handleStatus(b.id, 'in_progress')}
                    />
                    <PrimaryButton
                      title="Mark Completed"
                      color={COLORS.teal}
                      style={{ flex: 1 }}
                      onPress={() => handleStatus(b.id, 'completed')}
                    />
                  </View>
                )}

                {b.status === 'in_progress' && (
                  <PrimaryButton
                    title="Mark Completed"
                    color={COLORS.teal}
                    style={{ marginTop: 12 }}
                    onPress={() => handleStatus(b.id, 'completed')}
                  />
                )}
              </Card>
            ))
          )
        ) : tab === 'history' ? (
          historyBookings.length === 0 ? (
            <EmptyState icon="📦" title="No completed services yet" />
          ) : (
            historyBookings.map((b) => (
              <Card key={b.id}>
                <View style={styles.topRow}>
                  <Text style={styles.cardTitle}>{b.service_type}</Text>
                  <Badge status={b.status} />
                </View>
                <Text style={styles.info}>Patient: {b.patient_name}</Text>
                <Text style={styles.info}>Date: {b.date}</Text>
                <Text style={styles.info}>Address: {b.address}</Text>
              </Card>
            ))
          )
        ) : (
          <Card>
            <InputField label="Contact Person Name" value={name} onChangeText={setName} />
            <InputField label="Organization / Lab Name" value={orgName} onChangeText={setOrgName} />
            <InputField label="Primary Service Type" value={serviceType} onChangeText={setServiceType} />
            <InputField label="Service Location / City" value={location} onChangeText={setLocation} />
            <InputField label="Mobile Number" keyboardType="phone-pad" maxLength={10} value={mobile} onChangeText={setMobile} />
            <InputField label="Availability Hours" placeholder="e.g., 7 AM - 7 PM Daily" value={availability} onChangeText={setAvailability} />

            <Text style={styles.catalogLabel}>Offered Services</Text>
            <View style={styles.chipWrap}>
              {SERVICE_CATALOG_OPTIONS.map((svc) => {
                const active = offeredServices.includes(svc);
                return (
                  <TouchableOpacity
                    key={svc}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => toggleOfferedService(svc)}
                  >
                    <Text style={[styles.chipText, active && { color: '#FFFFFF' }]}>{svc}</Text>
                  </TouchableOpacity>
                );
              })}
              {offeredServices
                .filter((svc) => !SERVICE_CATALOG_OPTIONS.includes(svc))
                .map((svc) => (
                  <TouchableOpacity
                    key={svc}
                    style={[styles.chip, styles.chipActive]}
                    onPress={() => toggleOfferedService(svc)}
                  >
                    <Text style={[styles.chipText, { color: '#FFFFFF' }]}>{svc} ×</Text>
                  </TouchableOpacity>
                ))}
            </View>
            <View style={styles.customSvcRow}>
              <InputField
                placeholder="Add custom service..."
                value={customService}
                onChangeText={setCustomService}
                style={{ flex: 1, marginBottom: 0 }}
              />
              <PrimaryButton
                title="Add"
                color={COLORS.teal}
                onPress={addCustomService}
                style={{ paddingVertical: 11, paddingHorizontal: 14 }}
              />
            </View>

            <InputField
              label="Pricing Information"
              multiline
              placeholder="e.g., Home Sample Collection: ₹400 | HPV Vaccination Visit: ₹900 + vaccine cost"
              value={pricingInfo}
              onChangeText={setPricingInfo}
            />
            <InputField label="Service Description" multiline value={description} onChangeText={setDescription} />
            <PrimaryButton title="Save Provider Profile & Services" color={COLORS.purple} loading={saving} onPress={handleSaveProfile} />
          </Card>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    backgroundColor: COLORS.purple,
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 28,
    borderBottomLeftRadius: RADIUS.xl,
    borderBottomRightRadius: RADIUS.xl,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  brand: { color: '#FFFFFF', fontSize: 22, fontWeight: '900' },
  roleTag: { color: 'rgba(255,255,255,0.85)', fontSize: 10, fontWeight: '700', letterSpacing: 1, marginTop: 2 },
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
  statsRow: { flexDirection: 'row', gap: 10, marginTop: -22, marginBottom: 14 },
  verifyBanner: { backgroundColor: COLORS.warningBg, borderLeftWidth: 4, borderLeftColor: COLORS.warning, marginBottom: 14 },
  verifyBannerTitle: { fontSize: 14, fontWeight: '800', color: COLORS.warning },
  verifyBannerText: { fontSize: 12, color: '#5E420A', marginTop: 4, lineHeight: 18 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  info: { fontSize: 13, color: COLORS.textMuted, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  catalogLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 7,
    backgroundColor: '#FFFFFF',
  },
  chipActive: { backgroundColor: COLORS.purple, borderColor: COLORS.purple },
  chipText: { fontSize: 11, fontWeight: '700', color: COLORS.text },
  customSvcRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
});
