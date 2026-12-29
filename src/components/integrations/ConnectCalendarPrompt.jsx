import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { UilCalendarAlt } from '@iconscout/react-unicons';
import { useAuth } from '../../context/AuthContext';
import { getGoogleCalendarAuthUrl, getGoogleCalendarStatus } from '../../api/googleCalendarApi';
import { errorText } from '../../utils/errorMessage';
import { GOOGLE_CALENDAR_CONNECT_EVENT } from '../../utils/googleCalendarConnect';

const SKIP_KEY = 'avenor_calendar_prompt_skipped';
const BOARD_PROMPT_KEY = 'avenor_calendar_prompt_board';

function wasSkipped() {
  try { return window.localStorage.getItem(SKIP_KEY) === '1'; } catch { return false; }
}

/**
 * Prompt shown after login to Google-mail users who have not connected their
 * calendar yet. "Skip for now" is remembered permanently — the connection stays
 * available in Settings & help. A failed OAuth callback (?calendar=error)
 * reopens the modal so the user can retry or continue without it.
 */
export default function ConnectCalendarPrompt() {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const isGoogleUser = (user?.email || '').toLowerCase().endsWith('@gmail.com');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const calendarFailed = new URLSearchParams(location.search).get('calendar') === 'error';

  useEffect(() => {
    const userId = user?.id ? String(user.id) : null;
    if (!isAuthenticated || !userId || !isGoogleUser) return undefined;

    // A failed connect attempt always resurfaces the modal once.
    if (calendarFailed) {
      setOpen(true);
      return undefined;
    }
    if (wasSkipped()) return undefined;

    let cancelled = false;
    getGoogleCalendarStatus()
      .then((data) => { if (!cancelled && !data?.connected) setOpen(true); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isAuthenticated, user?.id, isGoogleUser, calendarFailed]);

  // Contextual trigger (e.g. opening the Google Calendar board while
  // unconnected): reopen the modal once per session, ignoring the permanent
  // skip — the user is explicitly on a page that needs the connection.
  useEffect(() => {
    if (!isAuthenticated || !isGoogleUser) return undefined;
    const openFromRequest = () => {
      try {
        if (window.sessionStorage.getItem(BOARD_PROMPT_KEY) === '1') return;
        window.sessionStorage.setItem(BOARD_PROMPT_KEY, '1');
      } catch { /* ignore */ }
      setOpen(true);
    };
    window.addEventListener(GOOGLE_CALENDAR_CONNECT_EVENT, openFromRequest);
    return () => window.removeEventListener(GOOGLE_CALENDAR_CONNECT_EVENT, openFromRequest);
  }, [isAuthenticated, isGoogleUser]);

  function skip() {
    try { window.localStorage.setItem(SKIP_KEY, '1'); } catch { /* ignore */ }
    setOpen(false);
  }

  async function connect() {
    setBusy(true);
    setError('');
    try {
      const { auth_url: authUrl } = await getGoogleCalendarAuthUrl();
      if (!authUrl) throw new Error('Google Calendar is not configured on the server.');
      window.location.href = authUrl;
    } catch (connectError) {
      setError(errorText(connectError, 'Could not connect Google Calendar.'));
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div className="modal-backdrop" onMouseDown={skip}>
      <section className="task-modal connect-calendar-modal" onMouseDown={(event) => event.stopPropagation()}>
        <span className="connect-calendar-icon"><UilCalendarAlt size="22" /></span>
        <h2>Connect your Google Calendar?</h2>
        <p>Sync events, deadlines and reminders with the Google Calendar board. Your other boards stay private to you — you can also continue without it.</p>
        {error && <p className="form-error">{error}</p>}
        <div className="connect-calendar-actions">
          <button type="button" className="primary-button" onClick={connect} disabled={busy}>
            {busy ? 'Opening…' : 'Connect Google Calendar'}
          </button>
          <button type="button" className="ghost-button" onClick={skip} disabled={busy}>Skip for now</button>
        </div>
      </section>
    </div>
  );
}
