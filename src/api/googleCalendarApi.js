import { apiClient } from './apiClient';
import { GOOGLE_CALENDAR_CALLBACK_PATH } from '../auth/oauthRedirect';
export { GOOGLE_CALENDAR_CALLBACK_PATH } from '../auth/oauthRedirect';

const BASE = '/events/google-calendar';

/**
 * Google Calendar integration.
 *
 * The backend owns the OAuth exchange:
 *  1. GET  /auth-url/   → { auth_url } to open in a popup/window
 *  2. Google redirects back with ?code=... → POST /callback/ { code }
 *  3. GET  /status/     → { connected, connection }
 *  4. POST /sync/       → push/pull changes
 *  5. POST /disconnect/ → stop syncing
 */

export const getGoogleCalendarStatus = async () => {
  const { data } = await apiClient.get(`${BASE}/status/`);
  return { ...data, connected: Boolean(data?.is_connected ?? data?.connected) };
};

export const getGoogleCalendarRedirectUri = () => `${window.location.origin}${GOOGLE_CALENDAR_CALLBACK_PATH}`;

export const getGoogleCalendarAuthUrl = async () =>
  (await apiClient.get(`${BASE}/auth-url/`, { params: { redirect_uri: getGoogleCalendarRedirectUri() } })).data;

export const connectGoogleCalendar = async (code, state) =>
  (await apiClient.post(`${BASE}/callback/`, { code, state, redirect_uri: getGoogleCalendarRedirectUri() })).data;

export const syncGoogleCalendar = async () => (await apiClient.post(`${BASE}/sync/`)).data;

export const syncGoogleCalendarIfConnected = async () => {
  const status = await getGoogleCalendarStatus();
  if (!status.connected || status.requires_reauthorization) return false;
  const result = await syncGoogleCalendar();
  if (result?.requires_reauthorization || result?.success === false) {
    const error = new Error(result?.message || result?.detail || 'Google Calendar needs to be reconnected.');
    error.requiresReauthorization = Boolean(result?.requires_reauthorization);
    throw error;
  }
  return true;
};

export const disconnectGoogleCalendar = async () => (await apiClient.post(`${BASE}/disconnect/`)).data;

/** True when the backend provisioned the protected «Google Calendar» system board. */
export const isSystemBoard = (board) => Boolean(board?.system_board || board?.integration_type === 'google_calendar');
