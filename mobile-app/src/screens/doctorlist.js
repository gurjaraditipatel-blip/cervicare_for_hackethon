import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  RefreshControl,
  Alert,
  TouchableOpacity,
} from 'react-native';
import * as Location from 'expo-location';
import { COLORS, RADIUS } from '../theme';
import {
  ScreenHeader,
  Card,
  InputField,
  PrimaryButton,
  SecondaryButton,
  Badge,
  EmptyState,
} from '../components/UI';
import { getDoctors } from '../services/api';

export default function DoctorList({ onBack, onBookDoctor }) {
  const [doctors, setDoctors] = useState([]);
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [coords, setCoords] = useState(null);
  const [locLoading, setLocLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadDoctors = async (s = search, c = city, gps = coords, vOnly = verifiedOnly) => {
    try {
      setError('');
      const res = await getDoctors({
        search: s.trim() || undefined,
        city: c.trim() || undefined,
        verifiedOnly: vOnly,
        lat: gps?.latitude,
        lon: gps?.longitude,
      });
      setDoctors(Array.isArray(res) ? res : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDoctors('', '', null, false);
  }, []);

  const handleUseGps = async () => {
    try {
      setLocLoading(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Location Permission Denied',
          'You can still search doctors manually by entering your city name.'
        );
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const gps = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
      setCoords(gps);
      setLoading(true);
      await loadDoctors(search, city, gps, verifiedOnly);
    } catch (err) {
      Alert.alert(
        'Location Unavailable',
        err.message || 'Unable to fetch GPS location. Try filtering by city instead.'
      );
    } finally {
      setLocLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title="Find Gynecologists"
        subtitle="Live registered doctors with transparent verification & GPS distance when available"
        onBack={onBack}
        color={COLORS.teal}
      />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadDoctors();
            }}
          />
        }
      >
        <Card>
          <InputField
            label="Search by Name or Specialization"
            placeholder="e.g., Gynecologist, Dr. Deshmukh"
            value={search}
            onChangeText={setSearch}
          />
          <InputField
            label="Filter by City / Location"
            placeholder="e.g., Indore, Bhopal"
            value={city}
            onChangeText={setCity}
          />

          <TouchableOpacity
            style={styles.verifiedFilterRow}
            onPress={() => {
              const next = !verifiedOnly;
              setVerifiedOnly(next);
              setLoading(true);
              loadDoctors(search, city, coords, next);
            }}
          >
            <Text style={styles.verifiedCheck}>{verifiedOnly ? '☑' : '☐'}</Text>
            <Text style={styles.verifiedFilterText}>Show Verified Doctors Only</Text>
          </TouchableOpacity>

          <View style={styles.btnRow}>
            <PrimaryButton
              title="Search"
              color={COLORS.teal}
              style={{ flex: 1 }}
              onPress={() => {
                setLoading(true);
                loadDoctors();
              }}
            />
            <SecondaryButton
              title={locLoading ? 'Locating...' : coords ? '📍 GPS Active' : '📍 Nearby'}
              color={COLORS.purple}
              disabled={locLoading}
              style={{ flex: 1 }}
              onPress={handleUseGps}
            />
          </View>

          {coords && (
            <Text style={styles.gpsText}>
              Using GPS ({coords.latitude.toFixed(3)}, {coords.longitude.toFixed(3)}). Distance shown for clinics with coordinates.
            </Text>
          )}
        </Card>

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.teal} style={{ marginTop: 30 }} />
        ) : error ? (
          <EmptyState
            icon="⚠️"
            title="Unable to fetch doctors"
            message={error}
            actionLabel="Retry"
            onAction={() => loadDoctors()}
          />
        ) : doctors.length === 0 ? (
          <EmptyState
            icon="👩‍⚕️"
            title="No doctors match your search"
            message="No fake doctor profiles are shown. Broaden your search or register a doctor account."
          />
        ) : (
          doctors.map((doc) => {
            const vStatus = doc.verification_status || (doc.verified ? 'verified' : 'pending');
            return (
              <Card key={doc.doctor_id}>
                <View style={styles.topRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>Dr. {doc.name}</Text>
                    <Text style={styles.spec}>{doc.specialization}</Text>
                  </View>
                  <Badge status={vStatus} />
                </View>

                {!!doc.qualification && <Text style={styles.detail}>Qualification: {doc.qualification}</Text>}
                {!!doc.registration_number && <Text style={styles.detail}>Reg. No.: {doc.registration_number}</Text>}
                {!!doc.clinic_name && <Text style={styles.detail}>Clinic: {doc.clinic_name}</Text>}
                <Text style={styles.detail}>Location: {doc.location || 'Not specified'}</Text>
                {doc.distance_km !== null && doc.distance_km !== undefined && (
                  <Text style={styles.distance}>📍 Approx. {doc.distance_km} km away</Text>
                )}
                {!!doc.availability && <Text style={styles.detail}>Availability: {doc.availability}</Text>}
                {!!doc.consultation_fee && <Text style={styles.detail}>Fee: {doc.consultation_fee}</Text>}
                {!!doc.mobile && <Text style={styles.detail}>Contact: {doc.mobile}</Text>}
                {!!doc.bio && <Text style={[styles.detail, { marginTop: 6, fontStyle: 'italic' }]}>{doc.bio}</Text>}

                {doc.verified ? (
                  <PrimaryButton
                    title="Book Appointment"
                    color={COLORS.primary}
                    style={{ marginTop: 14 }}
                    onPress={() => onBookDoctor && onBookDoctor(doc)}
                  />
                ) : (
                  <View style={styles.unverifiedNotice}>
                    <Text style={styles.unverifiedNoticeText}>
                      {vStatus === 'rejected'
                        ? 'Verification rejected — not accepting appointments.'
                        : 'Pending Admin verification — appointments unlock once verified.'}
                    </Text>
                  </View>
                )}
              </Card>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  verifiedFilterRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 },
  verifiedCheck: { fontSize: 16, color: COLORS.teal },
  verifiedFilterText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  btnRow: { flexDirection: 'row', gap: 10 },
  gpsText: { fontSize: 11, color: COLORS.purple, marginTop: 8, lineHeight: 16 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 },
  name: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  spec: { fontSize: 13, color: COLORS.teal, fontWeight: '700', marginTop: 2 },
  detail: { fontSize: 13, color: COLORS.textMuted, marginTop: 4 },
  distance: { fontSize: 12, color: COLORS.purple, fontWeight: '800', marginTop: 5 },
  unverifiedNotice: {
    marginTop: 12,
    backgroundColor: COLORS.warningBg,
    borderRadius: RADIUS.sm,
    padding: 10,
  },
  unverifiedNoticeText: { fontSize: 12, color: COLORS.warning, fontWeight: '700' },
});
