import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// Configurable API URL:
// - Set EXPO_PUBLIC_API_URL to override for any device/tunnel
// - On web, defaults to http://127.0.0.1:8000 for local testing
// - On native devices (Expo Go), uses the current host LAN IP (192.168.3.13:8000)
const DEFAULT_BASE_URL =
  Platform.OS === 'web'
    ? 'http://127.0.0.1:8000'
    : 'http://192.168.3.13:8000';

export const BASE_URL = process.env.EXPO_PUBLIC_API_URL || DEFAULT_BASE_URL;

const TOKEN_KEY = 'cervicare_token';

async function saveToken(token) {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.setItem(TOKEN_KEY, token);
    } catch {}
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function getSavedToken() {
  if (Platform.OS === 'web') {
    try {
      return window.localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function logoutUser() {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
    } catch {}
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

function getReadableError(data, fallback) {
  if (typeof data?.detail === 'string') return data.detail;
  if (Array.isArray(data?.detail)) {
    return data.detail
      .map((item) => {
        const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : '';
        return field ? `${field}: ${item.msg}` : item.msg || JSON.stringify(item);
      })
      .join('\n');
  }
  if (data?.message) return data.message;
  if (data?.detail) return JSON.stringify(data.detail);
  return fallback;
}

export async function apiRequest(path, method = 'GET', body = null, explicitToken = undefined) {
  const token = explicitToken === undefined ? await getSavedToken() : explicitToken;

  const headers = {
    Accept: 'application/json',
  };
  if (body !== null && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      ...(body !== null
        ? { body: body instanceof FormData ? body : JSON.stringify(body) }
        : {}),
    });
  } catch {
    throw new Error(
      `Cannot connect to CerviCare backend at ${BASE_URL}. Verify the FastAPI server is running.`
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(getReadableError(data, `Request failed (${response.status})`));
  }
  return data;
}

// ===== AUTH =====
export async function registerUser(payload) {
  return apiRequest('/auth/register', 'POST', payload, null);
}

// Fixed: matches backend JSON LoginData { email, password }
export async function loginUser(email, password) {
  const data = await apiRequest(
    '/auth/login',
    'POST',
    { email: email.trim().toLowerCase(), password },
    null
  );
  if (!data.access_token) {
    throw new Error('Access token missing from server response.');
  }
  await saveToken(data.access_token);
  return data;
}

export async function getMe() {
  return apiRequest('/auth/me', 'GET');
}

// ===== DASHBOARDS =====
export const getPatientDashboard = () => apiRequest('/dashboard/patient', 'GET');
export const getDoctorDashboard = () => apiRequest('/dashboard/doctor', 'GET');
export const getProviderDashboard = () => apiRequest('/dashboard/provider', 'GET');

// ===== PROFILES =====
export const getPatientProfile = () => apiRequest('/patients/me/profile', 'GET');
export const updatePatientProfile = (payload) => apiRequest('/patients/me/profile', 'PUT', payload);

export const getMyDoctorProfile = () => apiRequest('/doctors/me/profile', 'GET');
export const updateMyDoctorProfile = (payload) => apiRequest('/doctors/me/profile', 'PUT', payload);

export const getMyProviderProfile = () => apiRequest('/providers/me/profile', 'GET');
export const updateMyProviderProfile = (payload) => apiRequest('/providers/me/profile', 'PUT', payload);

// ===== ASSESSMENTS & ML/SHAP =====
export const submitSymptomAssessment = (payload) => apiRequest('/assessments/', 'POST', payload);
export const submitMLRiskAssessment = (payload) => apiRequest('/assessments/ml-predict', 'POST', payload);
export const getMyAssessments = () => apiRequest('/assessments/my', 'GET');
export const getMLModelInfo = () => apiRequest('/assessments/ml-info', 'GET', null, null);

// ===== DOCTORS & PROVIDERS =====
export function getDoctors(params = {}) {
  const qs = new URLSearchParams();
  if (params.city) qs.append('city', params.city);
  if (params.search) qs.append('search', params.search);
  if (params.verifiedOnly) qs.append('verified_only', 'true');
  if (params.lat !== undefined && params.lat !== null) qs.append('lat', String(params.lat));
  if (params.lon !== undefined && params.lon !== null) qs.append('lon', String(params.lon));
  const query = qs.toString();
  return apiRequest(`/doctors/${query ? `?${query}` : ''}`, 'GET');
}

export const getAuthorizedPatients = () => apiRequest('/doctors/me/patients', 'GET');
export const getAuthorizedPatientDetail = (patientId) =>
  apiRequest(`/doctors/me/patients/${patientId}`, 'GET');

export function getProviders(params = {}) {
  const qs = new URLSearchParams();
  if (params.serviceType) qs.append('service_type', params.serviceType);
  if (params.city) qs.append('city', params.city);
  const query = qs.toString();
  return apiRequest(`/providers/${query ? `?${query}` : ''}`, 'GET');
}

// ===== APPOINTMENTS =====
export const bookAppointment = (payload) => apiRequest('/appointments/', 'POST', payload);
export const getMyAppointments = () => apiRequest('/appointments/my', 'GET');
export const updateAppointmentStatus = (id, payload) =>
  apiRequest(`/appointments/${id}/status`, 'PATCH', payload);

// ===== SERVICE BOOKINGS =====
export const createServiceBooking = (payload) => apiRequest('/provider-bookings/', 'POST', payload);
export const getMyServiceBookings = () => apiRequest('/provider-bookings/my', 'GET');
export const updateServiceBookingStatus = (id, status) =>
  apiRequest(`/provider-bookings/${id}/status`, 'PATCH', { status });

// ===== MEDICAL RECORDS =====
export const getMyRecords = () => apiRequest('/records/my', 'GET');
export const createMedicalRecord = (payload) => apiRequest('/records/', 'POST', payload);
export const uploadMedicalRecordFile = (formData) => apiRequest('/records/upload', 'POST', formData);
export const getRecordDownloadUrl = (recordId) => `${BASE_URL}/records/${recordId}/download`;

// ===== HOSPITAL REFERRALS =====
export const getMyReferrals = () => apiRequest('/referrals/my', 'GET');
export const createReferral = (payload) => apiRequest('/referrals/', 'POST', payload);
export const updateReferralStatus = (id, payload) =>
  apiRequest(`/referrals/${id}/status`, 'PATCH', payload);

// ===== MESSAGING =====
export const getConversations = () => apiRequest('/messages/conversations', 'GET');
export const getMessageThread = ({ doctorId, patientId }) => {
  const qs = new URLSearchParams();
  if (doctorId) qs.append('doctor_id', String(doctorId));
  if (patientId) qs.append('patient_id', String(patientId));
  return apiRequest(`/messages/thread?${qs.toString()}`, 'GET');
};
export const sendMessage = (payload) => apiRequest('/messages/', 'POST', payload);

// ===== NOTIFICATIONS =====
export const getMyNotifications = () => apiRequest('/notifications/my', 'GET');
export const markNotificationRead = (id) => apiRequest(`/notifications/${id}/read`, 'PATCH');
export const markAllNotificationsRead = () => apiRequest('/notifications/read-all', 'PATCH');

// ===== ADMIN VERIFICATION =====
export const getAdminSummary = () => apiRequest('/admin/summary', 'GET');
export const getAdminDoctors = () => apiRequest('/admin/doctors', 'GET');
export const verifyDoctorAccount = (doctorId, payload) =>
  apiRequest(`/admin/doctors/${doctorId}/verify`, 'PATCH', payload);
export const getAdminProviders = () => apiRequest('/admin/providers', 'GET');
export const verifyProviderAccount = (providerId, payload) =>
  apiRequest(`/admin/providers/${providerId}/verify`, 'PATCH', payload);
