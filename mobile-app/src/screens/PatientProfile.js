import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  Alert,
} from 'react-native';
import * as Location from 'expo-location';
import { COLORS, RADIUS } from '../theme';
import { ScreenHeader, Card, InputField, PrimaryButton, SecondaryButton, StatTile } from '../components/UI';
import { getPatientProfile, updatePatientProfile } from '../services/api';

export default function PatientProfile({ patientName = 'Patient', onBack, onNameUpdated }) {
  const [name, setName] = useState(patientName);
  const [email, setEmail] = useState('');
  const [age, setAge] = useState('');
  const [mobile, setMobile] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [locLoading, setLocLoading] = useState(false);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const p = await getPatientProfile();
      setName(p.name || '');
      setEmail(p.email || '');
      setAge(p.age ? String(p.age) : '');
      setMobile(p.mobile || '');
      setCity(p.city || '');
      setAddress(p.address || '');
      setLatitude(p.latitude ?? null);
      setLongitude(p.longitude ?? null);
      setStats(p.stats || null);
    } catch (err) {
      Alert.alert('Profile', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCaptureGps = () => {
    Alert.alert(
      'Location Permission & Consent',
      'CerviCare AI uses your GPS coordinates solely to calculate approximate distance to nearby gynecologists. Coordinates are only stored when you tap Save Profile.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Allow & Capture',
          onPress: async () => {
            try {
              setLocLoading(true);
              const { status } = await Location.requestForegroundPermissionsAsync();
              if (status !== 'granted') {
                Alert.alert('Permission Denied', 'Location permission was not granted.');
                return;
              }
              const pos = await Location.getCurrentPositionAsync({
                accuracy: Location.Accuracy.Balanced,
              });
              setLatitude(Number(pos.coords.latitude.toFixed(6)));
              setLongitude(Number(pos.coords.longitude.toFixed(6)));
              Alert.alert('Location Captured', 'Tap "Save Profile" below to store your coordinates.');
            } catch (err) {
              Alert.alert('Location Error', err.message || 'Unable to capture GPS coordinates.');
            } finally {
              setLocLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Required', 'Full name cannot be empty.');
      return;
    }
    if (mobile.trim() && !/^\d{10}$/.test(mobile.trim())) {
      Alert.alert('Invalid Mobile', 'Enter a valid 10-digit mobile number.');
      return;
    }
    const numAge = age.trim() ? Number(age) : null;
    if (numAge !== null && (!Number.isInteger(numAge) || numAge < 18 || numAge > 120)) {
      Alert.alert('Invalid Age', 'Age must be between 18 and 120.');
      return;
    }

    try {
      setSaving(true);
      const res = await updatePatientProfile({
        name: name.trim(),
        age: numAge,
        mobile: mobile.trim() || '',
        city: city.trim() || '',
        address: address.trim() || '',
        latitude,
        longitude,
      });
      if (onNameUpdated) onNameUpdated(res.name);
      Alert.alert('Updated', 'Your profile has been saved to PostgreSQL.');
    } catch (err) {
      Alert.alert('Update Failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title="My Profile"
        subtitle={email || 'Manage your personal healthcare information'}
        onBack={onBack}
        color={COLORS.primary}
      />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 30 }} />
        ) : (
          <>
            {stats && (
              <>
                <View style={styles.statsRow}>
                  <StatTile label="Assessments" value={stats.assessments ?? 0} color={COLORS.primary} />
                  <StatTile label="Appointments" value={stats.appointments ?? 0} color={COLORS.teal} />
                </View>
                <View style={styles.statsRow}>
                  <StatTile label="Medical Records" value={stats.medical_records ?? 0} color={COLORS.purple} />
                  <StatTile label="Service Bookings" value={stats.service_bookings ?? 0} color={COLORS.primaryDark} />
                </View>
              </>
            )}

            <Card>
              <InputField label="Full Name" required value={name} onChangeText={setName} />
              <InputField
                label="Email Address"
                value={email}
                editable={false}
                inputStyle={{ backgroundColor: '#F3F4F8', color: COLORS.textMuted }}
              />
              <InputField
                label="Age"
                keyboardType="number-pad"
                placeholder="Enter age (18-120)"
                value={age}
                onChangeText={(v) => setAge(v.replace(/[^0-9]/g, '').slice(0, 3))}
              />
              <InputField
                label="Mobile Number"
                keyboardType="phone-pad"
                maxLength={10}
                placeholder="10-digit mobile number"
                value={mobile}
                onChangeText={setMobile}
              />
              <InputField
                label="City / Location"
                placeholder="e.g., Indore"
                value={city}
                onChangeText={setCity}
              />
              <InputField
                label="Home Address"
                multiline
                placeholder="Default address for home healthcare visits"
                value={address}
                onChangeText={setAddress}
              />

              <View style={styles.gpsBox}>
                <Text style={styles.gpsTitle}>Optional GPS Location (For Nearby Doctors)</Text>
                <Text style={styles.gpsMeta}>
                  {latitude !== null && longitude !== null
                    ? `Saved coordinates: ${latitude}, ${longitude}`
                    : 'No GPS coordinates saved. Location is captured only with your explicit consent.'}
                </Text>
                <SecondaryButton
                  title={locLoading ? 'Capturing GPS...' : '📍 Share Current GPS Location'}
                  color={COLORS.teal}
                  disabled={locLoading}
                  style={{ marginTop: 8 }}
                  onPress={handleCaptureGps}
                />
              </View>

              <PrimaryButton title="Save Profile" loading={saving} onPress={handleSave} />
            </Card>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  gpsBox: {
    backgroundColor: COLORS.tealLight,
    borderRadius: RADIUS.sm,
    padding: 12,
    marginBottom: 14,
  },
  gpsTitle: { fontSize: 12, fontWeight: '800', color: COLORS.tealDark },
  gpsMeta: { fontSize: 11, color: '#294866', marginTop: 3, lineHeight: 16 },
});
