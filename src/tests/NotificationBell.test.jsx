import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NotificationBell from '../components/layout/NotificationBell';
import { useNotificationsContext } from '../context/NotificationsContext';

jest.mock('../context/NotificationsContext', () => ({
  useNotificationsContext: jest.fn(),
}));

test('shows up to five notifications with unread items first, including read items', () => {
  useNotificationsContext.mockReturnValue({
    notifications: [
      { id: 'read-1', title: 'Read one', is_read: true, type: 'task_reminder' },
      { id: 'unread-1', title: 'Unread one', is_read: false, type: 'task_reminder' },
      { id: 'read-2', title: 'Read two', is_read: true, type: 'task_reminder' },
      { id: 'unread-2', title: 'Unread two', is_read: false, type: 'task_reminder' },
      { id: 'read-3', title: 'Read three', is_read: true, type: 'task_reminder' },
      { id: 'read-4', title: 'Read four', is_read: true, type: 'task_reminder' },
    ],
    unreadCount: 2,
    loading: false,
    markRead: jest.fn(),
    markAllRead: jest.fn(),
  });

  render(
    <MemoryRouter>
      <NotificationBell />
    </MemoryRouter>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Notifications (2 unread)' }));

  const rows = document.querySelectorAll('.notification-list .notification-item');
  expect(Array.from(rows, (row) => row.querySelector('strong').textContent)).toEqual([
    'Unread one',
    'Unread two',
    'Read one',
    'Read two',
    'Read three',
  ]);
});
