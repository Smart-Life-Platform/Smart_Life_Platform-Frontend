import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { deleteTask as deleteTaskRequest, getOverdueTasks, getTasks, getTasksByDay, getTasksByMonth, getTasksByWeek, createTask as createTaskRequest, updateTask as updateTaskRequest, setTaskStatus as setTaskStatusRequest, TASK_FIELDS } from '../api/tasksApi';
import { createBoard, getBoardMembers, getBoards, updateBoard } from '../api/boardsApi';
import { createCategory, getCategories } from '../api/categoriesApi';
import { createBoardStatus, deleteBoardStatus, getAllBoardStatuses, invalidateBoardStatuses, updateBoardStatus, saveBoardStatusesOrder } from '../api/boardStatusesApi';
import { getPriorities } from '../api/prioritiesApi';
import { getOverview as getOverviewRequest } from '../api/overviewApi';
import { statusIsCompleted } from '../utils/taskStatus';
import {
  setStoredTaskBoard,
  removeStoredTaskBoard,
  setStoredCategoryBoard,
  setStoredStatusBoard,
  statusBelongsToBoard,
  categoryBelongsToBoard,
  taskBelongsToBoard,
} from '../utils/boardScope';

const TaskContext = createContext(null);

const listOf = (data) => (Array.isArray(data) ? data : data?.results || []);

function taskList(data) {
  if (Array.isArray(data)) return data;
  return data?.results || data?.tasks || data?.overdue_tasks || [];
}

const boardIdOf = (item) => {
  const board = item?.board_id ?? item?.board;
  if (board === undefined || board === null || board === '') return null;
  return typeof board === 'object' ? board.id ?? null : board;
};

const byPosition = (first, second) =>
  Number(first.position ?? first.order ?? 0) - Number(second.position ?? second.order ?? 0);

/** Task fields that may be patched optimistically before the server answers. */
const OPTIMISTIC_TASK_FIELDS = [
  'title', 'description', 'start_date', 'due_date', 'due_time', 'priority',
  'position', 'status_id', 'category_id', 'assignee_id', 'is_completed',
  'board', 'board_id',
];

export function TaskProvider({ children }) {
  const [tasks, setTasks] = useState([]);
  const [overdueTasks, setOverdueTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  // Full lists for every board. `statuses` and `categories` below expose only the
  // active board, so switching boards is a local operation with no extra requests.
  const [allStatuses, setAllStatuses] = useState([]);
  const [allCategories, setAllCategories] = useState([]);
  const [priorities, setPriorities] = useState([]);
  const [boards, setBoards] = useState([]);
  // Membership rows of every board the user can see, used to tell a personal board
  // (owner only) from a public one (owner + invited people) and from a board that
  // belongs to somebody else. Loaded once, together with the other metadata.
  const [boardMembers, setBoardMembers] = useState([]);
  const [activeBoard, setActiveBoard] = useState(null);
  const [calendarTasks, setCalendarTasks] = useState([]);
  const taskRequestId = useRef(0);
  const calendarRequestId = useRef(0);
  // Mirrors of the task lists so optimistic updates can snapshot and restore the
  // exact previous object without depending on the render-time closure.
  const tasksRef = useRef(tasks);
  const calendarTasksRef = useRef(calendarTasks);
  const overdueTasksRef = useRef(overdueTasks);
  useEffect(() => {
    tasksRef.current = tasks;
    calendarTasksRef.current = calendarTasks;
    overdueTasksRef.current = overdueTasks;
  }, [tasks, calendarTasks, overdueTasks]);

  const activeBoardId = activeBoard?.id;
  const defaultBoardId = boards[0]?.id;

  const statuses = useMemo(() => {
    if (!activeBoardId) return allStatuses;
    return allStatuses.filter((status) => statusBelongsToBoard(status, activeBoardId, defaultBoardId));
  }, [allStatuses, activeBoardId, defaultBoardId]);

  const categories = useMemo(() => {
    if (!activeBoardId) return allCategories;
    return allCategories.filter((category) => categoryBelongsToBoard(category, activeBoardId, defaultBoardId));
  }, [allCategories, activeBoardId, defaultBoardId]);

  const loadTasks = useCallback(async (params) => {
    const requestId = ++taskRequestId.current;
    setLoading(true);
    try {
      // `all_boards` opts out of the active-board scope (Overview fallback path
      // must see every task, matching the /api/overview/ contract).
      const { all_boards: allBoards, ...rest } = params || {};
      const boardParam = !allBoards && activeBoardId ? { board: activeBoardId } : {};
      const data = await getTasks({ ...boardParam, ...rest });
      if (requestId !== taskRequestId.current) return;
      setTasks(taskList(data));

      try {
        const overdueData = await getOverdueTasks();
        if (requestId === taskRequestId.current) setOverdueTasks(taskList(overdueData));
      } catch (overdueError) {
        console.error('Unable to load overdue tasks:', overdueError);
        if (requestId === taskRequestId.current) setOverdueTasks([]);
      }
    } finally {
      if (requestId === taskRequestId.current) setLoading(false);
    }
  }, [activeBoardId]);

  const loadOverview = useCallback(async () => {
    // Overview spans every board the user belongs to — the backend returns the
    // merged payload and the frontend must not scope it to activeBoard.
    return getOverviewRequest();
  }, []);

  const loadCalendarTasks = useCallback(async (view, date) => {
    const requestId = ++calendarRequestId.current;
    setCalendarTasks([]);
    // The by_* endpoints filter on `board_id` (Need_api.md §3); they do not run
    // normalizeTaskParams, so `board` would be silently ignored.
    const params = { ...(activeBoardId ? { board_id: activeBoardId } : {}), fields: TASK_FIELDS.calendar, date };
    // `by_month` also accepts `month=YYYY-MM` as an alternative anchor (Need_api.md §3).
    if (view === 'month' && typeof date === 'string' && date.length >= 7) {
      params.month = date.slice(0, 7);
    }
    const request = view === 'month' ? getTasksByMonth : view === 'week' ? getTasksByWeek : getTasksByDay;
    const data = await request(params);
    if (requestId !== calendarRequestId.current) return;
    const items = taskList(data);
    // Guard against a backend that ignores `board_id`: the calendar must only
    // show the selected board's tasks so status/category lookups stay valid.
    setCalendarTasks(activeBoardId
      ? items.filter((task) => taskBelongsToBoard(task, activeBoardId, defaultBoardId))
      : items);
  }, [activeBoardId, defaultBoardId]);

  /**
   * Loads every list once. Deliberately independent of `activeBoard`: re-running it
   * on each board change was the source of the repeated request bursts. Statuses and
   * categories arrive for all boards and are filtered locally by `board`.
   */
  const loadMetadata = useCallback(async () => {
    const boardData = await getBoards();
    const availableBoards = listOf(boardData);
    setBoards(availableBoards);

    setActiveBoard((current) => {
      if (!current) return availableBoards[0] || null;
      return availableBoards.some((board) => String(board.id) === String(current.id))
        ? current
        : availableBoards[0] || null;
    });

    const [statusData, categoryData, priorityData, memberData] = await Promise.all([
      getAllBoardStatuses(),
      getCategories(),
      getPriorities(),
      // Optional: when the endpoint is unavailable the switcher falls back to the
      // board's own owner field instead of failing the whole metadata load.
      getBoardMembers().catch(() => []),
    ]);
    setBoardMembers(listOf(memberData));

    const nextStatuses = listOf(statusData).map((status) => {
      const boardId = boardIdOf(status);
      if (boardId && status.id) setStoredStatusBoard(status.id, boardId);
      return { ...status, board_id: boardId };
    });
    setAllStatuses(nextStatuses.sort(byPosition));

    const nextCategories = listOf(categoryData).map((category) => {
      const boardId = boardIdOf(category);
      if (boardId && category.id) setStoredCategoryBoard(category.id, boardId);
      return { ...category, board_id: boardId };
    });
    setAllCategories(nextCategories);

    const availablePriorities = listOf(priorityData);
    setPriorities(availablePriorities.map((priority) => {
      const value = Number(priority);
      return ['low', 'medium', 'high', 'critical'][value - 1] || String(priority);
    }));
  }, []);

  /** Re-reads the membership list after a board was shared or a member removed. */
  const reloadBoardMembers = useCallback(async () => {
    try {
      const data = await getBoardMembers();
      const rows = listOf(data);
      setBoardMembers(rows);
      return rows;
    } catch (error) {
      console.error('Unable to load board members:', error);
      return [];
    }
  }, []);

  const addCategory = useCallback(async (payload) => {
    const categoryPayload = typeof payload === 'string' ? { name: payload } : payload;
    const name = categoryPayload.name;
    if (!activeBoard?.id || !name.trim()) return null;
    const category = await createCategory({ board_id: activeBoard.id, ...categoryPayload, name: name.trim() });
    const createdCategory = { board_id: activeBoard.id, ...category };
    if (createdCategory?.id) {
      setStoredCategoryBoard(createdCategory.id, activeBoard.id);
    }
    setAllCategories((current) => [...current, createdCategory]);
    return createdCategory;
  }, [activeBoard]);

  const addStatus = useCallback(async (payload) => {
    const statusPayload = typeof payload === 'string' ? { name: payload } : payload;
    const name = statusPayload.name;
    if (!activeBoard?.id || !name.trim()) return null;
    const nextPosition = statusPayload.position || statuses.length + 1;
    const status = await createBoardStatus({
      board_id: activeBoard.id,
      ...statusPayload,
      name: name.trim(),
      position: nextPosition,
      order: nextPosition,
    });
    const createdStatus = { ...status, board_id: status.board_id ?? activeBoard.id };
    if (createdStatus?.id) {
      setStoredStatusBoard(createdStatus.id, activeBoard.id);
    }
    setAllStatuses((current) =>
      [...current.filter((item) => String(item.id) !== String(createdStatus.id)), createdStatus].sort(byPosition)
    );
    return createdStatus;
  }, [activeBoard, statuses]);

  const saveStatusOrder = useCallback(async (orderedStatuses) => {
    const boardId = activeBoard?.id;
    const normalized = orderedStatuses.map((status, index) => ({
      ...status,
      position: index + 1,
      order: index + 1,
      board_id: status.board_id ?? boardId,
    }));

    const previousPositions = new Map(
      statuses.map((status) => [String(status.id), Number(status.position ?? status.order ?? 0)])
    );
    const positionsById = new Map(normalized.map((status) => [String(status.id), status]));

    const changed = normalized.filter(
      (status) => previousPositions.get(String(status.id)) !== status.position
    );
    if (!changed.length) return;
    const originalOrder = new Map(statuses.map((status) => [String(status.id), {
      position: status.position, order: status.order,
    }]));

    // Optimistically update UI
    setAllStatuses((current) =>
      current.map((status) => {
        const next = positionsById.get(String(status.id));
        return next ? { ...status, ...next } : status;
      })
    );

    try {
      // First, save the bulk order
      await saveBoardStatusesOrder(boardId, normalized);

      // Wait for all writes, including when one fails, before rolling back.
      const results = await Promise.allSettled(
        changed.map((status) =>
          updateBoardStatus(status.id, {
            position: status.position,
            order: status.order,
            board_id: status.board_id ?? boardId,
            name: status.name,
          })
        )
      );
      const failed = results.find((result) => result.status === 'rejected');
      if (failed) throw failed.reason;
    } catch (error) {
      // Restore only this board's order, preserving other boards and edited fields.
      setAllStatuses((current) => current.map((status) => {
        const original = originalOrder.get(String(status.id));
        return original ? { ...status, ...original } : status;
      }));
      // Some writes may already have succeeded; a later read must query the server.
      invalidateBoardStatuses();
      throw error;
    }
  }, [activeBoard, statuses]);

  const updateStatus = useCallback(async (status, patch = {}) => {
    const id = typeof status === 'object' ? status?.id : status;
    if (!id) return null;
    const current = statuses.find((item) => String(item.id) === String(id))
      || (typeof status === 'object' ? status : { id });
    const name = patch.name !== undefined ? patch.name.trim() : current.name;
    const position = patch.position ?? current.position ?? 1;
    const payload = {
      name,
      position,
      order: patch.order ?? current.order ?? position,
      board_id: current.board_id ?? activeBoard?.id,
    };
    if (patch.color !== undefined) payload.color = patch.color;
    if (patch.is_completed !== undefined) payload.is_completed = patch.is_completed;

    const updated = await updateBoardStatus(id, payload);
    const next = { ...current, ...updated, ...payload };
    setAllStatuses((list) => list.map((item) => (String(item.id) === String(id) ? { ...item, ...next } : item)));
    return next;
  }, [statuses, activeBoard]);

  /** Archives (removes) a column of the active board. */
  const archiveStatus = useCallback(async (status) => {
    const id = typeof status === 'object' ? status?.id : status;
    if (!id) return;
    await deleteBoardStatus(id);
    setAllStatuses((list) => list.filter((item) => String(item.id) !== String(id)));
  }, []);

  const createBoardForUser = useCallback(async (payload) => {
    const board = await createBoard(payload);
    setBoards((current) => [...current, board]);
    setActiveBoard(board);
    return board;
  }, []);

  const saveBoard = useCallback(async (id, payload) => {
    const board = await updateBoard(id, payload);
    setBoards((current) => current.map((item) => item.id === id ? { ...item, ...board } : item));
    setActiveBoard((current) => current?.id === id ? { ...current, ...board } : current);
    return board;
  }, []);

  /**
   * Applies `patch` to every task list immediately, awaits `request`, and puts
   * the previous task objects back if the request fails. The UI never waits on
   * the network for status / field changes.
   */
  const optimisticTaskUpdate = useCallback(async (id, patch, request) => {
    const snapshot = {};
    [
      ['tasks', tasksRef],
      ['calendar', calendarTasksRef],
      ['overdue', overdueTasksRef],
    ].forEach(([key, ref]) => {
      const found = ref.current.find((item) => item.id === id);
      if (found) snapshot[key] = found;
    });

    const apply = (list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item));
    setTasks(apply);
    setCalendarTasks(apply);
    setOverdueTasks(apply);

    try {
      return await request();
    } catch (error) {
      const restore = (list, key) => {
        const previous = snapshot[key];
        return previous
          ? list.map((item) => (item.id === id ? { ...item, ...previous } : item))
          : list;
      };
      setTasks((current) => restore(current, 'tasks'));
      setCalendarTasks((current) => restore(current, 'calendar'));
      setOverdueTasks((current) => restore(current, 'overdue'));
      throw error;
    }
  }, []);

  const createTask = useCallback(async (payload) => {
    const boardId = activeBoard?.id;
    const taskPayload = {
      ...(boardId ? { board: boardId, board_id: boardId } : {}),
      ...payload,
    };
    const task = await createTaskRequest(taskPayload);
    const createdTask = {
      ...(boardId ? { board: boardId, board_id: boardId } : {}),
      ...task,
    };
    if (boardId && createdTask?.id) {
      setStoredTaskBoard(createdTask.id, boardId);
    }
    setTasks((current) => [...current, createdTask]);
    setCalendarTasks((current) => [...current, createdTask]);
    getOverdueTasks().then((data) => setOverdueTasks(taskList(data))).catch((error) => {
      console.error('Unable to refresh overdue tasks:', error);
    });
    return createdTask;
  }, [activeBoard]);

  const updateTask = useCallback(async (id, payload) => {
    const currentTask = tasksRef.current.find((item) => item.id === id)
      ?? tasks.find((item) => item.id === id);
    const boardId = currentTask?.board_id ?? currentTask?.board ?? activeBoard?.id;

    // Optimistic patch: mirror the editable fields locally right away. A nested
    // `status`/`assignee` object left over from the server would shadow the new
    // ids, so it is cleared and rebuilt from the response below.
    const patch = {};
    OPTIMISTIC_TASK_FIELDS.forEach((field) => {
      if (field in payload) patch[field] = payload[field];
    });
    if ('status_id' in payload) {
      patch.status = null;
      const nextStatus = allStatuses.find((item) => String(item.id) === String(payload.status_id));
      if (nextStatus?.name) patch.status_name = nextStatus.name;
    }
    if ('category_id' in payload) patch.category = null;
    if ('assignee_id' in payload) patch.assignee = null;

    const task = await optimisticTaskUpdate(id, patch, () =>
      updateTaskRequest(id, {
        ...(boardId ? { board: boardId, board_id: boardId } : {}),
        ...payload,
      })
    );
    const updatedTask = {
      ...(boardId ? { board: boardId, board_id: boardId } : {}),
      ...task,
      // A PUT response does not always echo the relation, so keep the assignee the
      // user just picked — and drop the old nested object when unassigning.
      ...('assignee_id' in payload
        ? { assignee_id: payload.assignee_id, ...(payload.assignee_id ? {} : { assignee: null }) }
        : {}),
    };
    if (boardId) {
      setStoredTaskBoard(id, boardId);
    }
    setTasks((current) => current.map((item) => (item.id === id ? { ...item, ...updatedTask } : item)));
    setCalendarTasks((current) => current.map((item) => (item.id === id ? { ...item, ...updatedTask } : item)));
    getOverdueTasks().then((data) => setOverdueTasks(taskList(data))).catch((error) => {
      console.error('Unable to refresh overdue tasks:', error);
    });
    return updatedTask;
  }, [activeBoard, tasks, allStatuses, optimisticTaskUpdate]);

  const setTaskStatus = useCallback(async (id, statusOrName, statusId, isCompleted) => {
    const statusName = typeof statusOrName === 'string' ? statusOrName : statusOrName?.name;
    const resolvedStatusId = statusId ?? (typeof statusOrName === 'object' ? statusOrName?.id : undefined);

    const patch = {};
    if (resolvedStatusId !== undefined && resolvedStatusId !== null) {
      patch.status_id = resolvedStatusId;
      patch.status = null;
      const nextStatus = allStatuses.find((item) => String(item.id) === String(resolvedStatusId));
      patch.status_name = nextStatus?.name || statusName || undefined;
    } else if (statusName) {
      patch.status_name = statusName;
    }
    if (typeof isCompleted === 'boolean') {
      patch.is_completed = isCompleted;
      // Resolve the board status matching the requested completion state so the
      // card moves visually even before the server responds.
      const currentTask = [...tasksRef.current, ...calendarTasksRef.current, ...overdueTasksRef.current]
        .find((item) => item.id === id);
      const taskBoardId = currentTask?.board_id ?? currentTask?.board;
      const target = allStatuses.find((item) =>
        statusIsCompleted(item) === isCompleted
        && (!taskBoardId || statusBelongsToBoard(item, taskBoardId, boards[0]?.id))
      ) || allStatuses.find((item) => statusIsCompleted(item) === isCompleted);
      if (target) {
        patch.status_id = target.id;
        patch.status = null;
        patch.status_name = target.name;
      }
    }

    const task = await optimisticTaskUpdate(id, patch, async () => {
      try {
        return await setTaskStatusRequest(id, statusName, resolvedStatusId, isCompleted);
      } catch (setStatusError) {
        if (resolvedStatusId !== undefined) {
          return await updateTaskRequest(id, { status_id: resolvedStatusId });
        }
        throw setStatusError;
      }
    });

    const updatedTaskPatch = {
      ...task,
      ...(resolvedStatusId !== undefined ? { status_id: resolvedStatusId } : {}),
      ...(statusName ? { status_name: statusName } : {}),
    };

    setTasks((current) => current.map((item) => (item.id === id ? { ...item, ...updatedTaskPatch } : item)));
    setCalendarTasks((current) => current.map((item) => (item.id === id ? { ...item, ...updatedTaskPatch } : item)));
    return updatedTaskPatch;
  }, [allStatuses, boards, optimisticTaskUpdate]);

  const deleteTask = useCallback(async (id) => {
    // Optimistic removal: remember where each copy lived so a failure can put
    // it back at the same position.
    const snapshot = {};
    [
      ['tasks', tasksRef, setTasks],
      ['calendar', calendarTasksRef, setCalendarTasks],
      ['overdue', overdueTasksRef, setOverdueTasks],
    ].forEach(([key, ref]) => {
      const index = ref.current.findIndex((item) => item.id === id);
      if (index >= 0) snapshot[key] = { item: ref.current[index], index };
    });
    const remove = (list) => list.filter((item) => item.id !== id);
    setTasks(remove);
    setCalendarTasks(remove);
    setOverdueTasks(remove);

    try {
      await deleteTaskRequest(id);
    } catch (error) {
      // A 404 means the task is already gone on the server — keep the
      // optimistic removal instead of restoring a phantom card and failing.
      if (error?.status !== 404) {
        const restore = (list, key) => {
          const entry = snapshot[key];
          if (!entry) return list;
          const next = [...list];
          next.splice(Math.min(entry.index, next.length), 0, entry.item);
          return next;
        };
        setTasks((current) => restore(current, 'tasks'));
        setCalendarTasks((current) => restore(current, 'calendar'));
        setOverdueTasks((current) => restore(current, 'overdue'));
        throw error;
      }
    }

    removeStoredTaskBoard(id);
    getOverdueTasks().then((data) => setOverdueTasks(taskList(data))).catch((refreshError) => {
      console.error('Unable to refresh overdue tasks:', refreshError);
    });
  }, []);

  const value = useMemo(() => ({
    tasks,
    overdueTasks,
    calendarTasks,
    statuses,
    categories,
    priorities,
    boards,
    boardMembers,
    activeBoard,
    setActiveBoard,
    loading,
    loadTasks,
    loadOverview,
    loadCalendarTasks,
    loadMetadata,
    reloadBoardMembers,
    addCategory,
    addStatus,
    saveStatusOrder,
    updateStatus,
    archiveStatus,
    createBoardForUser,
    saveBoard,
    createTask,
    updateTask,
    setTaskStatus,
    deleteTask,
  }), [
    tasks, overdueTasks, calendarTasks, statuses, categories, priorities, boards,
    boardMembers, activeBoard, loading, loadTasks, loadOverview, loadCalendarTasks, loadMetadata,
    reloadBoardMembers, addCategory, addStatus, saveStatusOrder, createBoardForUser,
    updateStatus, archiveStatus,
    saveBoard, createTask, updateTask, setTaskStatus, deleteTask,
  ]);

  return <TaskContext.Provider value={value}>{children}</TaskContext.Provider>;
}

export function useTaskContext() {
  const context = useContext(TaskContext);
  if (!context) throw new Error('useTaskContext must be used inside TaskProvider');
  return context;
}
