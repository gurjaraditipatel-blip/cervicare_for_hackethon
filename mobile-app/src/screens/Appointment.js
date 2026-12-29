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
import { COLORS, RADIUS, formatDateTime } from '../theme';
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
  getDoctors,
  bookAppointment,
  getMyAppointments,
  updateAppointmentStatus,
} from '../services/api';

function toDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toTimeStr(d) {
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${min}`;
}

export default function Appointment({ onBack, initialDoctor = null }) {
  const defaultDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
  defaultDate.setHours(10, 30, 0, 0);

  const [tab, setTab] = useState('book');
  const [doctors, setDoctors] = useState([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState(initialDoctor?.doctor_id || null);

  const [pickedDate, setPickedDate] = useState(defaultDate);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [webDateText, setWebDateText] = useState(toDateStr(defaultDate));
  const [webTimeText, setWebTimeText] = useState(toTimeStr(defaultDate));

  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadAll = async () => {
    try {
      const [docs, appts] = await Promise.all([getDoctors(), getMyAppointments()]);
      setDoctors(Array.isArray(docs) ? docs : []);
      setAppointments(Array.isArray(appts) ? appts : []);
      if (!selectedDoctorId && initialDoctor?.doctor_id) {
        setSelectedDoctorId(initialDoctor.doctor_id);
      }
    } catch (err) {
      Alert.alert('Appointments', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const onDateChange = (event, selected) => {
    setShowDatePicker(Platform.OS === 'ios');
    if (selected) {
      const next = new Date(pickedDate);
      next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
      setPickedDate(next);
      setWebDateText(toDateStr(next));
    }
  };

  const onTimeChange = (event, selected) => {
    setShowTimePicker(Platform.OS === 'ios');
    if (selected) {
      const next = new Date(pickedDate);
      next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
      setPickedDate(next);
      setWebTimeText(toTimeStr(next));
    }
  };

  const handleBook = async () => {
    if (!selectedDoctorId) {
      Alert.alert('Select Doctor', 'Please choose a doctor from the list.');
      return;
    }

    const dStr = Platform.OS === 'web' ? webDateText.trim() : toDateStr(pickedDate);
    const tStr = Platform.OS === 'web' ? webTimeText.trim() : toTimeStr(pickedDate);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr)) {
      Alert.alert('Invalid Date', 'Enter date in YYYY-MM-DD format.');
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(tStr)) {
      Alert.alert('Invalid Time', 'Enter time in 24-hour HH:MM format.');
      return;
    }

    try {
      setSubmitting(true);
      const isoDate = `${dStr}T${tStr}:00`;
      const res = await bookAppointment({
        doctor_id: selectedDoctorId,
        appointment_date: isoDate,
        reason: reason.trim() || null,
      });
      Alert.alert('Appointment Requested', res.message || 'Sent to doctor for confirmation.');
      setReason('');
      setTab('history');
      loadAll();
    } catch (err) {
      Alert.alert('Booking Failed', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = (id) => {
    Alert.alert(
      'Cancel Appointment',
      'Are you sure you want to cancel this appointment request?',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Cancel Visit',
          style: 'destructive',
          onPress: async () => {
            try {
              await updateAppointmentStatus(id, { status: 'cancelled' });
              Alert.alert('Cancelled', 'Appointment has been cancelled.');
              loadAll();
            } catch (err) {
              Alert.alert('Cancel Failed', err.message);
            }
          },
        },
      ]
    );
  };

  const handleConfirmRescheduled = (ap) => {
    Alert.alert(
      'Confirm New Time',
      `Accept the rescheduled time (${formatDateTime(ap.rescheduled_date || ap.appointment_date)})?`,
      [
        { text: 'Not Yet', style: 'cancel' },
        {
          text: 'Confirm Time',
          onPress: async () => {
            try {
              await updateAppointmentStatus(ap.id, { status: 'confirmed' });
              Alert.alert('Confirmed', 'Your rescheduled appointment is now confirmed.');
              loadAll();
            } catch (err) {
              Alert.alert('Confirm Failed', err.message);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title="Doctor Appointments"
        subtitle="Book consultations with native date/time picker & real confirmation status"
        onBack={onBack}
        color={COLORS.primary}
      />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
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
        <SegmentedTabs
          tabs={[
            { key: 'book', label: 'Book Visit' },
            { key: 'history', label: `My Visits (${appointments.length})` },
          ]}
          active={tab}
          onChange={setTab}
        />

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 30 }} />
        ) : tab === 'book' ? (
          <Card>
            <Text style={styles.sectionLabel}>Select Verified Doctor *</Text>
            {doctors.length === 0 ? (
              <EmptyState
                icon="👩‍⚕️"
                title="No doctors registered yet"
                message="Please register and verify a doctor account first to book an appointment."
              />
            ) : (
              doctors.map((doc) => {
                const active = selectedDoctorId === doc.doctor_id;
                const vStatus = doc.verification_status || (doc.verified ? 'verified' : 'pending');
                return (
                  <TouchableOpacity
                    key={doc.doctor_id}
                    disabled={!doc.verified}
                    style={[
                      styles.docOption,
                      active && styles.docOptionActive,
                      !doc.verified && { opacity: 0.55 },
                    ]}
                    onPress={() => setSelectedDoctorId(doc.doctor_id)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.docName}>Dr. {doc.name}</Text>
                      <Text style={styles.docMeta}>
                        {doc.specialization} • {doc.location || 'Location N/A'}
                      </Text>
                      {!doc.verified && (
                        <Text style={[styles.docMeta, { color: COLORS.warning }]}>
                          Cannot book until verified by Admin
                        </Text>
                      )}
                    </View>
                    <Badge status={vStatus} />
                  </TouchableOpacity>
                );
              })
            )}

            <Text style={[styles.sectionLabel, { marginTop: 14 }]}>Preferred Date & Time *</Text>

            {Platform.OS === 'web' ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <InputField
                  label="Date (YYYY-MM-DD)"
                  value={webDateText}
                  onChangeText={setWebDateText}
                  style={{ flex: 1.2 }}
                />
                <InputField
                  label="Time (HH:MM)"
                  value={webTimeText}
                  onChangeText={setWebTimeText}
                  style={{ flex: 0.8 }}
                />
              </View>
            ) : (
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                <TouchableOpacity
                  style={styles.pickerBtn}
                  onPress={() => setShowDatePicker(true)}
                >
                  <Text style={styles.pickerLabel}>📅 Date</Text>
                  <Text style={styles.pickerValue}>{toDateStr(pickedDate)}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.pickerBtn}
                  onPress={() => setShowTimePicker(true)}
                >
                  <Text style={styles.pickerLabel}>⏰ Time</Text>
                  <Text style={styles.pickerValue}>{toTimeStr(pickedDate)}</Text>
                </TouchableOpacity>
              </View>
            )}

            {showDatePicker && Platform.OS !== 'web' && (
              <DateTimePicker
                value={pickedDate}
                mode="date"
                minimumDate={new Date()}
                onChange={onDateChange}
              />
            )}

            {showTimePicker && Platform.OS !== 'web' && (
              <DateTimePicker
                value={pickedDate}
                mode="time"
                is24Hour
                onChange={onTimeChange}
              />
            )}

            <InputField
              label="Reason for Visit"
              placeholder="e.g., Routine Pap smear consultation, symptom evaluation"
              multiline
              value={reason}
              onChangeText={setReason}
            />

            <PrimaryButton
              title="Submit Appointment Request"
              loading={submitting}
              onPress={handleBook}
              disabled={doctors.length === 0}
            />
          </Card>
        ) : appointments.length === 0 ? (
          <EmptyState
            icon="📅"
            title="No appointments yet"
            message="Book a consultation with a registered gynecologist to see it here."
            actionLabel="Book Visit"
            onAction={() => setTab('book')}
          />
        ) : (
          appointments.map((ap) => (
            <Card key={ap.id}>
              <View style={styles.topRow}>
                <Text style={styles.docName}>Dr. {ap.doctor_name}</Text>
                <Badge status={ap.status} />
              </View>
              <Text style={styles.docMeta}>
                {ap.doctor_specialization} • {ap.doctor_location || 'Location N/A'}
              </Text>
              <Text style={styles.detail}>Requested: {formatDateTime(ap.appointment_date)}</Text>
              {!!ap.rescheduled_date && (
                <Text style={[styles.detail, { color: COLORS.info }]}>
                  Rescheduled To: {formatDateTime(ap.rescheduled_date)}
                </Text>
              )}
              {!!ap.reason && <Text style={styles.detail}>Reason: {ap.reason}</Text>}
              {!!ap.doctor_notes && (
                <Text style={[styles.detail, { color: COLORS.tealDark }]}>
                  Doctor Notes: {ap.doctor_notes}
                </Text>
              )}
              {ap.status === 'rescheduled' && (
                <PrimaryButton
                  title="Confirm Rescheduled Time"
                  color={COLORS.success}
                  style={{ marginTop: 12 }}
                  onPress={() => handleConfirmRescheduled(ap)}
                />
              )}
              {(ap.status === 'pending' || ap.status === 'rescheduled' || ap.status === 'confirmed') && (
                <SecondaryButton
                  title="Cancel Appointment"
                  color={COLORS.danger}
                  style={{ marginTop: 10 }}
                  onPress={() => handleCancel(ap.id)}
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
  sectionLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  docOption: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    padding: 12,
    marginBottom: 8,
    gap: 8,
  },
  docOptionActive: { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primary },
  docName: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  docMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  pickerBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    padding: 12,
    backgroundColor: '#FFFFFF',
  },
  pickerLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  pickerValue: { fontSize: 15, fontWeight: '800', color: COLORS.primary, marginTop: 3 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  detail: { fontSize: 13, color: COLORS.text, marginTop: 5 },
});
