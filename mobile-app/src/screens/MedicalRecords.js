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
import * as DocumentPicker from 'expo-document-picker';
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
  getMyRecords,
  createMedicalRecord,
  uploadMedicalRecordFile,
} from '../services/api';
import { downloadAuthenticatedRecord } from '../utils/fileDownload';

export default function MedicalRecords({ onBack }) {
  const [tab, setTab] = useState('list');
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [title, setTitle] = useState('');
  const [recordType, setRecordType] = useState('Pap Smear Report');
  const [reportDate, setReportDate] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await getMyRecords();
      setRecords(Array.isArray(res) ? res : []);
    } catch (err) {
      Alert.alert('Medical Records', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handlePickDocument = async () => {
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
        setSelectedFile(asset);
      }
    } catch (err) {
      Alert.alert('Document Picker Error', err.message || 'Unable to select file.');
    }
  };

  const handleAdd = async () => {
    if (!recordType.trim() || !description.trim()) {
      Alert.alert('Required', 'Please enter report type and description.');
      return;
    }
    try {
      setSaving(true);
      if (selectedFile) {
        const formData = new FormData();
        formData.append('record_type', recordType.trim());
        formData.append('description', description.trim());
        formData.append('title', title.trim() || recordType.trim());
        if (reportDate.trim()) formData.append('report_date', reportDate.trim());

        if (selectedFile.file) {
          // Web File object
          formData.append('file', selectedFile.file, selectedFile.name || 'report.pdf');
        } else {
          // Android / iOS native URI
          formData.append('file', {
            uri: selectedFile.uri,
            name: selectedFile.name || 'report.pdf',
            type: selectedFile.mimeType || 'application/octet-stream',
          });
        }

        await uploadMedicalRecordFile(formData);
        Alert.alert('Uploaded', 'Medical report and file uploaded securely to PostgreSQL.');
      } else {
        await createMedicalRecord({
          title: title.trim() || recordType.trim(),
          record_type: recordType.trim(),
          report_date: reportDate.trim() || null,
          description: description.trim(),
        });
        Alert.alert('Saved', 'Medical record saved securely to PostgreSQL.');
      }

      setTitle('');
      setReportDate('');
      setDescription('');
      setSelectedFile(null);
      setTab('list');
      load();
    } catch (err) {
      Alert.alert('Save Failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenFile = async (record) => {
    try {
      await downloadAuthenticatedRecord(record.id, record.file_name);
    } catch (err) {
      Alert.alert('Download Error', err.message);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title="Medical Records"
        subtitle="Upload PDF/image reports securely & view doctor diagnoses and prescriptions"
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
              load();
            }}
          />
        }
      >
        <SegmentedTabs
          tabs={[
            { key: 'list', label: `My Records (${records.length})` },
            { key: 'add', label: 'Add / Upload' },
          ]}
          active={tab}
          onChange={setTab}
          activeColor={COLORS.teal}
        />

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.teal} style={{ marginTop: 30 }} />
        ) : tab === 'add' ? (
          <Card>
            <InputField
              label="Report Title"
              placeholder="e.g., Annual Pap Smear 2026"
              value={title}
              onChangeText={setTitle}
            />
            <InputField
              label="Record Type"
              required
              placeholder="Pap Smear / HPV DNA Test / Prescription"
              value={recordType}
              onChangeText={setRecordType}
            />
            <InputField
              label="Report Date (YYYY-MM-DD)"
              placeholder="2026-12-27"
              value={reportDate}
              onChangeText={setReportDate}
            />
            <InputField
              label="Summary / Notes"
              required
              multiline
              placeholder="Enter report observations or notes..."
              value={description}
              onChangeText={setDescription}
            />

            <Text style={styles.fileLabel}>Attach Report File (Optional, PDF / Image / TXT, ≤10 MB)</Text>
            <TouchableOpacity style={styles.filePicker} onPress={handlePickDocument}>
              <Text style={styles.filePickerIcon}>{selectedFile ? '📎' : '📤'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.filePickerTitle}>
                  {selectedFile ? selectedFile.name : 'Choose PDF, PNG, JPG, or TXT file'}
                </Text>
                {selectedFile?.size ? (
                  <Text style={styles.filePickerMeta}>
                    {(selectedFile.size / 1024).toFixed(1)} KB • Tap to change
                  </Text>
                ) : (
                  <Text style={styles.filePickerMeta}>
                    Stored securely outside public web root
                  </Text>
                )}
              </View>
            </TouchableOpacity>
            {selectedFile && (
              <TouchableOpacity
                onPress={() => setSelectedFile(null)}
                style={{ alignSelf: 'flex-end', marginBottom: 12 }}
              >
                <Text style={{ color: COLORS.danger, fontSize: 12, fontWeight: '700' }}>
                  Remove File
                </Text>
              </TouchableOpacity>
            )}

            <PrimaryButton
              title={selectedFile ? 'Upload Report & Save' : 'Save Medical Record'}
              color={COLORS.teal}
              loading={saving}
              onPress={handleAdd}
            />
          </Card>
        ) : records.length === 0 ? (
          <EmptyState
            icon="📋"
            title="No medical records yet"
            message="Upload your screening reports here, or doctors can attach diagnosis & treatment plans after consultation."
            actionLabel="Add / Upload Record"
            onAction={() => setTab('add')}
          />
        ) : (
          records.map((r) => (
            <Card key={r.id}>
              <View style={styles.topRow}>
                <Badge label={r.record_type} bg={COLORS.tealLight} color={COLORS.tealDark} />
                <Text style={styles.date}>{r.report_date || formatDateTime(r.created_at)}</Text>
              </View>
              <Text style={styles.title}>{r.title || r.record_type}</Text>
              {!!r.doctor_name && (
                <Text style={styles.doctor}>Added by Dr. {r.doctor_name}</Text>
              )}
              <Text style={styles.desc}>{r.description}</Text>

              {!!r.diagnosis && (
                <View style={styles.metaBox}>
                  <Text style={styles.metaLabel}>Diagnosis Notes</Text>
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
                <Text style={styles.followUp}>Follow-up Date: {r.follow_up_date}</Text>
              )}
              {r.has_file && (
                <SecondaryButton
                  title={`Open Attached File (${r.file_name || 'Report'})`}
                  color={COLORS.teal}
                  style={{ marginTop: 10 }}
                  onPress={() => handleOpenFile(r)}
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
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  date: { fontSize: 11, color: COLORS.textMuted },
  title: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  doctor: { fontSize: 12, color: COLORS.teal, fontWeight: '700', marginTop: 3 },
  desc: { fontSize: 13, color: COLORS.text, marginTop: 6, lineHeight: 19 },
  metaBox: { backgroundColor: '#F5F7FB', borderRadius: 8, padding: 10, marginTop: 8 },
  metaLabel: { fontSize: 11, fontWeight: '800', color: COLORS.textMuted, textTransform: 'uppercase' },
  metaVal: { fontSize: 13, color: COLORS.text, marginTop: 2 },
  followUp: { fontSize: 12, fontWeight: '700', color: COLORS.purple, marginTop: 8 },
  fileLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  filePicker: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.teal,
    backgroundColor: COLORS.tealLight,
    borderRadius: RADIUS.sm,
    padding: 13,
    gap: 10,
    marginBottom: 12,
  },
  filePickerIcon: { fontSize: 22 },
  filePickerTitle: { fontSize: 13, fontWeight: '700', color: COLORS.tealDark },
  filePickerMeta: { fontSize: 11, color: '#396262', marginTop: 2 },
});
