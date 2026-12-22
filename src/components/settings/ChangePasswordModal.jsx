import { useState } from 'react';
import { UilTimes } from '@iconscout/react-unicons';
import { MIN_PASSWORD_LENGTH } from '../../api/securityApi';

function PasswordField({ label, value, onChange, autoComplete }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="pf-field">
      <span>{label}</span>
      <div className="sec-password-input">
        <input
          type={visible ? 'text' : 'password'}
          value={value}
          autoComplete={autoComplete}
          onChange={(event) => onChange(event.target.value)}
        />
        <button type="button" className="sec-show-button" onClick={() => setVisible((current) => !current)}>
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
    </label>
  );
}

export default function ChangePasswordModal({ onClose, onSubmit }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    if (!current || !next || !confirm) return setError('Fill in all fields.');
    if (next.length < MIN_PASSWORD_LENGTH) return setError(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    if (next === current) return setError('New password must be different from the current one.');
    if (next !== confirm) return setError('New passwords do not match.');

    setSubmitting(true);
    setError('');
    try {
      await onSubmit({ currentPassword: current, newPassword: next });
    } catch (submitError) {
      setError(submitError.message || 'Could not update the password.');
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && !submitting && onClose()}
    >
      <form
        className="task-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-title"
        onSubmit={handleSubmit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-heading">
          <h2 id="change-password-title">Change Password</h2>
          <button type="button" className="close-button" aria-label="Close" onClick={onClose} disabled={submitting}>
            <UilTimes size="20" />
          </button>
        </div>
        <p className="confirm-modal-message">Choose a unique password with at least {MIN_PASSWORD_LENGTH} characters.</p>
        <div className="pf-fields sec-modal-fields">
          <PasswordField label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" />
          <PasswordField label="New password" value={next} onChange={setNext} autoComplete="new-password" />
          <PasswordField label="Confirm new password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
        </div>
        {error && <p className="pf-notice error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="ghost-button" onClick={onClose} disabled={submitting}>Cancel</button>
          <button type="submit" className="primary-button" disabled={submitting}>
            {submitting ? 'Updating…' : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  );
}