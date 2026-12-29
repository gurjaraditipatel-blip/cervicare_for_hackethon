export const COLORS = {
  // Brand Palette: Professional White, Soft Clinical Teal & Medical Blue
  primary: '#0E7C7B',       // Clinical Teal (Primary Brand)
  primaryDark: '#095958',
  primaryLight: '#E2F5F4',
  primarySoft: '#F3FBFA',

  teal: '#1769AA',          // Medical Blue Accent
  tealDark: '#104D80',
  tealLight: '#E8F3FC',

  purple: '#5B4B8A',        // Soft Accent Slate-Violet
  purpleLight: '#F1EFFA',

  // Neutrals
  bg: '#F6F9FC',
  surface: '#FFFFFF',
  border: '#E2E8F0',
  text: '#162032',
  textMuted: '#5B677D',
  textLight: '#8E9BAE',

  // Status Colors
  success: '#16794F',
  successBg: '#E6F6EE',
  warning: '#9A6300',
  warningBg: '#FFF4DD',
  danger: '#B42318',
  dangerBg: '#FEECEB',
  info: '#175CD3',
  infoBg: '#EBF2FF',
};

export const RADIUS = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 26,
  pill: 999,
};

export const SHADOW = {
  card: {
    shadowColor: '#1E2433',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  soft: {
    shadowColor: '#B8326A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 4,
  },
};

export function getStatusBadgeColors(status = '') {
  const s = String(status).toLowerCase();
  if (['confirmed', 'completed', 'verified'].includes(s)) {
    return { bg: COLORS.successBg, text: COLORS.success };
  }
  if (['pending', 'pending_verification', 'requested', 'recommended', 'rescheduled', 'in_progress'].includes(s)) {
    return { bg: COLORS.warningBg, text: COLORS.warning };
  }
  if (['rejected', 'cancelled', 'urgent'].includes(s)) {
    return { bg: COLORS.dangerBg, text: COLORS.danger };
  }
  if (['scheduled', 'priority'].includes(s)) {
    return { bg: COLORS.infoBg, text: COLORS.info };
  }
  return { bg: COLORS.purpleLight, text: COLORS.purple };
}

export function formatStatus(status = '') {
  return String(status)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatDateTime(value) {
  if (!value) return 'Not specified';
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(value);
  }
}
