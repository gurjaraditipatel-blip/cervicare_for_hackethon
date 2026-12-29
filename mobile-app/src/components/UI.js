import React from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { COLORS, RADIUS, SHADOW, getStatusBadgeColors, formatStatus } from '../theme';

export function ScreenHeader({ title, subtitle, onBack, color = COLORS.primary, rightElement }) {
  return (
    <View style={[styles.header, { backgroundColor: color }]}>
      <View style={styles.headerTopRow}>
        {onBack ? (
          <TouchableOpacity onPress={onBack} style={styles.backBtn} accessibilityRole="button">
            <Text style={styles.backText}>‹ Back</Text>
          </TouchableOpacity>
        ) : (
          <View />
        )}
        {rightElement || <View />}
      </View>
      <Text style={styles.headerTitle}>{title}</Text>
      {!!subtitle && <Text style={styles.headerSubtitle}>{subtitle}</Text>}
    </View>
  );
}

export function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ title, subtitle, right }) {
  return (
    <View style={styles.sectionRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {!!subtitle && <Text style={styles.sectionSub}>{subtitle}</Text>}
      </View>
      {right}
    </View>
  );
}

export function Badge({ label, status, bg, color, style }) {
  const auto = status ? getStatusBadgeColors(status) : null;
  const resolvedBg = bg || auto?.bg || COLORS.primaryLight;
  const resolvedText = color || auto?.text || COLORS.primary;
  const text = label || formatStatus(status);
  return (
    <View style={[styles.badge, { backgroundColor: resolvedBg }, style]}>
      <Text style={[styles.badgeText, { color: resolvedText }]}>{text}</Text>
    </View>
  );
}

export function StatTile({ label, value, color = COLORS.primary, icon }) {
  return (
    <View style={[styles.statTile, { borderTopColor: color }]}>
      {!!icon && <Text style={styles.statIcon}>{icon}</Text>}
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export function PrimaryButton({ title, onPress, loading, disabled, color = COLORS.primary, style }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      style={[
        styles.primaryBtn,
        { backgroundColor: color },
        (disabled || loading) && { opacity: 0.6 },
        style,
      ]}
      accessibilityRole="button"
    >
      {loading ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <Text style={styles.primaryBtnText}>{title}</Text>
      )}
    </TouchableOpacity>
  );
}

export function SecondaryButton({ title, onPress, disabled, color = COLORS.primary, style }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.secondaryBtn,
        { borderColor: color },
        disabled && { opacity: 0.5 },
        style,
      ]}
      accessibilityRole="button"
    >
      <Text style={[styles.secondaryBtnText, { color }]}>{title}</Text>
    </TouchableOpacity>
  );
}

export function InputField({ label, helper, required, style, inputStyle, ...props }) {
  return (
    <View style={[{ marginBottom: 14 }, style]}>
      {!!label && (
        <Text style={styles.inputLabel}>
          {label}
          {required ? <Text style={{ color: COLORS.danger }}> *</Text> : null}
        </Text>
      )}
      <TextInput
        placeholderTextColor={COLORS.textLight}
        style={[
          styles.input,
          props.multiline && styles.inputMultiline,
          inputStyle,
        ]}
        {...props}
      />
      {!!helper && <Text style={styles.helper}>{helper}</Text>}
    </View>
  );
}

export function EmptyState({ icon = '📋', title, message, actionLabel, onAction }) {
  return (
    <View style={styles.emptyBox}>
      <Text style={styles.emptyIcon}>{icon}</Text>
      <Text style={styles.emptyTitle}>{title}</Text>
      {!!message && <Text style={styles.emptyMsg}>{message}</Text>}
      {!!actionLabel && !!onAction && (
        <PrimaryButton
          title={actionLabel}
          onPress={onAction}
          style={{ marginTop: 14, paddingHorizontal: 24 }}
        />
      )}
    </View>
  );
}

export function DisclaimerBanner({ text }) {
  return (
    <View style={styles.disclaimerBox}>
      <Text style={styles.disclaimerTitle}>Medical Screening Notice</Text>
      <Text style={styles.disclaimerText}>
        {text ||
          'CerviCare AI supports preliminary screening awareness only. It does NOT diagnose or rule out cervical cancer. Please consult a qualified gynecologist for clinical evaluation.'}
      </Text>
    </View>
  );
}

export function SegmentedTabs({ tabs, active, onChange, activeColor = COLORS.primary }) {
  return (
    <View style={styles.tabBar}>
      {tabs.map((tab) => {
        const isActive = active === tab.key;
        return (
          <TouchableOpacity
            key={tab.key}
            style={[
              styles.tabItem,
              isActive && { backgroundColor: activeColor },
            ]}
            onPress={() => onChange(tab.key)}
          >
            <Text style={[styles.tabText, isActive && { color: '#FFFFFF' }]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 24,
    borderBottomLeftRadius: RADIUS.xl,
    borderBottomRightRadius: RADIUS.xl,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  backBtn: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  backText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
  },
  headerSubtitle: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 13,
    marginTop: 5,
    lineHeight: 19,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOW.card,
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
  },
  sectionSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statTile: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 14,
    borderTopWidth: 3,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    ...SHADOW.card,
  },
  statIcon: {
    fontSize: 18,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 3,
    textAlign: 'center',
    fontWeight: '600',
  },
  primaryBtn: {
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  secondaryBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: RADIUS.sm,
    borderWidth: 1.5,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontWeight: '700',
    fontSize: 14,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.text,
  },
  inputMultiline: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  helper: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.border,
    marginVertical: 8,
  },
  emptyIcon: {
    fontSize: 34,
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
  },
  emptyMsg: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 5,
    textAlign: 'center',
    lineHeight: 19,
  },
  disclaimerBox: {
    backgroundColor: COLORS.purpleLight,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.purple,
    borderRadius: RADIUS.sm,
    padding: 13,
    marginTop: 18,
    marginBottom: 24,
  },
  disclaimerTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.purple,
    marginBottom: 3,
  },
  disclaimerText: {
    fontSize: 12,
    color: '#463761',
    lineHeight: 17,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.sm,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
    gap: 4,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.sm - 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
    textAlign: 'center',
  },
});
