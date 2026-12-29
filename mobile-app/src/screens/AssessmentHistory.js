import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { COLORS, formatDateTime } from '../theme';
import { ScreenHeader, Card, Badge, EmptyState, DisclaimerBanner } from '../components/UI';
import { getMyAssessments } from '../services/api';

export default function AssessmentHistory({ onBack, onStartAssessment }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      setError('');
      const res = await getMyAssessments();
      setItems(Array.isArray(res) ? res : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title="Assessment History"
        subtitle="Your saved symptom checks and ML risk-factor analyses from PostgreSQL"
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
        {loading ? (
          <ActivityIndicator size="large" color={COLORS.purple} style={{ marginTop: 40 }} />
        ) : error ? (
          <EmptyState icon="⚠️" title="Could not load history" message={error} actionLabel="Retry" onAction={load} />
        ) : items.length === 0 ? (
          <EmptyState
            icon="📜"
            title="No assessments recorded yet"
            message="Submit your first symptom screening or ML risk-factor check to build your health timeline."
            actionLabel="Start Assessment"
            onAction={onStartAssessment}
          />
        ) : (
          items.map((item) => {
            const isMl = item.assessment_type === 'ml_risk_factors';
            const expanded = expandedId === item.assessment_id;
            return (
              <Card key={item.assessment_id} style={{ borderLeftWidth: 4, borderLeftColor: isMl ? COLORS.teal : COLORS.primary }}>
                <TouchableOpacity onPress={() => setExpandedId(expanded ? null : item.assessment_id)}>
                  <View style={styles.topRow}>
                    <Badge
                      label={isMl ? 'ML + SHAP' : 'Symptom Check'}
                      bg={isMl ? COLORS.tealLight : COLORS.primaryLight}
                      color={isMl ? COLORS.tealDark : COLORS.primaryDark}
                    />
                    <Text style={styles.date}>{formatDateTime(item.created_at)}</Text>
                  </View>

                  <Text style={styles.risk}>{item.risk_level || 'Screening Recorded'}</Text>
                  <Text style={styles.meta}>
                    ID: {item.assessment_code} • Age: {item.age}
                    {item.duration ? ` • Duration: ${item.duration}` : ''}
                    {item.ml_percentage !== null && item.ml_percentage !== undefined
                      ? ` • Score: ${item.ml_percentage}%`
                      : ''}
                  </Text>

                  <Text style={styles.toggle}>
                    {expanded ? 'Hide details ▲' : 'Show details ▼'}
                  </Text>
                </TouchableOpacity>

                {expanded && (
                  <View style={styles.detailBox}>
                    <Text style={styles.subLabel}>Recorded Input:</Text>
                    {(item.symptoms || []).map((s, idx) => (
                      <Text key={idx} style={styles.bullet}>• {s}</Text>
                    ))}
                    <Text style={[styles.subLabel, { marginTop: 10 }]}>Screening Guidance:</Text>
                    <Text style={styles.guidance}>{item.guidance}</Text>

                    {Array.isArray(item.shap_explanation) && item.shap_explanation.length > 0 && (
                      <View style={{ marginTop: 12 }}>
                        <Text style={styles.subLabel}>Top SHAP Contributors:</Text>
                        {item.shap_explanation.slice(0, 5).map((sh) => (
                          <Text key={sh.feature} style={styles.bullet}>
                            • {sh.label}: {sh.shap_value >= 0 ? '+' : ''}{Number(sh.shap_value).toFixed(4)}
                          </Text>
                        ))}
                      </View>
                    )}
                  </View>
                )}
              </Card>
            );
          })
        )}

        <DisclaimerBanner />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  date: { fontSize: 11, color: COLORS.textMuted },
  risk: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  meta: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  toggle: { fontSize: 12, color: COLORS.purple, fontWeight: '700', marginTop: 8 },
  detailBox: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.border },
  subLabel: { fontSize: 12, fontWeight: '800', color: COLORS.text, marginBottom: 4 },
  bullet: { fontSize: 12, color: COLORS.textMuted, lineHeight: 18 },
  guidance: { fontSize: 13, color: COLORS.text, lineHeight: 19 },
});
