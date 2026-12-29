import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { COLORS, RADIUS } from '../theme';
import {
  ScreenHeader,
  Card,
  Badge,
  PrimaryButton,
  SecondaryButton,
  DisclaimerBanner,
} from '../components/UI';

const VACCINE_TYPES = [
  {
    name: 'Nonavalent (9-valent, e.g., Gardasil 9)',
    coverage: 'HPV types 6, 11, 16, 18, 31, 33, 45, 52, 58',
    detail: 'Covers ~90% of cervical cancer-causing high-risk HPV strains plus genital wart strains.',
  },
  {
    name: 'Quadrivalent (4-valent, e.g., Gardasil / Cervavac)',
    coverage: 'HPV types 6, 11, 16, 18',
    detail: 'Protects against HPV 16 and 18 (~70% of cervical cancers) as well as HPV 6 and 11.',
  },
  {
    name: 'Bivalent (2-valent, e.g., Cervarix)',
    coverage: 'HPV types 16 and 18',
    detail: 'Targets the two highest-risk oncogenic HPV strains responsible for most cervical cancers.',
  },
];

const AGE_SCHEDULES = [
  {
    group: 'Ages 9 – 14 Years (Primary Target)',
    badge: 'WHO Priority',
    schedule: '1-dose or 2-dose schedule (0 and 6 months if 2-dose)',
    note: 'Most effective when given before exposure to HPV (prior to onset of sexual activity).',
  },
  {
    group: 'Ages 15 – 20 Years (Catch-up)',
    badge: 'Catch-up',
    schedule: '1-dose or 2-dose schedule (per WHO 2022 guidance & national policy)',
    note: 'Check with your physician or national immunization guidelines for exact 1- vs 2-dose protocol.',
  },
  {
    group: 'Ages 21 – 26 Years',
    badge: 'Recommended',
    schedule: '2 doses with a 6-month interval (or 3 doses if clinically advised)',
    note: 'Recommended if not vaccinated earlier; effectiveness is highest before exposure.',
  },
  {
    group: 'Ages 27 – 45 Years',
    badge: 'Doctor Consult',
    schedule: 'Shared clinical decision-making with a gynecologist',
    note: 'Lower public-health benefit if prior exposure occurred, though selected adults may still benefit.',
  },
  {
    group: 'Immunocompromised / Living with HIV',
    badge: 'Special Care',
    schedule: 'Minimum 2 doses (preferably 3 doses: 0, 1–2, and 6 months)',
    note: 'Always follow specialist physician guidance regardless of age.',
  },
];

export default function VaccinationInfo({ onBack, onBookVaccination, onFindDoctors }) {
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title="HPV Vaccination Guide"
        subtitle="Evidence-based WHO awareness & vaccination booking support"
        onBack={onBack}
        color={COLORS.purple}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <Card style={{ borderLeftWidth: 4, borderLeftColor: COLORS.teal }}>
          <Badge label="WHO & Clinical Awareness" bg={COLORS.tealLight} color={COLORS.tealDark} />
          <Text style={styles.heading}>What is HPV & What Does Vaccination Do?</Text>
          <Text style={styles.body}>
            Human Papillomavirus (HPV) is a common viral infection. Persistent infection with high-risk HPV types—especially HPV 16 and 18—is the primary cause of precancerous cervical lesions and cervical cancer.
          </Text>
          <Text style={[styles.body, { marginTop: 8 }]}>
            HPV vaccines prevent new infections with targeted high-risk HPV types before exposure. They do <Text style={{ fontWeight: '800' }}>not</Text> treat existing HPV infections or existing cervical disease.
          </Text>
        </Card>

        <Card style={{ backgroundColor: COLORS.warningBg, borderColor: '#F3D49B' }}>
          <Text style={[styles.heading, { color: COLORS.warning, marginTop: 0 }]}>
            Vaccination Does NOT Replace Screening
          </Text>
          <Text style={[styles.body, { color: '#5E420A' }]}>
            Even after HPV vaccination, routine cervical screening (Pap smear / HPV DNA testing) remains essential because vaccines do not cover every cancer-causing HPV strain and cannot clear prior infections.
          </Text>
        </Card>

        <Text style={styles.sectionTitle}>WHO-Aligned Age & Dose Guidance</Text>
        {AGE_SCHEDULES.map((item) => (
          <Card key={item.group}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{item.group}</Text>
              <Badge label={item.badge} bg={COLORS.purpleLight} color={COLORS.purple} />
            </View>
            <Text style={styles.scheduleText}>{item.schedule}</Text>
            <Text style={styles.muted}>{item.note}</Text>
          </Card>
        ))}

        <Text style={styles.sectionTitle}>HPV Vaccine Types</Text>
        {VACCINE_TYPES.map((v) => (
          <Card key={v.name}>
            <Text style={styles.cardTitle}>{v.name}</Text>
            <Text style={styles.coverage}>{v.coverage}</Text>
            <Text style={styles.muted}>{v.detail}</Text>
          </Card>
        ))}

        <Card style={{ backgroundColor: COLORS.tealLight, borderColor: '#B8DFDE' }}>
          <Text style={[styles.cardTitle, { color: COLORS.tealDark }]}>
            Consult a Doctor Before Vaccination
          </Text>
          <Text style={[styles.body, { color: '#1F4B4B', marginTop: 6 }]}>
            Confirm eligibility, pregnancy precautions (HPV vaccination is generally deferred during pregnancy), allergy history, and exact brand/dose schedule with a qualified gynecologist or registered provider.
          </Text>
          <View style={styles.actions}>
            {onBookVaccination && (
              <PrimaryButton
                title="Book Vaccination Service"
                color={COLORS.purple}
                style={{ flex: 1 }}
                onPress={onBookVaccination}
              />
            )}
            {onFindDoctors && (
              <SecondaryButton
                title="Find Gynecologist"
                color={COLORS.teal}
                style={{ flex: 1 }}
                onPress={onFindDoctors}
              />
            )}
          </View>
        </Card>

        <Text style={styles.sourceText}>
          Reference: World Health Organization (WHO) Position Paper on Human Papillomavirus Vaccines (2022 update) & routine cervical screening guidance.
        </Text>

        <DisclaimerBanner />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 34 },
  heading: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginTop: 10 },
  body: { fontSize: 13, color: COLORS.text, lineHeight: 20, marginTop: 6 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text, marginTop: 12, marginBottom: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text, flex: 1 },
  scheduleText: { fontSize: 13, fontWeight: '700', color: COLORS.tealDark, marginTop: 6 },
  coverage: { fontSize: 12, fontWeight: '700', color: COLORS.purple, marginTop: 4 },
  muted: { fontSize: 12, color: COLORS.textMuted, marginTop: 4, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  sourceText: { fontSize: 11, color: COLORS.textMuted, marginTop: 4, lineHeight: 16 },
});
