import { useEffect, useRef, useState } from 'react';
import { UilBell, UilCheckCircle, UilComment, UilEnvelope, UilCheckSquare, UilClock, UilUserPlus, UilExclamationCircle } from '@iconscout/react-unicons';
import useNotifications from '../../hooks/useNotifications';

const TYPE_META = {
  task_reminder: { icon: UilClock, label: 'Reminder' },
  event_reminder: { icon: UilClock, label: 'Reminder' },
  task_assigned: { icon: UilUserPlus, label: 'Assignment' },
  task_completed: { icon: UilCheckCircle, label: 'Completed' },
  task_overdue: { icon: UilExclamationCircle, label: 'Overdue' },
  comment_added: { icon: UilComment, label: 'Comment' },
  board_invitation: { icon: UilEnvelope, label: 'Invitation' },
};

function timeAgo(value) {
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '';
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(value).toLocaleDateString();
}

export default function NotificationBell() {
  const { notifications, unreadCount, loading, markRead, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function handlePointerDown(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div className="notification-bell" ref={rootRef}>
      <button
        type="button"
        className="icon-button notification-bell-button"
        aria-label={unreadCount ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <UilBell size="15" />
        {unreadCount > 0 && <b className="notification-badge">{unreadCount > 99 ? '99+' : unreadCount}</b>}
      </button>

      {open && (
        <div className="notification-panel" role="menu" aria-label="Notifications">
          <header className="notification-panel-head">
            <strong>Notifications</strong>
            {unreadCount > 0 && (
              <button type="button" className="ghost-link" onClick={markAllRead}>
                <UilCheckSquare size="13" /> Mark all read
              </button>
            )}
          </header>

          <div className="notification-list">
            {loading && !notifications.length && <p className="muted notification-empty">Loading…</p>}
            {!loading && !notifications.length && (
              <p className="muted notification-empty">You&apos;re all caught up.</p>
            )}
            {notifications.map((item) => {
              const meta = TYPE_META[item.type] || { icon: UilBell, label: 'Notification' };
              const Icon = meta.icon;
              return (
                <button
                  type="button"
                  key={item.id}
                  className={`notification-item${item.is_read ? '' : ' unread'}`}
                  onClick={() => { if (!item.is_read) markRead(item.id); }}
                >
                  <span className="notification-item-icon" aria-hidden="true"><Icon size="15" /></span>
                  <span className="notification-item-body">
                    <strong>{item.title || meta.label}</strong>
                    {item.message && <span>{item.message}</span>}
                    <small>{meta.label} · {timeAgo(item.created_at || item.notify_at)}</small>
                  </span>
                  {!item.is_read && <i className="notification-unread-dot" aria-label="Unread" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
