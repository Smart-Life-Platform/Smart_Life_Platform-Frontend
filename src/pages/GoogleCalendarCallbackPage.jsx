import { useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { connectGoogleCalendar } from '../api/googleCalendarApi';
import { useAuth } from '../context/AuthContext';

/**
 * Google redirects here with ?code=… — the code is exchanged by the backend,
 * then the user lands back on My profile with a status message.
 */
export default function GoogleCalendarCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { loading, isAuthenticated } = useAuth();
  const attempt = useRef(null);

  useEffect(() => {
    if (loading || !isAuthenticated) return undefined;

    const code = params.get('code');
    const state = params.get('state');
    if (!code || !state || params.has('error')) {
      navigate('/profile?calendar=error', { replace: true });
      return;
    }

    // StrictMode replays effects. Reuse the exchange: Google codes are single-use.
    if (!attempt.current || attempt.current.code !== code || attempt.current.state !== state) {
      attempt.current = { code, state, promise: connectGoogleCalendar(code, state) };
    }
    let active = true;
    attempt.current.promise
      .then(() => { if (active) navigate('/profile?calendar=connected', { replace: true }); })
      .catch(() => { if (active) navigate('/profile?calendar=error', { replace: true }); });
    return () => { active = false; };
  }, [navigate, params, loading, isAuthenticated]);

  if (!loading && !isAuthenticated) {
    return <main className="auth-page"><section className="auth-card">
      <p role="alert">Your session could not be restored. Sign in and reconnect Google Calendar.</p>
      <Link to="/login">Sign in</Link>
    </section></main>;
  }

  return <p className="route-loading">Connecting your Google Calendar…</p>;
}
