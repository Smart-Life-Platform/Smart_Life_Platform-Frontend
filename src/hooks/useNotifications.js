import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
  getNotifications,
  getUnreadCount,
  getUpcomingReminders,
  markNotificationRead,
} from '../api/eventsApi';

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
  const [notifications, setNotifications] = useState([]);
  const [upcomingReminders, setUpcomingReminders] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const [list, count] = await Promise.all([getNotifications(), getUnreadCount()]);
      if (id !== requestId.current) return;
      setNotifications(list);
      setUnreadCount(count);
    } catch {
      // The bell is non-critical: a failed refresh keeps the last known state.
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  const refreshReminders = useCallback(async () => {
    try {
      setUpcomingReminders(await getUpcomingReminders());
    } catch {
      // Reminders are informational only.
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !userId) {
      setNotifications([]);
      setUpcomingReminders([]);
      setUnreadCount(0);
      return undefined;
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
          // Show an in-app update immediately, then pull canonical state.
          refresh();
          refreshReminders();
        }
      )
      .subscribe();

    const handleReconnect = () => {
      refresh();
      refreshReminders();
    };
    window.addEventListener('online', handleReconnect);
    document.addEventListener('visibilitychange', handleReconnect);

    return () => {
      window.removeEventListener('online', handleReconnect);
      document.removeEventListener('visibilitychange', handleReconnect);
      supabase.removeChannel(channel).catch(() => {});
    };
  }, [isAuthenticated, userId, refresh, refreshReminders]);

  const markRead = useCallback(async (id) => {
    try {
      const updated = await markNotificationRead(id);
      setNotifications((current) =>
        current.map((item) => (String(item.id) === String(id) ? { ...item, ...updated, is_read: true } : item))
      );
      setUnreadCount((current) => Math.max(0, current - 1));
    } catch {
      // Leave state untouched; the next refresh reconciles with the server.
    }
  }, []);

  const markAllRead = useCallback(async () => {
    const unread = notifications.filter((item) => !item.is_read);
    await Promise.allSettled(unread.map((item) => markRead(item.id)));
  }, [notifications, markRead]);

  return { notifications, upcomingReminders, unreadCount, loading, refresh, markRead, markAllRead };
}
