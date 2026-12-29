import { metaFor, timeAgo } from './notificationMeta';

/**
 * Shared row used by the bell dropdown and the full notifications page.
 * Clicking marks unread items read and optionally navigates via `onOpen`.
 */
export default function NotificationItem({ item, onOpen, compact = false }) {
  const meta = metaFor(item.type);
  const Icon = meta.icon;
  const unread = !item.is_read;

  return (
    <button
      type="button"
      className={`notification-item${unread ? ' unread' : ''}${compact ? ' compact' : ''}`}
      onClick={() => onOpen?.(item)}
    >
      <span className="notification-item-icon" aria-hidden="true">
        <Icon size={compact ? 16 : 18} />
      </span>
      <span className="notification-item-body">
        <strong>{item.title || meta.label}</strong>
        {item.message && <span>{item.message}</span>}
        <small>
          {meta.label} · {timeAgo(item.created_at || item.notify_at)}
        </small>
      </span>
      {unread && <i className="notification-unread-dot" aria-label="Unread" />}
    </button>
  );
}
