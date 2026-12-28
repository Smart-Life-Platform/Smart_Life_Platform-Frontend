import { act, renderHook } from '@testing-library/react';
import { TaskProvider, useTaskContext } from '../context/TaskContext';
import { createTask, getTasksByDay, getTasks, getOverdueTasks } from '../api/tasksApi';
import { getBoards, getBoardMembers } from '../api/boardsApi';
import { getAllBoardStatuses, invalidateBoardStatuses, saveBoardStatusesOrder, updateBoardStatus } from '../api/boardStatusesApi';
import { getCategories } from '../api/categoriesApi';
import { getPriorities } from '../api/prioritiesApi';
import { getOverview } from '../api/overviewApi';

jest.mock('../api/tasksApi', () => ({
  createTask: jest.fn(), getTasksByDay: jest.fn(), getTasks: jest.fn(),
  getOverdueTasks: jest.fn(),
  TASK_FIELDS: { card: 'card', calendar: 'calendar', overview: 'overview' },
}));
jest.mock('../api/categoriesApi', () => ({ getCategories: jest.fn() }));
jest.mock('../api/statusesApi', () => ({ getStatuses: jest.fn() }));
jest.mock('../api/boardsApi', () => ({ getBoards: jest.fn(), getBoardMembers: jest.fn() }));
jest.mock('../api/boardStatusesApi', () => ({
  getAllBoardStatuses: jest.fn(),
  createBoardStatus: jest.fn(),
  updateBoardStatus: jest.fn(),
  saveBoardStatusesOrder: jest.fn(),
  invalidateBoardStatuses: jest.fn(),
}));
jest.mock('../api/prioritiesApi', () => ({ getPriorities: jest.fn() }));
jest.mock('../api/overviewApi', () => ({ getOverview: jest.fn() }));

beforeEach(() => {
  jest.resetAllMocks();
  getOverdueTasks.mockResolvedValue([]);
  getBoardMembers.mockResolvedValue([]);
});

test('a slow calendar response cannot replace the latest selected day', async () => {
  let finishOldRequest;
  getTasksByDay.mockImplementationOnce(() => new Promise((resolve) => { finishOldRequest = resolve; }))
    .mockResolvedValueOnce([{ id: 2 }]);
  const { result } = renderHook(useTaskContext, { wrapper: TaskProvider });
  let oldRequest;
  act(() => { oldRequest = result.current.loadCalendarTasks('day', '2026-10-30'); });
  await act(async () => { await result.current.loadCalendarTasks('day', '2026-10-31'); });
  await act(async () => { finishOldRequest([{ id: 1 }]); await oldRequest; });
  expect(result.current.calendarTasks).toEqual([{ id: 2 }]);
});

test('a slow search cannot overwrite results from a newer search', async () => {
  let finishOldRequest;
  getTasks.mockImplementationOnce(() => new Promise((resolve) => { finishOldRequest = resolve; }))
    .mockResolvedValueOnce([{ id: 2 }]);
  const { result } = renderHook(useTaskContext, { wrapper: TaskProvider });
  let oldRequest;
  act(() => { oldRequest = result.current.loadTasks({ search: 'old' }); });
  await act(async () => { await result.current.loadTasks({ search: 'new' }); });
  await act(async () => { finishOldRequest([{ id: 1 }]); await oldRequest; });
  expect(result.current.tasks).toEqual([{ id: 2 }]);
  expect(result.current.loading).toBe(false);
});

test('overview uses the dedicated endpoint and returns tasks from all boards', async () => {
  getOverview.mockResolvedValue({
    today: [{ id: 1, board_id: 10 }, { id: 2, board_id: 20 }],
    upcoming: [{ id: 3, board_id: 10 }],
    overdue: [{ id: 4, board_id: 20 }],
    week: { start: '2026-12-21', end: '2026-12-27', tasks: [{ id: 5, board_id: 10 }] },
  });
  const { result } = renderHook(useTaskContext, { wrapper: TaskProvider });
  act(() => { result.current.setActiveBoard({ id: 10 }); });

  let overview;
  await act(async () => { overview = await result.current.loadOverview(); });

  expect(getOverview).toHaveBeenCalledWith();
  expect(overview).toMatchObject({
    today: [{ id: 1, board_id: 10 }, { id: 2, board_id: 20 }],
    upcoming: [{ id: 3, board_id: 10 }],
    overdue: [{ id: 4, board_id: 20 }],
    week: { tasks: [{ id: 5, board_id: 10 }] },
  });
});

test('a new task appears immediately in the list and calendar', async () => {
  const task = { id: 3, title: 'New task', due_date: '2026-10-31' };
  createTask.mockResolvedValue(task);
  const { result } = renderHook(useTaskContext, { wrapper: TaskProvider });
  await act(async () => { await result.current.createTask(task); });
  expect(result.current.tasks).toEqual([task]);
  expect(result.current.calendarTasks).toEqual([task]);
});

test('statuses belong to their own board and switching boards refetches nothing', async () => {
  getBoards.mockResolvedValue([{ id: 1, name: 'Work' }, { id: 2, name: 'Home' }]);
  getBoardMembers.mockResolvedValue([
    { id: 5, board: 2, user: 'friend', role: 'editor', full_name: 'Friend' },
  ]);
  getAllBoardStatuses.mockResolvedValue([
    { id: 10, board_id: 1, name: 'To Do', position: 1 },
    { id: 20, board_id: 2, name: 'Doing', position: 1 },
  ]);
  getCategories.mockResolvedValue([]);
  getPriorities.mockResolvedValue([]);

  const { result } = renderHook(useTaskContext, { wrapper: TaskProvider });
  await act(async () => { await result.current.loadMetadata(); });

  expect(result.current.statuses.map((status) => status.id)).toEqual([10]);

  // Membership rows are loaded with the rest of the metadata, so the sidebar can
  // classify the board without a second request when the active board changes.
  expect(result.current.boardMembers).toEqual([
    expect.objectContaining({ board: 2, user: 'friend', role: 'editor' }),
  ]);

  act(() => { result.current.setActiveBoard({ id: 2, name: 'Home' }); });

  expect(result.current.statuses.map((status) => status.id)).toEqual([20]);
  expect(getAllBoardStatuses).toHaveBeenCalledTimes(1);
});

async function setupReorder() {
  getBoards.mockResolvedValue([{ id: 1, name: 'Work' }, { id: 2, name: 'Home' }]);
  getAllBoardStatuses.mockResolvedValue([
    { id: 10, board_id: 1, name: 'First', position: 1, order: 1 },
    { id: 11, board_id: 1, name: 'Second', position: 2, order: 2 },
    { id: 20, board_id: 2, name: 'Other board', position: 1, order: 1 },
  ]);
  getCategories.mockResolvedValue([]);
  getPriorities.mockResolvedValue([]);
  saveBoardStatusesOrder.mockResolvedValue();
  updateBoardStatus.mockImplementation(async (id, payload) => ({ id, ...payload }));
  const hook = renderHook(useTaskContext, { wrapper: TaskProvider });
  await act(async () => { await hook.result.current.loadMetadata(); });
  return hook;
}

test('failed reordering preserves the other board and restores the original positions', async () => {
  const { result } = await setupReorder();
  updateBoardStatus.mockRejectedValue(new Error('Save failed'));
  const reversed = [...result.current.statuses].reverse();
  await act(async () => {
    await expect(result.current.saveStatusOrder(reversed)).rejects.toThrow('Save failed');
  });
  expect(result.current.statuses.map(status => [status.id, status.position])).toEqual([[10, 1], [11, 2]]);
  expect(invalidateBoardStatuses).toHaveBeenCalledTimes(1);
  act(() => { result.current.setActiveBoard({ id: 2 }); });
  expect(result.current.statuses.map(status => status.id)).toEqual([20]);
});

test('successful reordering only saves changed columns without reloading metadata', async () => {
  const { result } = await setupReorder();
  await act(async () => { await result.current.saveStatusOrder([...result.current.statuses].reverse()); });
  expect(updateBoardStatus).toHaveBeenCalledTimes(2);
  expect(result.current.statuses.find(status => status.id === 10).position).toBe(2);
  expect(result.current.statuses.find(status => status.id === 11).position).toBe(1);
  expect(getBoards).toHaveBeenCalledTimes(1);
  expect(getAllBoardStatuses).toHaveBeenCalledTimes(1);
  expect(getCategories).toHaveBeenCalledTimes(1);
  expect(getPriorities).toHaveBeenCalledTimes(1);
  expect(getBoardMembers).toHaveBeenCalledTimes(1);
});

test('an unchanged column order makes no writes', async () => {
  const { result } = await setupReorder();
  await act(async () => { await result.current.saveStatusOrder(result.current.statuses); });
  expect(saveBoardStatusesOrder).not.toHaveBeenCalled();
  expect(updateBoardStatus).not.toHaveBeenCalled();
});

test('reordering waits for remaining writes before reporting a partial failure', async () => {
  const { result } = await setupReorder();
  let finishSecond;
  updateBoardStatus.mockRejectedValueOnce(new Error('First failed'))
    .mockImplementationOnce(() => new Promise(resolve => { finishSecond = resolve; }));
  let failed = false;
  let request;
  act(() => {
    request = result.current.saveStatusOrder([...result.current.statuses].reverse())
      .catch(() => { failed = true; });
  });
  await act(async () => { await Promise.resolve(); });
  expect(failed).toBe(false);
  expect(invalidateBoardStatuses).not.toHaveBeenCalled();
  await act(async () => { finishSecond({}); await request; });
  expect(failed).toBe(true);
  expect(invalidateBoardStatuses).toHaveBeenCalledTimes(1);
});

test('an order rollback does not undo a column rename made while saving', async () => {
  const { result } = await setupReorder();
  let finishSecond;
  updateBoardStatus.mockRejectedValueOnce(new Error('First failed'))
    .mockImplementationOnce(() => new Promise(resolve => { finishSecond = resolve; }))
    .mockResolvedValueOnce({ name: 'Renamed' });
  let request;
  act(() => {
    request = result.current.saveStatusOrder([...result.current.statuses].reverse()).catch(() => {});
  });
  await act(async () => { await Promise.resolve(); });
  await act(async () => { await result.current.updateStatus(10, { name: 'Renamed' }); });
  await act(async () => { finishSecond({}); await request; });
  expect(result.current.statuses.find(status => status.id === 10)).toMatchObject({ name: 'Renamed', position: 1 });
});
