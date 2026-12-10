const REMINDER_LABELS = { at_time: 'At start time', '15m': '15 minutes before', '10m': '10 minutes before', '1h': '1 hour before', '1d': '1 day before' };

const formatDate = (value) => {
  if (!value) return 'No date';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
};

const formatTime = (value) => (value ? String(value).slice(0, 5) : null);

const timeRange = (event) => {
  const start = formatTime(event.start_time);
  const end = formatTime(event.end_time);
  if (start && end) return `${start} – ${end}`;
  if (start) return `From ${start}`;
  if (end) return `Until ${end}`;
  return 'All day';
};

const linkifyDescription = (text) => {
  if (!text) return text;
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);
  return parts.map((part, index) => {
    if (part.match(urlRegex)) {
      return <a key={index} href={part} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-accent)', textDecoration: 'underline' }}>{part}</a>;
    }
    return part;
  });
};

export default function EventDetails({ event, categories = [], statuses = [], onClose, onEdit, onDelete }) {
  const categoryId = event.category_id ?? event.category?.id ?? event.category;
  const category = categories.find((item) => String(item.id) === String(categoryId));
  const categoryName = category?.name || event.category_name || event.category?.name || '';
  const statusId = event.status_id ?? event.status?.id ?? event.status;
  const status = statuses.find((item) => String(item.id) === String(statusId));
  const statusName = status?.name || event.status_name || (typeof event.status === 'string' ? event.status : 'Planned');
  const reminders = Array.isArray(event.reminders) && event.reminders.length
    ? event.reminders
    : event.reminder ? [event.reminder] : ['15m'];
  const reminderLabel = reminders.map((reminder) => REMINDER_LABELS[reminder] || reminder).join(', ');

  return (
    <aside className="calendar-event-details">
      <header>
        <p className="eyebrow">EVENT DETAILS</p>
        <button type="button" className="close-button" aria-label="Close details" onClick={onClose}>Close</button>
      </header>

      <h2>{event.title}</h2>
      <p className="calendar-event-status">
        <span className="calendar-event-status-label">{statusName}</span>
        {categoryName && <span className="calendar-event-category-label">{categoryName}</span>}
      </p>

      {event.description && <p className="calendar-event-description">{linkifyDescription(event.description)}</p>}

      <dl className="calendar-event-meta">
        <dt>Date</dt>
        <dd>
          {event.end_date && event.end_date !== event.event_date
            ? `${formatDate(event.event_date)} – ${formatDate(event.end_date)}`
            : formatDate(event.event_date)}
        </dd>
        <dt>Time</dt>
        <dd>{timeRange(event)}</dd>
        {event.location && (
          <>
            <dt>Location</dt>
            <dd>{event.location}</dd>
          </>
        )}
        <dt>Reminder</dt>
        <dd>{reminderLabel}</dd>
      </dl>

      <div className="calendar-event-actions">
        <button type="button" className="primary-button" onClick={() => onEdit(event)}>
          Edit event
        </button>
        {onDelete && (
          <button type="button" className="danger-button" onClick={() => onDelete(event)}>Delete</button>
        )}
      </div>
    </aside>
  );
}
