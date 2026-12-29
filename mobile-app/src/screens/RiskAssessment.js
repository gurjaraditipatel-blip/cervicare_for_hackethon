import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
} from 'react-native';
import { COLORS, RADIUS } from '../theme';
import {
  ScreenHeader,
  Card,
  InputField,
  PrimaryButton,
  Badge,
  DisclaimerBanner,
  SegmentedTabs,
} from '../components/UI';
import {
  submitSymptomAssessment,
  submitMLRiskAssessment,
  getMLModelInfo,
} from '../services/api';

const SYMPTOM_OPTIONS = [
  'Unusual vaginal bleeding',
  'Bleeding after intercourse',
  'Unusual vaginal discharge',
  'Pelvic pain',
  'Pain during intercourse',
  'No symptoms',
];

function YesNoToggle({ label, value, onChange }) {
  return (
    <View style={styles.toggleRow}>
      <Text style={styles.toggleLabel}>{label}</Text>
      <View style={styles.toggleBtns}>
        {[
          { k: 0, label: 'No' },
          { k: 1, label: 'Yes' },
        ].map((opt) => (
          <TouchableOpacity
            key={opt.k}
            style={[
              styles.toggleChip,
              value === opt.k && styles.toggleChipActive,
            ]}
            onPress={() => onChange(value === opt.k ? null : opt.k)}
          >
            <Text
              style={[
                styles.toggleChipText,
                value === opt.k && { color: '#FFFFFF' },
              ]}
            >
              {opt.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

export default function RiskAssessment({ onBack, onViewHistory, onFindDoctors }) {
  const [mode, setMode] = useState('symptom');

  // Symptom state
  const [age, setAge] = useState('');
  const [symptoms, setSymptoms] = useState([]);
  const [duration, setDuration] = useState('');
  const [symptomResult, setSymptomResult] = useState(null);

  // ML risk factor state (UCI Cervical Cancer Risk Factors dataset)
  const [mlInfo, setMlInfo] = useState(null);
  const [mlAge, setMlAge] = useState('');
  const [partners, setPartners] = useState('');
  const [firstIntercourse, setFirstIntercourse] = useState('');
  const [pregnancies, setPregnancies] = useState('');
  const [smokes, setSmokes] = useState(null);
  const [smokesYears, setSmokesYears] = useState('');
  const [hc, setHc] = useState(null);
  const [hcYears, setHcYears] = useState('');
  const [iud, setIud] = useState(null);
  const [iudYears, setIudYears] = useState('');
  const [stds, setStds] = useState(null);
  const [stdsNumber, setStdsNumber] = useState('');
  const [stdsHpv, setStdsHpv] = useState(null);
  const [dxHpv, setDxHpv] = useState(null);
  const [dxCin, setDxCin] = useState(null);
  const [dxCancer, setDxCancer] = useState(null);
  const [mlResult, setMlResult] = useState(null);

  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getMLModelInfo().then(setMlInfo).catch(() => {});
  }, []);

  const toggleSymptom = (item) => {
    setSymptomResult(null);
    if (item === 'No symptoms') {
      setSymptoms(symptoms.includes(item) ? [] : ['No symptoms']);
      return;
    }
    let updated = symptoms.filter((s) => s !== 'No symptoms');
    updated = updated.includes(item)
      ? updated.filter((s) => s !== item)
      : [...updated, item];
    setSymptoms(updated);
  };

  const handleSymptomSubmit = async () => {
    const patientAge = Number(age);
    if (!age.trim() || !Number.isInteger(patientAge) || patientAge < 18 || patientAge > 100) {
      Alert.alert('Invalid Age', 'Please enter a valid age between 18 and 100.');
      return;
    }
    if (symptoms.length === 0) {
      Alert.alert('Symptoms Required', 'Please select at least one option (or "No symptoms").');
      return;
    }
    try {
      setLoading(true);
      setSymptomResult(null);
      const res = await submitSymptomAssessment({
        age: patientAge,
        symptoms,
        duration: duration.trim() || null,
      });
      setSymptomResult(res);
    } catch (err) {
      Alert.alert('Submission Failed', err.message);
    } finally {
      setLoading(false);
    }
  };

  const parseOptNum = (val) => {
    if (!String(val).trim()) return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  };

  const handleMlSubmit = async () => {
    const patientAge = Number(mlAge);
    if (!mlAge.trim() || !Number.isInteger(patientAge) || patientAge < 18 || patientAge > 100) {
      Alert.alert('Invalid Age', 'Please enter your age between 18 and 100.');
      return;
    }
    try {
      setLoading(true);
      setMlResult(null);
      const payload = {
        age: patientAge,
        num_sexual_partners: parseOptNum(partners),
        first_sexual_intercourse: parseOptNum(firstIntercourse),
        num_pregnancies: parseOptNum(pregnancies),
        smokes,
        smokes_years: smokes === 1 ? parseOptNum(smokesYears) : (smokes === 0 ? 0 : null),
        hormonal_contraceptives: hc,
        hormonal_contraceptives_years: hc === 1 ? parseOptNum(hcYears) : (hc === 0 ? 0 : null),
        iud,
        iud_years: iud === 1 ? parseOptNum(iudYears) : (iud === 0 ? 0 : null),
        stds,
        stds_number: stds === 1 ? parseOptNum(stdsNumber) : (stds === 0 ? 0 : null),
        stds_hpv: stdsHpv,
        dx_hpv: dxHpv,
        dx_cin: dxCin,
        dx_cancer: dxCancer,
        dx: dxHpv === 1 || dxCin === 1 || dxCancer === 1 ? 1 : (dxHpv === 0 && dxCin === 0 && dxCancer === 0 ? 0 : null),
        save_assessment: true,
      };
      const res = await submitMLRiskAssessment(payload);
      setMlResult(res);
    } catch (err) {
      Alert.alert('ML Assessment Failed', err.message);
    } finally {
      setLoading(false);
    }
  };

  const selectedMetrics =
    mlInfo?.model_comparison?.[mlInfo?.selected_model];

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title="AI Risk Assessment"
        subtitle="Symptom screening guidance & real ML risk-factor model with SHAP explainability"
        onBack={onBack}
        color={mode === 'ml' ? COLORS.teal : COLORS.primary}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <SegmentedTabs
          tabs={[
            { key: 'symptom', label: 'Symptom Check' },
            { key: 'ml', label: 'ML Model + SHAP' },
          ]}
          active={mode}
          onChange={setMode}
          activeColor={mode === 'ml' ? COLORS.teal : COLORS.primary}
        />

        {mode === 'symptom' ? (
          <>
            <Card>
              <Text style={styles.cardIntro}>
                Evidence-based symptom screening questionnaire. Because the public UCI ML dataset does not record symptoms, symptom guidance is maintained separately from the ML risk model.
              </Text>

              <InputField
                label="Patient Age"
                required
                placeholder="18 - 100 years"
                keyboardType="number-pad"
                maxLength={3}
                value={age}
                onChangeText={(v) => setAge(v.replace(/[^0-9]/g, '').slice(0, 3))}
              />

              <Text style={styles.groupLabel}>
                Select Symptoms <Text style={{ color: COLORS.danger }}>*</Text>
              </Text>
              {SYMPTOM_OPTIONS.map((item) => {
                const selected = symptoms.includes(item);
                return (
                  <TouchableOpacity
                    key={item}
                    style={[styles.option, selected && styles.optionSelected]}
                    onPress={() => toggleSymptom(item)}
                  >
                    <Text style={[styles.optionCheck, selected && { color: COLORS.primary }]}>
                      {selected ? '☑' : '☐'}
                    </Text>
                    <Text style={styles.optionText}>{item}</Text>
                  </TouchableOpacity>
                );
              })}

              <InputField
                label="Duration of Symptoms (Optional)"
                placeholder="e.g., 2 weeks, 3 months"
                value={duration}
                onChangeText={setDuration}
                style={{ marginTop: 10 }}
              />

              <PrimaryButton
                title="Save Symptom Assessment"
                onPress={handleSymptomSubmit}
                loading={loading}
              />
            </Card>

            {symptomResult && (
              <Card style={{ borderLeftWidth: 4, borderLeftColor: COLORS.primary }}>
                <Badge label={symptomResult.risk_level || 'Saved'} bg={COLORS.primaryLight} color={COLORS.primaryDark} />
                <Text style={styles.resultTitle}>Assessment Saved</Text>
                <Text style={styles.resultMeta}>
                  Assessment ID: {symptomResult.assessment_code} • Age: {symptomResult.age}
                </Text>
                <Text style={styles.resultBody}>{symptomResult.guidance}</Text>
                <View style={styles.resultActions}>
                  {onFindDoctors && (
                    <PrimaryButton
                      title="Find Gynecologist"
                      onPress={onFindDoctors}
                      color={COLORS.teal}
                      style={{ flex: 1 }}
                    />
                  )}
                  {onViewHistory && (
                    <PrimaryButton
                      title="View History"
                      onPress={onViewHistory}
                      color={COLORS.purple}
                      style={{ flex: 1 }}
                    />
                  )}
                </View>
              </Card>
            )}
          </>
        ) : (
          <>
            {mlInfo && selectedMetrics && (
              <Card style={{ backgroundColor: COLORS.tealLight, borderColor: '#B8DFDE' }}>
                <Text style={styles.modelTitle}>Real Trained ML Model</Text>
                <Text style={styles.modelMeta}>
                  Model: {mlInfo.selected_model} • Dataset: UCI Risk Factors (n={mlInfo.data_summary?.clean_rows})
                </Text>
                <Text style={styles.modelMeta}>
                  5-Fold CV ROC-AUC: {selectedMetrics.cv_roc_auc_mean} ± {selectedMetrics.cv_roc_auc_std} • Test Recall: {(selectedMetrics.test_recall * 100).toFixed(1)}% • Test Acc: {(selectedMetrics.test_accuracy * 100).toFixed(1)}%
                </Text>
                <Text style={styles.modelNote}>
                  Hinselmann/Schiller/Citology test results are excluded to prevent data leakage. Leave unknown fields blank — the pipeline imputes training medians.
                </Text>
              </Card>
            )}

            <Card>
              <InputField
                label="Age (years)"
                required
                placeholder="e.g., 32"
                keyboardType="number-pad"
                value={mlAge}
                onChangeText={(v) => setMlAge(v.replace(/[^0-9]/g, '').slice(0, 3))}
              />
              <InputField
                label="Number of Sexual Partners (Optional)"
                placeholder="Leave blank if prefer not to say"
                keyboardType="decimal-pad"
                value={partners}
                onChangeText={setPartners}
              />
              <InputField
                label="Age at First Sexual Intercourse (Optional)"
                placeholder="e.g., 20"
                keyboardType="decimal-pad"
                value={firstIntercourse}
                onChangeText={setFirstIntercourse}
              />
              <InputField
                label="Number of Pregnancies (Optional)"
                placeholder="e.g., 1"
                keyboardType="decimal-pad"
                value={pregnancies}
                onChangeText={setPregnancies}
              />

              <YesNoToggle label="History of Smoking" value={smokes} onChange={setSmokes} />
              {smokes === 1 && (
                <InputField
                  label="Years of Smoking"
                  keyboardType="decimal-pad"
                  placeholder="e.g., 5"
                  value={smokesYears}
                  onChangeText={setSmokesYears}
                />
              )}

              <YesNoToggle label="Hormonal Contraceptive Use" value={hc} onChange={setHc} />
              {hc === 1 && (
                <InputField
                  label="Years of Hormonal Contraceptives"
                  keyboardType="decimal-pad"
                  placeholder="e.g., 3"
                  value={hcYears}
                  onChangeText={setHcYears}
                />
              )}

              <YesNoToggle label="Intrauterine Device (IUD) Use" value={iud} onChange={setIud} />
              {iud === 1 && (
                <InputField
                  label="Years of IUD Use"
                  keyboardType="decimal-pad"
                  placeholder="e.g., 2"
                  value={iudYears}
                  onChangeText={setIudYears}
                />
              )}

              <YesNoToggle label="History of STDs" value={stds} onChange={setStds} />
              {stds === 1 && (
                <InputField
                  label="Number of Prior STDs"
                  keyboardType="decimal-pad"
                  placeholder="e.g., 1"
                  value={stdsNumber}
                  onChangeText={setStdsNumber}
                />
              )}

              <YesNoToggle label="Prior HPV Record" value={stdsHpv} onChange={setStdsHpv} />
              <YesNoToggle label="Previous HPV Diagnosis" value={dxHpv} onChange={setDxHpv} />
              <YesNoToggle label="Previous CIN Diagnosis" value={dxCin} onChange={setDxCin} />
              <YesNoToggle label="Previous Cancer Diagnosis" value={dxCancer} onChange={setDxCancer} />

              <PrimaryButton
                title="Run ML Risk Analysis + SHAP"
                color={COLORS.teal}
                loading={loading}
                onPress={handleMlSubmit}
                style={{ marginTop: 10 }}
              />
            </Card>

            {mlResult && (
              <Card style={{ borderLeftWidth: 4, borderLeftColor: COLORS.teal }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Badge
                    label={mlResult.risk_level}
                    bg={mlResult.risk_probability >= 0.55 ? COLORS.dangerBg : mlResult.risk_probability >= 0.30 ? COLORS.warningBg : COLORS.successBg}
                    color={mlResult.risk_probability >= 0.55 ? COLORS.danger : mlResult.risk_probability >= 0.30 ? COLORS.warning : COLORS.success}
                  />
                  <Text style={styles.probText}>{mlResult.risk_percentage}%</Text>
                </View>

                <Text style={styles.resultMeta}>
                  ID: {mlResult.assessment_code} • Model: {mlResult.model_version}
                </Text>
                <Text style={styles.resultBody}>{mlResult.guidance}</Text>

                <Text style={styles.shapTitle}>SHAP Explainability (Top Contributing Factors)</Text>
                <Text style={styles.shapSub}>
                  Red bars push the statistical risk score higher; teal bars push it lower relative to the training baseline.
                </Text>

                {(mlResult.shap_explanation || []).map((item) => {
                  const maxAbs = Math.max(
                    ...mlResult.shap_explanation.map((x) => Math.abs(x.shap_value)),
                    0.001
                  );
                  const widthPct = Math.max(6, Math.round((Math.abs(item.shap_value) / maxAbs) * 100));
                  const barColor =
                    item.impact === 'increases_risk'
                      ? COLORS.danger
                      : item.impact === 'decreases_risk'
                      ? COLORS.teal
                      : COLORS.textLight;

                  return (
                    <View key={item.feature} style={styles.shapRow}>
                      <View style={styles.shapLabelLine}>
                        <Text style={styles.shapLabel}>{item.label}</Text>
                        <Text style={[styles.shapVal, { color: barColor }]}>
                          {item.shap_value >= 0 ? '+' : ''}{item.shap_value.toFixed(4)}
                        </Text>
                      </View>
                      <View style={styles.shapTrack}>
                        <View style={[styles.shapBar, { width: `${widthPct}%`, backgroundColor: barColor }]} />
                      </View>
                      <Text style={styles.shapDesc}>{item.summary}</Text>
                    </View>
                  );
                })}
              </Card>
            )}
          </>
        )}

        <DisclaimerBanner />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16 },
  cardIntro: { fontSize: 13, color: COLORS.textMuted, lineHeight: 19, marginBottom: 14 },
  groupLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    padding: 13,
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  optionSelected: { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primary },
  optionCheck: { fontSize: 17, marginRight: 10, color: COLORS.textMuted },
  optionText: { fontSize: 14, color: COLORS.text, flex: 1 },
  resultTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginTop: 10 },
  resultMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  resultBody: { fontSize: 13, color: COLORS.text, marginTop: 10, lineHeight: 20 },
  resultActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  modelTitle: { fontSize: 14, fontWeight: '800', color: COLORS.tealDark },
  modelMeta: { fontSize: 12, color: '#1F4B4B', marginTop: 4 },
  modelNote: { fontSize: 11, color: '#396262', marginTop: 6, lineHeight: 16 },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F2F7',
  },
  toggleLabel: { fontSize: 13, color: COLORS.text, flex: 1, paddingRight: 10 },
  toggleBtns: { flexDirection: 'row', gap: 6 },
  toggleChip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
  },
  toggleChipActive: { backgroundColor: COLORS.teal, borderColor: COLORS.teal },
  toggleChipText: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  probText: { fontSize: 22, fontWeight: '900', color: COLORS.tealDark },
  shapTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginTop: 16 },
  shapSub: { fontSize: 11, color: COLORS.textMuted, marginTop: 3, marginBottom: 10 },
  shapRow: { marginBottom: 11 },
  shapLabelLine: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  shapLabel: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  shapVal: { fontSize: 12, fontWeight: '800' },
  shapTrack: { height: 7, backgroundColor: '#EDF0F5', borderRadius: 4, overflow: 'hidden' },
  shapBar: { height: 7, borderRadius: 4 },
  shapDesc: { fontSize: 11, color: COLORS.textMuted, marginTop: 3 },
});
