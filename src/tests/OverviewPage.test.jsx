import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import OverviewPage from '../pages/OverviewPage';
import { getEvents } from '../api/eventsApi';
import { getAllBoardStatuses } from '../api/boardStatusesApi';
import { getBudgetSummary } from '../api/budgetApi';
import { useTaskContext } from '../context/TaskContext';
import { getOverview } from '../api/overviewApi';

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { user_metadata: { name: 'Alex' } } }),
}));
jest.mock('../components/common/Avatar', () => ({ getDisplayName: () => 'Alex' }));
jest.mock('../components/tasks/TaskForm', () => ({ boardName }) => <p>Board · {boardName}</p>);
jest.mock('../api/subtasksApi', () => ({ createSubtask: jest.fn() }));
jest.mock('../api/boardStatusesApi', () => ({ getAllBoardStatuses: jest.fn().mockResolvedValue([]) }));
jest.mock('../context/TaskContext', () => ({ useTaskContext: jest.fn() }));
jest.mock('../api/eventsApi', () => ({
  getEvents: jest.fn(),
  createEvent: jest.fn(),
  updateEvent: jest.fn(),
  deleteEvent: jest.fn(),
  createReminder: jest.fn(),
}));
jest.mock('../api/budgetApi', () => ({ getBudgetSummary: jest.fn() }));
jest.mock('../api/overviewApi', () => ({ getOverview: jest.fn() }));
jest.mock('../api/tasksApi', () => ({
  TASK_FIELDS: { card: 'card', calendar: 'calendar', overview: 'overview' },
}));
jest.mock('../api/recurringApi', () => ({ syncRecurringRule: jest.fn() }));

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const greetingForNow = () => {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
};

function LocationDisplay() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

const context = {
  tasks: [
    { id: 'todo-1', title: 'Prepare report', due_date: today(), status_id: 1, priority: 'medium' },
    { id: 'todo-2', title: 'Review notes', due_date: today(), status_id: 2, priority: 'high' },
    { id: 'todo-3', title: 'Plan next week', due_date: '2999-01-01', status_id: 1 },
  ],
  calendarTasks: [
    { id: 'todo-1', title: 'Prepare report', due_date: today(), status_id: 1 },
    { id: 'todo-2', title: 'Review notes', due_date: today(), status_id: 2 },
  ],
  overdueTasks: [],
  statuses: [
    { id: 1, name: 'To do', is_completed: false },
    { id: 2, name: 'Done', is_completed: true },
  ],
  categories: [{ id: 3, name: 'Work' }],
  activeBoard: { id: 10, name: 'Personal board' },
  loading: false,
  loadTasks: jest.fn().mockResolvedValue(undefined),
  loadCalendarTasks: jest.fn().mockResolvedValue(undefined),
  createTask: jest.fn().mockResolvedValue({ id: 'new-task' }),
  setTaskStatus: jest.fn().mockResolvedValue(undefined),
};

beforeEach(() => {
  jest.clearAllMocks();
  context.loadTasks.mockResolvedValue(undefined);
  context.loadCalendarTasks.mockResolvedValue(undefined);
  context.createTask.mockResolvedValue({ id: 'new-task' });
  context.setTaskStatus.mockResolvedValue(undefined);
  useTaskContext.mockReturnValue(context);
  getEvents.mockResolvedValue([{
    id: 'event-1',
    title: 'Project sync',
    event_date: today(),
    start_time: '13:30:00',
    end_time: '14:30:00',
    location: 'Video call',
    category_id: 3,
    category_name: 'Work',
  }]);
  getBudgetSummary.mockResolvedValue({ income: 26500, expense: 10570, balance: 15930 });
  getAllBoardStatuses.mockResolvedValue([]);
  // The overview endpoint is not implemented on the test backend — the page
  // must fall back to the classic task loaders.
  getOverview.mockRejectedValue(new Error('overview unavailable'));
});

function renderOverview() {
  return render(
    <MemoryRouter initialEntries={['/overview']}>
      <OverviewPage />
      <LocationDisplay />
    </MemoryRouter>
  );
}

test('overview renders API-backed task, event and budget values', async () => {
  renderOverview();

  expect(await screen.findByRole('heading', { name: `${greetingForNow()}, Alex` })).toBeInTheDocument();
  expect(screen.getByText(/of 2 completed/)).toBeInTheDocument();
  expect(screen.getByText(/of 2 tasks completed/)).toBeInTheDocument();
  expect(screen.getByText('Prepare report')).toBeInTheDocument();
  expect(await screen.findByText('Project sync')).toBeInTheDocument();
  expect(await screen.findByText(/15[\s\u00a0]?930/)).toBeInTheDocument();
  expect(screen.getByText(/26[\s\u00a0]?500/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Complete Prepare report' }));
  await waitFor(() => expect(context.setTaskStatus).toHaveBeenCalledWith('todo-1', 'Done', 2));
});

test('quick add routes to the calendar with its create-event modal requested', async () => {
  renderOverview();
  await screen.findByRole('heading', { name: `${greetingForNow()}, Alex` });
  fireEvent.click(screen.getByRole('button', { name: /Quick Add/ }));
  fireEvent.click(screen.getByRole('button', { name: 'New Event' }));

  expect(screen.getByTestId('location')).toHaveTextContent('/planner?view=calendar&createEvent=1');
});

test('new task modal identifies the active board', async () => {
  renderOverview();
  fireEvent.click(screen.getByRole('button', { name: /Quick Add/ }));
  fireEvent.click(screen.getByRole('button', { name: 'New Task' }));

  expect(await screen.findByText('Board · Personal board')).toBeInTheDocument();
});

test('an empty board does not trigger background retries after loading succeeds', async () => {
  jest.useFakeTimers();
  const empty = { ...context, tasks: [], overdueTasks: [], calendarTasks: [] };
  useTaskContext.mockReturnValue(empty);
  const view = renderOverview();
  try {
    await act(async () => {});
    expect(context.loadTasks).toHaveBeenCalledTimes(1);
    expect(context.loadCalendarTasks).toHaveBeenCalledTimes(1);
    await act(async () => { jest.advanceTimersByTime(10000); });
    expect(context.loadTasks).toHaveBeenCalledTimes(1);
    expect(context.loadCalendarTasks).toHaveBeenCalledTimes(1);

    // A provider loading cycle must not restart automatic polling.
    useTaskContext.mockReturnValue({ ...empty, loading: true });
    view.rerender(<MemoryRouter><OverviewPage /></MemoryRouter>);
    useTaskContext.mockReturnValue({ ...empty, loading: false });
    view.rerender(<MemoryRouter><OverviewPage /></MemoryRouter>);
    await act(async () => { jest.advanceTimersByTime(10000); });
    expect(context.loadTasks).toHaveBeenCalledTimes(1);
    expect(context.loadCalendarTasks).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh summary' }));
    await act(async () => {});
    expect(context.loadTasks).toHaveBeenCalledTimes(2);
    expect(context.loadCalendarTasks).toHaveBeenCalledTimes(2);
  } finally {
    view.unmount();
    jest.useRealTimers();
  }
});

test.each(['resolve', 'reject'])('a late %s from the previous board cannot change the current overview', async (outcome) => {
  let resolveOld;
  let rejectOld;
  const oldRequest = new Promise((resolve, reject) => { resolveOld = resolve; rejectOld = reject; });
  getOverview.mockReturnValueOnce(oldRequest).mockResolvedValueOnce({
    today: [{ id: 'new-board-task', title: 'Current board task', due_date: today() }],
  });
  const view = renderOverview();
  await waitFor(() => expect(getOverview).toHaveBeenCalledWith({ board_id: 10 }));
  useTaskContext.mockReturnValue({ ...context, activeBoard: { id: 20, name: 'Other board' } });
  view.rerender(<MemoryRouter><OverviewPage /><LocationDisplay /></MemoryRouter>);
  expect(await screen.findByText('Current board task')).toBeInTheDocument();
  await act(async () => {
    if (outcome === 'resolve') resolveOld({
      today: [{ id: 'old-board-task', title: 'Previous board task', due_date: today() }],
    });
    else rejectOld(new Error('Previous board failed'));
  });
  expect(screen.getByText('Current board task')).toBeInTheDocument();
  expect(screen.queryByText('Previous board task')).not.toBeInTheDocument();
  expect(context.loadTasks).not.toHaveBeenCalled();
  expect(context.loadCalendarTasks).not.toHaveBeenCalled();
});
