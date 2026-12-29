import { render, screen, waitFor } from '@testing-library/react';
import { apiClient } from '../api/apiClient';

jest.mock('../api/apiClient', () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn().mockResolvedValue({ data: {} }),
    patch: jest.fn().mockResolvedValue({ data: {} }),
    put: jest.fn().mockResolvedValue({ data: {} }),
    delete: jest.fn().mockResolvedValue({ data: {} }),
  },
}));

import TaskForm from '../components/tasks/TaskForm';

const RULE = {
  id: 3,
  task_id: 3,
  recurrence_type: 'weekly',
  interval_value: 1,
  weekdays: [1, 2, 3, 4, 5],
  start_date: '2026-11-04',
  end_date: null,
  next_run: '2026-12-28T14:30:00+00:00',
  is_active: true,
};

const baseProps = {
  date: '2026-12-26',
  statuses: [{ id: 1, name: 'Todo' }],
  categories: [],
  onClose: jest.fn(),
  onSubmit: jest.fn(),
};

test('prefills repeat settings in edit mode', async () => {
  apiClient.get.mockImplementation((url) => {
    if (url.includes('recurring-rules')) return Promise.resolve({ data: [RULE] });
    return Promise.resolve({ data: [] });
  });

  render(<TaskForm {...baseProps} task={{ id: 3, title: 'Recurring task', status_id: 1 }} />);

  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Disable repeat' })).toHaveClass('repeat-toggle-on');
  });
});

test('prefills repeat settings for a recurring occurrence via recurrence_rule_id', async () => {
  apiClient.get.mockImplementation((url) => {
    if (url === '/tasks/recurring-rules/3/') return Promise.resolve({ data: RULE });
    if (url.includes('recurring-rules')) return Promise.resolve({ data: [] });
    return Promise.resolve({ data: [] });
  });

  render(
    <TaskForm
      {...baseProps}
      task={{ id: 30, title: 'Occurrence', status_id: 1, recurrence_rule_id: 3, recurrence_date: '2026-12-28' }}
    />
  );

  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Disable repeat' })).toHaveClass('repeat-toggle-on');
  });
});
