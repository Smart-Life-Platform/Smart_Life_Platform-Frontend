import { UilCalendarAlt, UilClock, UilEditAlt, UilTimes, UilTagAlt, UilMapMarkerAlt } from '@iconscout/react-unicons';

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

export default function EventDetails({ event, categories = [], onClose, onEdit, onDelete }) {
  const category = categories.find((item) => String(item.id) === String(event.category_id));

  return (
    <aside className="calendar-event-details">
      <header>
        <p className="eyebrow">EVENT DETAILS</p>
        <button type="button" className="close-button" aria-label="Close details" onClick={onClose}><UilTimes size="18" /></button>
      </header>

      <h2>{event.title}</h2>
      {category && (
        <p className="calendar-event-status">
          <i className="status-dot" style={{ background: category.color || 'var(--color-secondary)' }} />
          {category.name}
        </p>
      )}

      {event.description && <p className="calendar-event-description">{linkifyDescription(event.description)}</p>}

      <dl className="calendar-event-meta">
        <dt><UilCalendarAlt size="14" /> Date</dt>
        <dd>{formatDate(event.event_date)}</dd>
        <dt><UilClock size="14" /> Time</dt>
        <dd>{timeRange(event)}</dd>
        {event.location && (
          <>
            <dt><UilMapMarkerAlt size="14" /> Location</dt>
            <dd>{event.location}</dd>
          </>
        )}
        {category && (
          <>
            <dt><UilTagAlt size="14" /> Category</dt>
            <dd>{category.name}</dd>
          </>
        )}
      </dl>

      <div className="calendar-event-actions">
        <button type="button" className="primary-button" onClick={() => onEdit(event)}>
          <UilEditAlt size="15" /> Edit event
        </button>
        {onDelete && (
          <button type="button" className="danger-button" onClick={() => onDelete(event)}>Delete</button>
        )}
      </div>
    </aside>
  );
}
