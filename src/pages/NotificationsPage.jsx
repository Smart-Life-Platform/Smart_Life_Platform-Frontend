import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import NotificationItem from '../components/notifications/NotificationItem';
import { groupNotificationsByDay, metaFor } from '../components/notifications/notificationMeta';
import { useNotificationsContext } from '../context/NotificationsContext';
import '../styles/notifications.css';

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'read', label: 'Read' },
];

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { notifications, unreadCount, loading, markRead, markAllRead } = useNotificationsContext();
  const [tab, setTab] = useState('all');

  const filtered = useMemo(() => {
    if (tab === 'unread') return notifications.filter((item) => !item.is_read);
    if (tab === 'read') return notifications.filter((item) => item.is_read);
    return notifications;
  }, [notifications, tab]);

  const groups = useMemo(() => groupNotificationsByDay(filtered), [filtered]);

  async function handleOpen(item) {
    if (!item.is_read) await markRead(item.id);
    const path = metaFor(item.type).path;
    if (path && path !== '/notifications') navigate(path);
  }

  return (
    <section className="notifications-page workspace-page">
      <div className="notifications-page-inner">
        <header className="notifications-page-head">
          <div className="notifications-page-copy">
            <div className="notifications-page-title-row">
              <h1>Notifications</h1>
              {unreadCount > 0 && (
                <span className="notifications-count-pill">{unreadCount} unread</span>
              )}
            </div>
            <p>Updates from across your workspace.</p>
          </div>
          {unreadCount > 0 && (
            <button type="button" className="notifications-mark-all" onClick={markAllRead}>
              Mark all as read
            </button>
          )}
        </header>

        <div className="notifications-tabs" role="tablist" aria-label="Filter notifications">
          {TABS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={tab === entry.id}
              className={`notifications-tab${tab === entry.id ? ' active' : ''}`}
              onClick={() => setTab(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <div className="notifications-page-body">
          {loading && !notifications.length && (
            <p className="muted notifications-empty">Loading…</p>
          )}
          {!loading && !filtered.length && (
            <p className="muted notifications-empty">
              {tab === 'unread' ? 'No unread notifications.' : "You're all caught up."}
            </p>
          )}
          {groups.map((group) => (
            <section key={group.label} className="notifications-day-group">
              <h2>{group.label}</h2>
              <div className="notifications-day-list">
                {group.items.map((item) => (
                  <NotificationItem key={item.id} item={item} onOpen={handleOpen} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}
