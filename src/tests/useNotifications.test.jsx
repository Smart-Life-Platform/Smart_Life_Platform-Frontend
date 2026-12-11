import { act, renderHook, waitFor } from '@testing-library/react';
import useNotifications from '../hooks/useNotifications';
import { getNotifications, getUnreadCount, getUpcomingReminders, markNotificationRead } from '../api/eventsApi';
import { supabase } from '../lib/supabase';

const mockAuth = { user: { id: 'owner' }, isAuthenticated: true };
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../api/eventsApi', () => ({
  getNotifications: jest.fn(), getUnreadCount: jest.fn(),
  getUpcomingReminders: jest.fn(), markNotificationRead: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ supabase: { channel: jest.fn(), removeChannel: jest.fn() } }));
const deferred = () => {
  let resolve;
  const promise = new Promise(finish => { resolve = finish; });
  return { promise, resolve };
};
beforeEach(() => {
  jest.resetAllMocks();
  Object.assign(mockAuth, { user: { id: 'owner' }, isAuthenticated: true });
  const channel = { on: jest.fn().mockReturnThis(), subscribe: jest.fn().mockReturnThis() };
  supabase.channel.mockReturnValue(channel);
  supabase.removeChannel.mockResolvedValue();
  getNotifications.mockResolvedValue([{ id: 1, is_read: false }, { id: 2, is_read: false }]);
  getUnreadCount.mockResolvedValue(2);
  getUpcomingReminders.mockResolvedValue([]);
});

test('responses from before sign-out cannot repopulate notifications or reminders', async () => {
  const list = deferred();
  const reminders = deferred();
  getNotifications.mockReturnValue(list.promise);
  getUpcomingReminders.mockReturnValue(reminders.promise);
  const { result, rerender } = renderHook(useNotifications);
  Object.assign(mockAuth, { isAuthenticated: false, user: null });
  rerender();
  await act(async () => {
    list.resolve([{ id: 'private-old' }]);
    reminders.resolve([{ id: 'private-reminder' }]);
  });
  expect(result.current.notifications).toEqual([]);
  expect(result.current.upcomingReminders).toEqual([]);
  expect(result.current.unreadCount).toBe(0);
  expect(result.current.loading).toBe(false);
});

test('the previous account cannot overwrite the new account', async () => {
  const old = deferred();
  const oldReminders = deferred();
  getNotifications.mockReturnValueOnce(old.promise).mockResolvedValueOnce([{ id: 'new' }]);
  getUnreadCount.mockResolvedValueOnce(7).mockResolvedValueOnce(1);
  getUpcomingReminders.mockReturnValueOnce(oldReminders.promise).mockResolvedValueOnce([{ id: 'new-reminder' }]);
  const { result, rerender } = renderHook(useNotifications);
  mockAuth.user = { id: 'new-owner' };
  rerender();
  await waitFor(() => expect(result.current.notifications).toEqual([{ id: 'new' }]));
  await act(async () => { old.resolve([{ id: 'old' }]); oldReminders.resolve([{ id: 'old-reminder' }]); });
  expect(result.current.notifications).toEqual([{ id: 'new' }]);
  expect(result.current.upcomingReminders).toEqual([{ id: 'new-reminder' }]);
  expect(result.current.unreadCount).toBe(1);
});

test('duplicate mark-read calls share one write and decrement only once', async () => {
  const pending = deferred();
  markNotificationRead.mockReturnValue(pending.promise);
  const { result } = renderHook(useNotifications);
  await waitFor(() => expect(result.current.unreadCount).toBe(2));
  let first;
  let second;
  act(() => { first = result.current.markRead(1); second = result.current.markRead('1'); });
  expect(markNotificationRead).toHaveBeenCalledTimes(1);
  await act(async () => { pending.resolve({ is_read: true }); await Promise.all([first, second]); });
  expect(result.current.unreadCount).toBe(1);
  await act(async () => { await result.current.markRead(1); });
  expect(markNotificationRead).toHaveBeenCalledTimes(1);
});

test('a pending mark-read from the old account does not change the new unread count', async () => {
  const pending = deferred();
  markNotificationRead.mockReturnValue(pending.promise);
  const { result, rerender } = renderHook(useNotifications);
  await waitFor(() => expect(result.current.unreadCount).toBe(2));
  let request;
  act(() => { request = result.current.markRead(1); });
  mockAuth.user = { id: 'new-owner' };
  rerender();
  await waitFor(() => expect(result.current.unreadCount).toBe(2));
  await act(async () => { pending.resolve({ is_read: true }); await request; });
  expect(result.current.unreadCount).toBe(2);
});

test('hidden-page events make no requests and returning to the page refreshes', async () => {
  renderHook(useNotifications);
  await waitFor(() => expect(getNotifications).toHaveBeenCalledTimes(1));
  const visibility = jest.spyOn(document, 'visibilityState', 'get');
  try {
    visibility.mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(getNotifications).toHaveBeenCalledTimes(1);
    visibility.mockReturnValue('visible');
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(getNotifications).toHaveBeenCalledTimes(2);
});

test('future notifications are excluded while due and immediate activity notifications remain visible', async () => {
    getNotifications.mockResolvedValue([
      { id: 'due', notify_at: new Date(Date.now() - 1000).toISOString() },
      { id: 'future', notify_at: new Date(Date.now() + 86400000).toISOString() },
      { id: 'activity' },
    ]);
    const { result } = renderHook(useNotifications);

    await waitFor(() => expect(result.current.notifications).toHaveLength(2));
    expect(result.current.notifications.map(({ id }) => id)).toEqual(['due', 'activity']);
  } finally {
    visibility.mockRestore();
  }
});

test('an older reminders response cannot replace reminders loaded after reconnect', async () => {
  const old = deferred();
  getUpcomingReminders.mockReturnValueOnce(old.promise).mockResolvedValueOnce([{ id: 'latest' }]);
  const { result } = renderHook(useNotifications);
  await act(async () => { window.dispatchEvent(new Event('online')); });
  expect(result.current.upcomingReminders).toEqual([{ id: 'latest' }]);
  await act(async () => { old.resolve([{ id: 'stale' }]); });
  expect(result.current.upcomingReminders).toEqual([{ id: 'latest' }]);
});

test('a failed mark-read keeps the badge and permits retry', async () => {
  markNotificationRead.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ is_read: true });
  const { result } = renderHook(useNotifications);
  await waitFor(() => expect(result.current.unreadCount).toBe(2));
  await act(async () => { await result.current.markRead(1); });
  expect(result.current.unreadCount).toBe(2);
  await act(async () => { await result.current.markRead(1); });
  expect(result.current.unreadCount).toBe(1);
  expect(markNotificationRead).toHaveBeenCalledTimes(2);
});
