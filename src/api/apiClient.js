import axios from 'axios';
import { supabase } from '../lib/supabase';
import { AUTH_STORAGE_KEY, readStoredAuth } from '../auth/authStorage';
import { messageFromPayload } from '../utils/errorMessage';
import { localeMessage } from '../utils/locale';

const baseURL = (process.env.REACT_APP_API_BASE_URL || 'http://127.0.0.1:8000/api').replace(/\/+$/, '');

export const apiClient = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

apiClient.interceptors.request.use(async (config) => {
  // The Django API authenticates with its own token (email + password login).
  // The Supabase token is used only for OAuth users, who have no Django token.
  // Preferring the Supabase session here would send a JWT the API cannot verify
  // and every request would come back as 401.
  let accessToken = readStoredAuth()?.access_token || null;

  if (!accessToken) {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) return Promise.reject(error);
    accessToken = session?.access_token || null;
  }

  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    // Keep the status available to callers implementing endpoint fallbacks.
    const reject = (message) => Promise.reject(Object.assign(
      new Error(message), status == null ? {} : { status },
    ));
    const requestPath = error.config?.url?.split('?')[0].replace(/\/+$/, '');
    const isLoginRequest = requestPath?.endsWith('/auth/users/login');
    const backendMessage = messageFromPayload(error.response?.data);

    if (
      isLoginRequest
      && (status === 401 || backendMessage.toLowerCase() === 'invalid login credentials')
    ) {
      return reject('Login failed');
    }

    if (status === 401) {
      supabase.auth.signOut({ scope: 'local' }).catch(() => {}).finally(() => {
        window.localStorage.removeItem(AUTH_STORAGE_KEY);
        if (window.location.pathname !== '/login') window.location.replace('/login');
      });
      return reject(localeMessage('sessionExpired'));
    }
    if (status === 403) return reject(localeMessage('insufficientRights'));
    if (error.response) return reject(backendMessage || localeMessage('serverRejected'));
    return reject(localeMessage('apiUnavailable'));
  }
);
