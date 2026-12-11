import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UilArrowRight, UilBell } from '@iconscout/react-unicons';
import NotificationItem from '../notifications/NotificationItem';
import { metaFor } from '../notifications/notificationMeta';
import { useNotificationsContext } from '../../context/NotificationsContext';

const PREVIEW_LIMIT = 5;

export default function NotificationBell() {
  const { notifications, unreadCount, loading, markRead, markAllRead } = useNotificationsContext();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const navigate = useNavigate();
  const preview = useMemo(
    () => [...notifications]
      .sort((first, second) => Number(Boolean(first.is_read)) - Number(Boolean(second.is_read)))
      .slice(0, PREVIEW_LIMIT),
    [notifications]
  );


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

  async function handleOpen(item) {
    if (!item.is_read) await markRead(item.id);
    setOpen(false);
    const path = metaFor(item.type).path;
    if (path) navigate(path);
  }

  return (
    <div className="notification-bell" ref={rootRef}>
      <button
        type="button"
        className={`icon-button notification-bell-button${unreadCount > 0 ? ' has-unread' : ''}`}
        aria-label={unreadCount ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <UilBell size="15" />
        {unreadCount > 0 && <i className="notification-bell-dot" aria-hidden="true" />}
      </button>

      {open && (
        <div className="notification-panel" role="menu" aria-label="Notifications">
          <header className="notification-panel-head">
            <div className="notification-panel-title">
              <strong>Notifications</strong>
              {unreadCount > 0 && (
                <span className="notifications-count-pill">{unreadCount} new</span>
              )}
            </div>
            {unreadCount > 0 && (
              <button type="button" className="notification-mark-all" onClick={markAllRead}>
                Mark all as read
              </button>
            )}
          </header>

          <div className="notification-list">
            {loading && !notifications.length && (
              <p className="muted notification-empty">Loading…</p>
            )}
            {!loading && !preview.length && (
              <p className="muted notification-empty">You&apos;re all caught up.</p>
            )}
            {preview.map((item) => (
              <NotificationItem key={item.id} item={item} onOpen={handleOpen} compact />
            ))}
          </div>

          <footer className="notification-panel-foot">
            <Link
              to="/notifications"
              className="notification-view-all"
              onClick={() => setOpen(false)}
            >
              View all notifications
              <UilArrowRight size="14" />
            </Link>
          </footer>
        </div>
      )}
    </div>
  );
}
