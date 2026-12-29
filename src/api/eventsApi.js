import { apiClient } from './apiClient';

/**
 * Events and notifications (`/api/events/`).
 *
 * Events are personal records — they do not belong to a board. Notifications are
 * scoped to the authenticated user; the API never accepts a recipient.
 * See backend EVENT+NOTIFY_front.md for the contract.
 */

const listOf = (data) => (Array.isArray(data) ? data : data?.results || []);

export const getEvents = async () => listOf((await apiClient.get('/events/')).data);

export const createEvent = async (payload) =>
  (await apiClient.post('/events/', payload)).data;

export const updateEvent = async (id, payload) =>
  (await apiClient.patch(`/events/${id}/`, payload)).data;

export const deleteEvent = async (id) => {
  await apiClient.delete(`/events/${id}/`);
};

export const getNotifications = async () =>
  listOf((await apiClient.get('/events/notifications/')).data);

export const getUnreadCount = async () =>
  (await apiClient.get('/events/notifications/unread-count/')).data?.unread_count ?? 0;

export const markNotificationRead = async (id) =>
  (await apiClient.patch(`/events/notifications/${id}/read/`)).data;

export const getUpcomingReminders = async () =>
  listOf((await apiClient.get('/events/notifications/upcoming-reminders/')).data);

/**
 * Schedules a task/event reminder. `notifyAt` must be a future ISO 8601 datetime;
 * the backend rejects past times, so callers should only send computable future
 * times and tolerate a 400 for edge cases (e.g. editing a past event).
 */
export const createReminder = async ({ type, taskId, eventId, notifyAt, title, message }) => {
  const payload = { type, notify_at: notifyAt };
  if (type === 'task_reminder') payload.task_id = taskId;
  else payload.event_id = eventId;
  if (title) payload.title = title;
  if (message) payload.message = message;
  return (await apiClient.post('/events/notifications/reminders/', payload)).data;
};
