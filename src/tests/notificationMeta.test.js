import { groupNotificationsByDay, timeAgo } from '../components/notifications/notificationMeta';

test('timeAgo uses readable minute and hour labels', () => {
  const now = Date.now();
  jest.spyOn(Date, 'now').mockReturnValue(now);
  expect(timeAgo(new Date(now - 60_000).toISOString())).toBe('1 min ago');
  expect(timeAgo(new Date(now - 5 * 60_000).toISOString())).toBe('5 min ago');
  expect(timeAgo(new Date(now - 60 * 60_000).toISOString())).toBe('1 hour ago');
  expect(timeAgo(new Date(now - 3 * 60 * 60_000).toISOString())).toBe('3 hours ago');
  Date.now.mockRestore();
});

test('groupNotificationsByDay buckets into Today and Yesterday', () => {
  const today = new Date();
  today.setHours(10, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const groups = groupNotificationsByDay([
    { id: 1, created_at: today.toISOString() },
    { id: 2, created_at: yesterday.toISOString() },
  ]);
  expect(groups.map((group) => group.label)).toEqual(['Today', 'Yesterday']);
  expect(groups[0].items).toHaveLength(1);
  expect(groups[1].items).toHaveLength(1);
});

test('groupNotificationsByDay puts unread notifications before read ones within each day', () => {
  const today = new Date();
  today.setHours(10, 0, 0, 0);
  const groups = groupNotificationsByDay([
    { id: 'read-1', created_at: today.toISOString(), is_read: true },
    { id: 'unread-1', created_at: today.toISOString(), is_read: false },
    { id: 'read-2', created_at: today.toISOString(), is_read: true },
    { id: 'unread-2', created_at: today.toISOString(), is_read: false },
  ]);

  expect(groups[0].items.map((item) => item.id)).toEqual([
    'unread-1',
    'unread-2',
    'read-1',
    'read-2',
  ]);
});
