const PRIORITY_LABELS = { low: 'Low priority', medium: 'Normal priority', high: 'High priority', critical: 'Critical priority' };
const REMINDER_LABELS = { at_time: 'At start time', '15m': '15 minutes before', '10m': '10 minutes before', '1h': '1 hour before', '1d': '1 day before' };

const formatDate = (value) => {
  if (!value) return 'No date';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
};

const formatTime = (value) => (value ? String(value).slice(0, 5) : 'All day');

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

export default function CalendarEventDetails({ task, statuses = [], categories = [], onClose, onEdit, onDelete }) {
  const statusId = task.status_id ?? task.status?.id ?? task.status;
  const status = statuses.find((item) => String(item.id) === String(statusId));
  const categoryId = task.category_id ?? task.category?.id ?? task.category;
  const category = categories.find((item) => String(item.id) === String(categoryId));
  const categoryName = category?.name || task.category_name || '';
  const priority = String(task.priority || 'medium').toLowerCase();
  const reminders = Array.isArray(task.reminders) && task.reminders.length
    ? task.reminders
    : task.reminder ? [task.reminder] : ['15m'];

  return (
    <aside className="calendar-event-details">
      <header>
        <p className="eyebrow">TASK DETAILS</p>
        <button type="button" className="close-button" aria-label="Close details" onClick={onClose}>Close</button>
      </header>

      <h2>{task.title}</h2>
      <p className="calendar-event-status">
        <span className="calendar-event-status-label">{status?.name || task.status_name || 'No status'}</span>
        {categoryName && <span className="calendar-event-category-label">{categoryName}</span>}
        <span className="calendar-event-priority-label">{PRIORITY_LABELS[priority] || priority}</span>
      </p>

      {task.description && <p className="calendar-event-description">{linkifyDescription(task.description)}</p>}

      <dl className="calendar-event-meta">
        <dt>Date</dt>
        <dd>{formatDate(task.due_date)}</dd>
        <dt>Time</dt>
        <dd>{formatTime(task.due_time)}</dd>
        {task.location && (
          <>
            <dt>Location</dt>
            <dd>{task.location}</dd>
          </>
        )}
        <dt>Reminder</dt>
        <dd>{reminders.map((reminder) => REMINDER_LABELS[reminder] || reminder).join(', ')}</dd>
      </dl>

      <div className="calendar-event-actions">
        <button type="button" className="primary-button" onClick={() => onEdit(task)}>
          Edit task
        </button>
        {onDelete && (
          <button type="button" className="danger-button" onClick={() => onDelete(task)}>Delete</button>
        )}
      </div>
    </aside>
  );
}
