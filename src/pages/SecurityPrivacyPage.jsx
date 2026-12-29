import { useState } from 'react';
import { UilDesktop, UilLock } from '@iconscout/react-unicons';
import { useAuth } from '../context/AuthContext';
import ConfirmModal from '../components/common/ConfirmModal';
import ChangePasswordModal from '../components/settings/ChangePasswordModal';
import { changePassword, deleteAccount, exportMyData, signOutOtherSessions } from '../api/securityApi';
import { describeCurrentDevice } from '../utils/device';

const SAMPLE_SESSIONS = [
  { id: 'sample-1', device: 'Safari on iPhone', details: 'Active 24 minutes ago' },
  { id: 'sample-2', device: 'Firefox on Windows', details: 'Active yesterday' },
];

function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function SecurityPrivacyPage() {
  const { user } = useAuth();
  const [modal, setModal] = useState(null);
  const [sessions, setSessions] = useState(SAMPLE_SESSIONS);
  const [sessionToEnd, setSessionToEnd] = useState(null);
  const [notice, setNotice] = useState(null);

  const email = user?.email || '';
  const hasPassword = (user?.app_metadata?.providers || ['email']).includes('email');
  const passwordUpdated = formatDate(user?.user_metadata?.password_changed_at || user?.created_at);

  function closeModal() {
    setModal(null);
    setSessionToEnd(null);
  }

  async function runAction(action, successText) {
    setNotice(null);
    try {
      await action();
      setNotice({ type: 'success', text: successText });
    } catch (actionError) {
      setNotice({ type: 'error', text: actionError?.message || 'Something went wrong. Try again.' });
    } finally {
      closeModal();
    }
  }

  async function handlePasswordSubmit({ currentPassword, newPassword }) {
    await changePassword({ email, currentPassword, newPassword });
    closeModal();
    setNotice({ type: 'success', text: 'Password updated.' });
  }

  function endSession() {
    return runAction(async () => {
      setSessions((current) => current.filter((session) => session.id !== sessionToEnd.id));
    }, 'Session ended.');
  }

  function logOutOthers() {
    return runAction(async () => {
      await signOutOtherSessions();
      setSessions([]);
    }, 'Signed out of all other sessions.');
  }

  return (
    <div className="sec-stack">
      <section className="pf-card">
        <h2>Password &amp; Authentication</h2>
        <p className="pf-card-sub">Keep your account secure with a unique password.</p>
        <div className="sec-row sec-row-plain">
          <div className="sec-row-main">
            <span className="sec-icon"><UilLock size="18" /></span>
            <div>
              <div className="sec-title">Password</div>
              <div className="sec-meta">
                {hasPassword ? `Last updated ${passwordUpdated}` : 'You sign in with Google, so there is no password to change.'}
              </div>
            </div>
          </div>
          <button type="button" className="sec-button" disabled={!hasPassword} onClick={() => setModal('password')}>
            Change Password
          </button>
        </div>
      </section>

      <section className="pf-card">
        <h2>Active Sessions</h2>
        <p className="pf-card-sub">Review example devices signed in to this workspace. Locations are approximate.</p>
        <div className="sec-list">
          <div className="sec-row">
            <div className="sec-row-main">
              <span className="sec-icon"><UilDesktop size="18" /></span>
              <div>
                <div className="sec-title">{describeCurrentDevice()}</div>
                <div className="sec-meta">This device · Active now</div>
              </div>
            </div>
            <span className="sec-current">Current session</span>
          </div>
          {sessions.map((session) => (
            <div className="sec-row" key={session.id}>
              <div className="sec-row-main">
                <span className="sec-icon"><UilDesktop size="18" /></span>
                <div>
                  <div className="sec-title">{session.device}</div>
                  <div className="sec-meta">{session.details}</div>
                </div>
              </div>
              <button
                type="button"
                className="sec-button"
                onClick={() => { setSessionToEnd(session); setModal('endSession'); }}
              >
                End Session
              </button>
            </div>
          ))}
        </div>
        <div className="sec-card-actions">
          <button type="button" className="sec-button" onClick={() => setModal('logoutOthers')}>
            Log Out All Other Sessions
          </button>
        </div>
      </section>

      <section className="pf-card">
        <h2>Privacy &amp; Data</h2>
        <p className="pf-card-sub">Control how you access or remove your personal information.</p>
        <div className="sec-list">
          <div className="sec-row">
            <div>
              <div className="sec-title">Data Export</div>
              <div className="sec-meta">Request a copy of your personal data, including account details and preferences.</div>
            </div>
            <button type="button" className="sec-button" onClick={() => setModal('export')}>Export My Data</button>
          </div>
          <div className="sec-row">
            <div>
              <div className="sec-title sec-title-danger">Account Deletion</div>
              <div className="sec-meta">Permanently remove your account and associated data. This can’t be undone.</div>
            </div>
            <button type="button" className="sec-button sec-button-danger" onClick={() => setModal('delete')}>
              Delete Account
            </button>
          </div>
        </div>
      </section>

      {notice && <p className={`pf-notice ${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>{notice.text}</p>}

      {modal === 'password' && <ChangePasswordModal onClose={closeModal} onSubmit={handlePasswordSubmit} />}
      {modal === 'endSession' && sessionToEnd && (
        <ConfirmModal
          eyebrow=""
          title="End Session"
          message={`This will sign ${sessionToEnd.device} out of Avenor. The current device will stay signed in.`}
          confirmLabel="End Session"
          busyLabel="Ending…"
          onClose={closeModal}
          onConfirm={endSession}
        />
      )}
      {modal === 'logoutOthers' && (
        <ConfirmModal
          eyebrow=""
          title="Log Out All Other Sessions"
          message="Sign out of all other devices without ending your current session."
          confirmLabel="Log Out"
          busyLabel="Logging out…"
          onClose={closeModal}
          onConfirm={logOutOthers}
        />
      )}
      {modal === 'export' && (
        <ConfirmModal
          eyebrow=""
          title="Export My Data"
          message="Download a copy of the personal data associated with your Avenor account, including account details and preferences."
          confirmLabel="Export"
          busyLabel="Exporting…"
          danger={false}
          onClose={closeModal}
          onConfirm={() => runAction(() => exportMyData(user), 'Your data export has been downloaded.')}
        />
      )}
      {modal === 'delete' && (
        <ConfirmModal
          eyebrow=""
          title="Delete Account"
          message="Deleting your account permanently removes your personal information and workspace data. This action can’t be undone."
          confirmLabel="Delete Account"
          busyLabel="Deleting…"
          onClose={closeModal}
          onConfirm={() => runAction(deleteAccount, 'Account deleted.')}
        />
      )}
    </div>
  );
}