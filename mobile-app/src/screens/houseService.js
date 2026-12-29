import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
  RefreshControl,
  Platform,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { COLORS, RADIUS } from '../theme';
import {
  ScreenHeader,
  Card,
  InputField,
  PrimaryButton,
  SecondaryButton,
  Badge,
  EmptyState,
  SegmentedTabs,
} from '../components/UI';
import {
  getProviders,
  createServiceBooking,
  getMyServiceBookings,
  updateServiceBookingStatus,
} from '../services/api';

const SERVICE_TYPES = [
  'Home Sample Collection',
  'HPV DNA Sample Pickup',
  'Diagnostic Testing Services',
  'Home Healthcare Services',
  'HPV Vaccination Visit',
];

function toDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function HouseService({ onBack, initialService = 'Home Sample Collection' }) {
  const defaultDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const [tab, setTab] = useState('request');
  const [providers, setProviders] = useState([]);
  const [selectedProviderId, setSelectedProviderId] = useState(null);
  const [serviceType, setServiceType] = useState(initialService);
  const [pickedDate, setPickedDate] = useState(defaultDate);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [webDateText, setWebDateText] = useState(toDateStr(defaultDate));
  const [address, setAddress] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const [provs, bks] = await Promise.all([getProviders(), getMyServiceBookings()]);
      setProviders(Array.isArray(provs) ? provs : []);
      setBookings(Array.isArray(bks) ? bks : []);
    } catch (err) {
      Alert.alert('Home Healthcare', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const onDateChange = (event, selected) => {
    setShowDatePicker(Platform.OS === 'ios');
    if (selected) {
      setPickedDate(selected);
      setWebDateText(toDateStr(selected));
    }
  };

  const handleBook = async () => {
    if (!selectedProviderId) {
      Alert.alert('Select Provider', 'Please select a verified service provider.');
      return;
    }
    const chosenProvider = providers.find((p) => p.provider_id === selectedProviderId);
    if (chosenProvider && !chosenProvider.verified) {
      Alert.alert('Provider Pending Verification', 'This provider is not verified by Admin yet.');
      return;
    }

    const dStr = Platform.OS === 'web' ? webDateText.trim() : toDateStr(pickedDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr)) {
      Alert.alert('Invalid Date', 'Enter date in YYYY-MM-DD format.');
      return;
    }
    if (!address.trim() || address.trim().length < 5) {
      Alert.alert('Required', 'Please enter a complete service address (at least 5 characters).');
      return;
    }
    if (contactPhone.trim() && !/^\d{10}$/.test(contactPhone.trim())) {
      Alert.alert('Invalid Phone', 'Enter a valid 10-digit contact phone number.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await createServiceBooking({
        provider_id: selectedProviderId,
        service_type: serviceType,
        service_date: dStr,
        service_address: address.trim(),
        contact_phone: contactPhone.trim() || null,
        notes: notes.trim() || null,
      });
      Alert.alert('Request Sent', res.message || 'Saved as pending until provider accepts.');
      setAddress('');
      setNotes('');
      setTab('history');
      load();
    } catch (err) {
      Alert.alert('Request Failed', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = (id) => {
    Alert.alert(
      'Cancel Service Request',
      'Are you sure you want to cancel this service booking?',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Cancel Request',
          style: 'destructive',
          onPress: async () => {
            try {
              await updateServiceBookingStatus(id, 'cancelled');
              Alert.alert('Cancelled', 'Service request cancelled.');
              load();
            } catch (err) {
              Alert.alert('Cancel Failed', err.message);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title="Home Healthcare"
        subtitle="Sample collection, diagnostics & vaccination — confirmed only after provider acceptance"
        onBack={onBack}
        color={COLORS.teal}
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
        <SegmentedTabs
          tabs={[
            { key: 'request', label: 'Request Service' },
            { key: 'history', label: `My Requests (${bookings.length})` },
          ]}
          active={tab}
          onChange={setTab}
          activeColor={COLORS.teal}
        />

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.teal} style={{ marginTop: 30 }} />
        ) : tab === 'request' ? (
          <Card>
            <Text style={styles.label}>Service Type *</Text>
            <View style={styles.chipWrap}>
              {SERVICE_TYPES.map((st) => {
                const active = serviceType === st;
                return (
                  <TouchableOpacity
                    key={st}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setServiceType(st)}
                  >
                    <Text style={[styles.chipText, active && { color: '#FFFFFF' }]}>{st}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { marginTop: 14 }]}>Select Verified Provider *</Text>
            {providers.length === 0 ? (
              <EmptyState
                icon="🏥"
                title="No providers registered yet"
                message="Register a Service Provider account first so real requests can be accepted."
              />
            ) : (
              providers.map((p) => {
                const active = selectedProviderId === p.provider_id;
                const vStatus = p.verification_status || (p.verified ? 'verified' : 'pending');
                return (
                  <TouchableOpacity
                    key={p.provider_id}
                    disabled={!p.verified}
                    style={[
                      styles.provRow,
                      active && styles.provRowActive,
                      !p.verified && { opacity: 0.58 },
                    ]}
                    onPress={() => setSelectedProviderId(p.provider_id)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.provName}>{p.organization_name || p.name}</Text>
                      <Text style={styles.provMeta}>
                        {p.service_type} • {p.location || 'Location N/A'}
                      </Text>
                      {Array.isArray(p.offered_services) && p.offered_services.length > 0 && (
                        <Text style={styles.provCatalog}>
                          Services: {p.offered_services.join(', ')}
                        </Text>
                      )}
                      {!!p.pricing_info && (
                        <Text style={styles.provPricing}>Pricing: {p.pricing_info}</Text>
                      )}
                      {!p.verified && (
                        <Text style={[styles.provMeta, { color: COLORS.warning }]}>
                          Pending Admin verification — cannot accept bookings yet
                        </Text>
                      )}
                    </View>
                    <Badge status={vStatus} />
                  </TouchableOpacity>
                );
              })
            )}

            <Text style={[styles.label, { marginTop: 12 }]}>Preferred Date *</Text>
            {Platform.OS === 'web' ? (
              <InputField
                label="Date (YYYY-MM-DD)"
                required
                placeholder="YYYY-MM-DD"
                value={webDateText}
                onChangeText={setWebDateText}
              />
            ) : (
              <View style={{ marginBottom: 14 }}>
                <TouchableOpacity
                  style={styles.pickerBtn}
                  onPress={() => setShowDatePicker(true)}
                >
                  <Text style={styles.pickerLabel}>📅 Service Date</Text>
                  <Text style={styles.pickerValue}>{toDateStr(pickedDate)}</Text>
                </TouchableOpacity>
                {showDatePicker && (
                  <DateTimePicker
                    value={pickedDate}
                    mode="date"
                    minimumDate={new Date()}
                    onChange={onDateChange}
                  />
                )}
              </View>
            )}
            <InputField
              label="Service Address"
              required
              multiline
              placeholder="Enter complete home address"
              value={address}
              onChangeText={setAddress}
            />
            <InputField
              label="Contact Phone"
              placeholder="10-digit mobile number"
              keyboardType="phone-pad"
              value={contactPhone}
              onChangeText={setContactPhone}
            />
            <InputField
              label="Additional Notes"
              multiline
              placeholder="Optional instructions for the healthcare provider"
              value={notes}
              onChangeText={setNotes}
            />

            <PrimaryButton
              title="Submit Service Request"
              color={COLORS.teal}
              loading={submitting}
              disabled={providers.length === 0}
              onPress={handleBook}
            />
          </Card>
        ) : bookings.length === 0 ? (
          <EmptyState
            icon="🧪"
            title="No home service requests yet"
            message="Submit a request to track its approval status here."
            actionLabel="Request Service"
            onAction={() => setTab('request')}
          />
        ) : (
          bookings.map((b) => (
            <Card key={b.id}>
              <View style={styles.topRow}>
                <Text style={styles.provName}>{b.service_type}</Text>
                <Badge status={b.status} />
              </View>
              <Text style={styles.provMeta}>
                Provider: {b.provider_organization || b.provider_name}
              </Text>
              <Text style={styles.detail}>Date: {b.date}</Text>
              <Text style={styles.detail}>Address: {b.address}</Text>
              {!!b.contact_phone && <Text style={styles.detail}>Phone: {b.contact_phone}</Text>}
              {!!b.notes && <Text style={styles.detail}>Notes: {b.notes}</Text>}
              {b.status === 'pending' && (
                <SecondaryButton
                  title="Cancel Request"
                  color={COLORS.danger}
                  style={{ marginTop: 12 }}
                  onPress={() => handleCancel(b.id)}
                />
              )}
            </Card>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
  },
  chipActive: { backgroundColor: COLORS.teal, borderColor: COLORS.teal },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  provRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    padding: 12,
    marginBottom: 8,
    gap: 8,
  },
  provRowActive: { backgroundColor: COLORS.tealLight, borderColor: COLORS.teal },
  provName: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  provMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  provCatalog: { fontSize: 11, color: COLORS.tealDark, marginTop: 4, fontWeight: '600' },
  provPricing: { fontSize: 11, color: COLORS.purple, marginTop: 2, fontWeight: '700' },
  pickerBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    padding: 12,
    backgroundColor: '#FFFFFF',
  },
  pickerLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  pickerValue: { fontSize: 15, fontWeight: '800', color: COLORS.teal, marginTop: 3 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  detail: { fontSize: 13, color: COLORS.text, marginTop: 4 },
});
