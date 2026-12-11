import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
  getNotifications,
  getUnreadCount,
  getUpcomingReminders,
  markNotificationRead,
} from '../api/eventsApi';

export function dueNotifications(list, now = Date.now()) {
  return list.filter((item) => {
    if (!item.notify_at) return true;
    const notifyAt = Date.parse(item.notify_at);
    return Number.isNaN(notifyAt) || notifyAt <= now;
  });
}

/**
 * Loads the user's notifications and keeps them fresh:
 *  - Supabase Realtime INSERTs on `public.notifications` give instant updates;
 *    the API list/count stay canonical, so every realtime event triggers a reload.
 *  - `online` / `visibilitychange` cover reconnects and app resumes, and
 *    `upcoming-reminders` is re-fetched as a fallback when Realtime is unavailable.
 */
export default function useNotifications() {
  const { user, isAuthenticated } = useAuth();
  const userId = user?.id ? String(user.id) : null;
  const ownerKey = isAuthenticated ? userId : null;
  const scope = useRef({ key: ownerKey, reads: new Map(), completedReads: new Set() });
  if (scope.current.key !== ownerKey) {
    scope.current = { key: ownerKey, reads: new Map(), completedReads: new Set() };
  }
  const [notifications, setNotifications] = useState([]);
  const [upcomingReminders, setUpcomingReminders] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);
  const reminderRequestId = useRef(0);

  const refresh = useCallback(async () => {
    const owner = scope.current;
    if (!ownerKey || owner.key !== ownerKey) return;
    const id = ++requestId.current;
    setLoading(true);
    try {
      const [list, count] = await Promise.all([getNotifications(), getUnreadCount()]);
      if (owner !== scope.current || id !== requestId.current) return;
      setNotifications(dueNotifications(list));
      setUnreadCount(count);
    } catch {
      // The bell is non-critical: a failed refresh keeps the last known state.
    } finally {
      if (owner === scope.current && id === requestId.current) setLoading(false);
    }
  }, [ownerKey]);

  const refreshReminders = useCallback(async () => {
    const owner = scope.current;
    if (!ownerKey || owner.key !== ownerKey) return;
    const id = ++reminderRequestId.current;
    try {
      const reminders = await getUpcomingReminders();
      if (owner === scope.current && id === reminderRequestId.current) setUpcomingReminders(reminders);
    } catch {
      // Reminders are informational only.
    }
  }, [ownerKey]);

  useEffect(() => {
    const owner = scope.current;
    const invalidate = () => {
      if (scope.current === owner) scope.current = { key: ownerKey, reads: new Map(), completedReads: new Set() };
      requestId.current += 1;
      reminderRequestId.current += 1;
    };
    setNotifications([]);
    setUpcomingReminders([]);
    setUnreadCount(0);
    setLoading(false);
    if (!isAuthenticated || !userId) {
      return invalidate;
    }

    refresh();
    refreshReminders();

    const channel = supabase
      .channel(`notifications-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          if (scope.current !== owner) return;
          // Show an in-app update immediately, then pull canonical state.
          refresh();
          refreshReminders();
        }
      )
      .subscribe();

    const handleReconnect = () => {
      if (scope.current !== owner || document.visibilityState === 'hidden') return;
      refresh();
      refreshReminders();
    };
    window.addEventListener('online', handleReconnect);
    document.addEventListener('visibilitychange', handleReconnect);

    return () => {
      invalidate();
      window.removeEventListener('online', handleReconnect);
      document.removeEventListener('visibilitychange', handleReconnect);
      supabase.removeChannel(channel).catch(() => {});
    };
  }, [isAuthenticated, userId, ownerKey, refresh, refreshReminders]);

  const markRead = useCallback((id) => {
    const owner = scope.current;
    const key = String(id);
    if (!ownerKey || owner.key !== ownerKey || owner.completedReads.has(key)
      || notifications.find((item) => String(item.id) === key)?.is_read) return Promise.resolve();
    if (owner.reads.has(key)) return owner.reads.get(key);
    const request = (async () => {
      try {
        const updated = await markNotificationRead(id);
        if (scope.current !== owner) return;
        owner.completedReads.add(key);
        setNotifications((current) =>
          current.map((item) => (String(item.id) === key ? { ...item, ...updated, is_read: true } : item))
        );
        setUnreadCount((current) => Math.max(0, current - 1));
      } catch {
        // Leave state untouched; a failed read can be retried.
      } finally {
        owner.reads.delete(key);
      }
    })();
    owner.reads.set(key, request);
    return request;
  }, [ownerKey, notifications]);

  const markAllRead = useCallback(async () => {
    const owner = scope.current;
    const unread = notifications.filter((item) => !item.is_read);
    await Promise.allSettled(unread.map((item) => markRead(item.id)));
    // Canonical unread count after batch mark-read (EVENT+NOTIFY_front.md).
    try {
      const count = await getUnreadCount();
      if (scope.current === owner) setUnreadCount(count);
    } catch {
      // Keep the optimistic count if the refresh fails.
    }
  }, [notifications, markRead]);

  return { notifications, upcomingReminders, unreadCount, loading, refresh, markRead, markAllRead };
}
