import { useRef, useState } from 'react';
import { UilTimes } from '@iconscout/react-unicons';
import Dropdown from '../common/Dropdown';
import MultiSelect from '../common/MultiSelect';
import DateField from '../common/DateField';

const REMINDERS = [
  { value: 'at_time', label: 'At start time' },
  { value: '15m', label: '15 minutes before' },
  { value: '10m', label: '10 minutes before' },
  { value: '1h', label: '1 hour before' },
  { value: '1d', label: '1 day before' },
];

const toTimeInput = (value) => (value ? String(value).slice(0, 5) : '');

/**
 * Create/edit dialog for personal calendar events (`/api/events/`). Events are
 * not board tasks: they have a date, optional start/end times, a location and an
 * optional category. The reminder choice is turned into a scheduled notification
 * by the parent after the event is saved.
 */
export default function EventForm({ date, event, categories = [], onClose, onSubmit, clickTime = null }) {
  const isEditing = Boolean(event?.id);
  const [form, setForm] = useState({
    title: event?.title || '',
    description: event?.description || '',
    location: event?.location || '',
    event_date: event?.event_date || date || '',
    end_date: event?.end_date || '',
    start_time: toTimeInput(event?.start_time) || '',
    end_time: clickTime || toTimeInput(event?.end_time) || '',
    category_id: event?.category_id ?? '',
    reminders: Array.isArray(event?.reminders) ? event.reminders : ['15m'],
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submissionPending = useRef(false);

  function setField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(submitEvent) {
    submitEvent.preventDefault();
    if (submissionPending.current) return;
    setError('');
    if (!form.title.trim()) {
      setError('Enter an event title.');
      return;
    }
    if (!form.event_date) {
      setError('Choose an event date.');
      return;
    }
    if (form.end_date && form.end_date < form.event_date) {
      setError('End date must be on or after start date.');
      return;
    }
    if ((!form.end_date || form.end_date === form.event_date) && form.start_time && form.end_time && form.start_time >= form.end_time) {
      setError('End time must be after start time.');
      return;
    }

    submissionPending.current = true;
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        title: form.title.trim(),
        category_id: form.category_id === '' ? null : form.category_id,
      };
      if (!payload.end_date || payload.end_date === payload.event_date) {
        delete payload.end_date;
      }
      await onSubmit(payload);
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      submissionPending.current = false;
      setSubmitting(false);
    }
  }

  const categoryOptions = [
    { value: '', label: 'No category' },
    ...categories.map((category) => ({ value: category.id, label: category.name })),
  ];

  return (
    <div className="modal-backdrop" onMouseDown={(submitEvent) => submitEvent.target === submitEvent.currentTarget && onClose()}>
      <form className="task-modal task-dialog event-dialog" onSubmit={submit}>
        <header className="task-dialog-head">
          <div>
            <h2>{isEditing ? 'Edit event' : 'Create new event'}</h2>
            <p>Personal calendar entry — visible only to you.</p>
          </div>
          <button type="button" className="close-button" aria-label="Close" onClick={onClose}><UilTimes size="18" /></button>
        </header>

        <label className="field">
          Event title
          <input autoFocus value={form.title} onChange={(event) => setField('title', event.target.value)} placeholder="Event title" />
        </label>

        <label className="field">
          Description
          <textarea rows="3" value={form.description} onChange={(event) => setField('description', event.target.value)} placeholder="Add a description" />
        </label>

        <div className="field-grid">
          <div className="field">
            <span className="field-label">Date</span>
            <DateField value={form.event_date} onChange={(value) => setField('event_date', value)} />
          </div>
          <div className="field">
            <span className="field-label">End date <span className="field-hint">(optional)</span></span>
            <DateField value={form.end_date} onChange={(value) => setField('end_date', value)} placeholder="Same day" />
          </div>
          <div className="field">
            <span className="field-label">Location</span>
            <input value={form.location} onChange={(event) => setField('location', event.target.value)} placeholder="Add a location" />
          </div>

          <div className="field">
            <span className="field-label">Start time <span className="field-hint">(optional)</span></span>
            <input className="time-input" type="time" value={form.start_time} onChange={(event) => setField('start_time', event.target.value)} aria-label="Start time" />
          </div>
          <div className="field">
            <span className="field-label">End time <span className="field-hint">(optional)</span></span>
            <input className="time-input" type="time" value={form.end_time} onChange={(event) => setField('end_time', event.target.value)} aria-label="End time" />
          </div>

          <div className="field">
            <span className="field-label">Category</span>
            <Dropdown value={form.category_id} options={categoryOptions} onChange={(value) => setField('category_id', value)} ariaLabel="Category" />
          </div>
          <div className="field">
            <span className="field-label">Reminders <span className="field-hint">(optional)</span></span>
            <MultiSelect value={form.reminders} options={REMINDERS} onChange={(value) => setField('reminders', value)} ariaLabel="Reminders" placeholder="Add reminders" />
          </div>
        </div>

        {error && <p className="form-error">{error}</p>}

        <footer className="task-dialog-foot">
          <div className="task-dialog-actions">
            <button type="button" className="ghost-button" onClick={onClose}>Cancel</button>
            <button type="submit" className="primary-button" disabled={submitting}>
              {submitting ? 'Saving…' : isEditing ? 'Save changes' : 'Create event'}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
