import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  UilArrowRight,
  UilCheck,
  UilClock,
  UilPlus,
} from '@iconscout/react-unicons';
import { createReminder, createEvent, deleteEvent, getEvents, updateEvent } from '../api/eventsApi';
import { getBudgetSummary } from '../api/budgetApi';
import EventDetails from '../components/calendar/EventDetails';
import EventForm from '../components/calendar/EventForm';
import ConfirmModal from '../components/common/ConfirmModal';
import { getDisplayName } from '../components/common/Avatar';
import TaskForm from '../components/tasks/TaskForm';
import { createSubtask } from '../api/subtasksApi';
import { getAllBoardStatuses } from '../api/boardStatusesApi';
import { syncRecurringRule } from '../api/recurringApi';
import { TASK_FIELDS } from '../api/tasksApi';
import { useAuth } from '../context/AuthContext';
import { useTaskContext } from '../context/TaskContext';
import { monthKey } from '../components/budget/budgetUtils';
import { priorityName } from '../utils/priority';
import { dateKey, startOfWeek } from '../utils/dateUtils';
import { statusIsCompleted, taskIsCompleted } from '../utils/taskStatus';
import assistantIcon from '../assets/icons/assistant.svg';
import '../styles/overview.css';

const today = () => dateKey(new Date());
const timeText = (value) => (value ? String(value).slice(0, 5) : '');
const toAmount = (value) => Number(value || 0);

function formatCurrency(value) {
  return `${Number(toAmount(value)).toLocaleString('uk-UA', { maximumFractionDigits: 0 })} ₴`;
}

function formatEventDate(value) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return {
    month: date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
    day: date.getDate(),
  };
}

function formatEventTime(event) {
  const start = timeText(event.start_time);
  const end = timeText(event.end_time);
  if (start && end) return `${start}–${end}`;
  if (start) return `From ${start}`;
  return 'All day';
}

function eventDateTime(event) {
  return `${event.event_date || ''}T${timeText(event.start_time) || '00:00'}`;
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

const listOf = (value) => (Array.isArray(value) ? value : []);

/**
 * Merges the overview payload (today + upcoming + overdue + week tasks, which
 * overlap) into one deduplicated list plus the set of overdue ids.
 */
function normalizeOverview(data) {
  const seen = new Set();
  const tasks = [
    ...listOf(data?.today),
    ...listOf(data?.upcoming),
    ...listOf(data?.overdue),
    ...listOf(data?.week?.tasks),
  ].filter((task) => {
    if (!task || seen.has(String(task.id))) return false;
    seen.add(String(task.id));
    return true;
  });
  return {
    tasks,
    overdueIds: new Set(listOf(data?.overdue).map((task) => String(task.id))),
    nextEvent: data?.next_event || null,
  };
}

export default function OverviewPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    tasks,
    overdueTasks,
    statuses,
    categories,
    activeBoard,
    boards = [],
    loading: tasksLoading,
    loadTasks,
    loadOverview,
    loadCalendarTasks,
    createTask,
    setTaskStatus,
  } = useTaskContext();

  const [taskTab, setTaskTab] = useState('today');
  const [optimisticDone, setOptimisticDone] = useState({});
  const [allStatuses, setAllStatuses] = useState([]);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [events, setEvents] = useState([]);
  const [eventForm, setEventForm] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [eventToDelete, setEventToDelete] = useState(null);
  const [summary, setSummary] = useState(null);
  const [pageError, setPageError] = useState('');
  const [budgetError, setBudgetError] = useState('');
  const [eventError, setEventError] = useState('');
  const [briefRefreshing, setBriefRefreshing] = useState(false);
  // 'loading' → overview endpoint in flight, 'ready' → its data drives the page,
  // 'fallback' → endpoint missing/failed, classic task loaders are used instead.
  const [overview, setOverview] = useState(null);
  const [overviewState, setOverviewState] = useState('idle');
  const overviewRequestId = useRef(0);

  const todayKey = today();
  const currentDate = new Date();
  const month = monthKey(currentDate);
  const displayName = getDisplayName(user) || 'there';

  const loadEvents = useCallback(async () => {
    try {
      setEvents(await getEvents());
      setEventError('');
    } catch (requestError) {
      setEventError(requestError.message || 'Unable to load events.');
    }
  }, []);

  const loadBudget = useCallback(async () => {
    try {
      setSummary(await getBudgetSummary(month));
      setBudgetError('');
    } catch (requestError) {
      setBudgetError(requestError.message || 'Unable to load your budget.');
    }
  }, [month]);

  const reloadOverview = useCallback(() => {
    if (!activeBoard?.id) return Promise.resolve();
    const requestId = ++overviewRequestId.current;
    return loadOverview()
      .then((data) => {
        if (requestId !== overviewRequestId.current) return;
        setOverview(normalizeOverview(data));
        setOverviewState('ready');
      })
      .catch(() => {
        if (requestId === overviewRequestId.current) setOverviewState('fallback');
      });
  }, [activeBoard?.id, loadOverview]);

  useEffect(() => {
    if (!activeBoard?.id) {
      setOverview(null);
      setOverviewState('idle');
      return;
    }
    setOverview(null);
    setOverviewState('loading');
    reloadOverview();
    return () => { overviewRequestId.current += 1; };
  }, [activeBoard?.id, reloadOverview]);

  // Fallback path: only when the overview endpoint is unavailable do we pull the
  // classic task lists (all board tasks + week slice + overdue).
  useEffect(() => {
    if (!activeBoard?.id || overviewState !== 'fallback') return;
    loadTasks({ fields: TASK_FIELDS.overview, all_boards: true }).catch((requestError) => {
      setPageError(requestError.message || 'Unable to load tasks.');
    });
  }, [activeBoard?.id, overviewState, loadTasks]);

  useEffect(() => {
    if (!activeBoard?.id || overviewState !== 'fallback') return;
    loadCalendarTasks('week', todayKey).catch((requestError) => {
      setPageError(requestError.message || 'Unable to load weekly tasks.');
    });
  }, [activeBoard?.id, overviewState, loadCalendarTasks, todayKey]);

  useEffect(() => {
    loadEvents();
    loadBudget();
  }, [loadBudget, loadEvents]);

  useEffect(() => {
    let active = true;
    getAllBoardStatuses()
      .then((list) => {
        if (active && Array.isArray(list)) setAllStatuses(list);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const effectiveStatuses = allStatuses.length ? allStatuses : statuses;

  const isTaskDone = (task) => {
    if (Object.prototype.hasOwnProperty.call(optimisticDone, task.id)) return optimisticDone[task.id];
    if (taskIsCompleted(task, effectiveStatuses)) return true;
    const taskBoardId = task.board_id ?? task.board?.id ?? task.board;
    if (!taskBoardId) return false;
    const boardStatuses = effectiveStatuses
      .filter((status) => String(status.board_id ?? status.board?.id ?? status.board) === String(taskBoardId))
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    if (boardStatuses.length < 2) return false;
    const currentStatusId = task.status_id ?? task.status?.id ?? task.status;
    return String(boardStatuses[boardStatuses.length - 1]?.id) === String(currentStatusId);
  };

  // Overview mode reads the dedicated endpoint payload; fallback mode reads the
  // shared task context. Everything below works off this single source.
  const sourceTasks = overview ? overview.tasks : tasks;
  const sourceOverdueIds = useMemo(
    () => new Set(overview ? [...overview.overdueIds] : overdueTasks.map((task) => String(task.id))),
    [overview, overdueTasks]
  );

  const todayTasks = useMemo(
    () => sourceTasks.filter((task) => task.due_date === todayKey),
    [sourceTasks, todayKey]
  );
  
  const weekStart = dateKey(startOfWeek(new Date()));
  const weekEndDate = new Date(`${weekStart}T00:00:00`);
  weekEndDate.setDate(weekEndDate.getDate() + 6);
  const weekEnd = dateKey(weekEndDate);

  const visibleTasks = useMemo(() => {
    if (taskTab === 'overdue') {
      return sourceTasks.filter((task) => sourceOverdueIds.has(String(task.id)) && !isTaskDone(task));
    }
    if (taskTab === 'upcoming') {
      const twoMonthsAhead = new Date(`${todayKey}T00:00:00`);
      twoMonthsAhead.setMonth(twoMonthsAhead.getMonth() + 2);
      const twoMonthsKey = dateKey(twoMonthsAhead);
      return sourceTasks
        .filter((task) => task.due_date && task.due_date > todayKey && task.due_date <= twoMonthsKey)
        .sort((first, second) => first.due_date.localeCompare(second.due_date));
    }
    return todayTasks;
  }, [sourceTasks, sourceOverdueIds, taskTab, todayKey, todayTasks]); // eslint-disable-line react-hooks/exhaustive-deps

  const weekTasks = useMemo(() => {
    return sourceTasks.filter((task) =>
      task.due_date && (
        (task.due_date >= weekStart && task.due_date <= weekEnd) || // Tasks in current week
        task.due_date < todayKey // Overdue tasks
      )
    );
  }, [sourceTasks, weekStart, weekEnd, todayKey]);
  const completedWeek = weekTasks.filter((task) => isTaskDone(task)).length;
  const weekProgress = weekTasks.length ? Math.round((completedWeek / weekTasks.length) * 100) : 0;
  const income = toAmount(summary?.income);
  const expense = toAmount(summary?.expense);
  const balance = summary?.balance ?? income - expense;
  const expenseShare = income > 0 ? (expense / income) * 100 : 0;

  const upcomingEvents = useMemo(() => events
    .filter((event) => event.event_date >= todayKey)
    .sort((first, second) => eventDateTime(first).localeCompare(eventDateTime(second)))
    .slice(0, 3), [events, todayKey]);
  const reminderValue = upcomingEvents[0]?.reminders?.[0] || upcomingEvents[0]?.reminder;
  const reminderText = {
    at_time: 'at the start time',
    '15m': '15 minutes before',
    '10m': '10 minutes before',
    '1h': '1 hour before',
    '1d': '1 day before',
  }[reminderValue] || reminderValue;

  async function saveTask(payload) {
    const { reminders = [], subtasks = [], recurrence_rule: recurrenceRule, recurrence_rule_id: recurrenceRuleId, ...taskPayload } = payload;
    if (!activeBoard?.id) throw new Error('Choose a board before creating a task.');
    const created = await createTask({
      ...(statuses[0]?.id ? { status_id: statuses[0].id } : {}),
      ...taskPayload,
    });
    if (created?.id && recurrenceRule) {
      await syncRecurringRule(created.id, recurrenceRule, recurrenceRuleId).catch(() => {});
    }
    if (created?.id && subtasks.length) {
      await Promise.all(subtasks.map((title, index) =>
        createSubtask({ task: created.id, title, is_done: false, position: index })
      ));
      if (overviewState === 'ready') await reloadOverview();
      else await loadTasks({ fields: TASK_FIELDS.overview, all_boards: true });
    }
    if (created?.id && reminders.length) {
      const offsets = { at_time: 0, '15m': 15, '10m': 10, '1h': 60, '1d': 1440 };
      const dueAt = created.due_date
        ? new Date(`${created.due_date}T${timeText(created.due_time) || '09:00'}:00`)
        : null;
      if (dueAt) {
        await Promise.all(reminders.map((reminder) => {
          const offset = offsets[reminder];
          if (offset === undefined) return Promise.resolve();
          const notifyAt = new Date(dueAt.getTime() - offset * 60000);
          if (notifyAt <= new Date()) return Promise.resolve();
          return createReminder({
            type: 'task_reminder',
            taskId: created.id,
            notifyAt: notifyAt.toISOString(),
            title: created.title,
          }).catch(() => {});
        }));
      }
    }
    setTaskFormOpen(false);
  }

  async function saveEvent(payload) {
    const eventPayload = {
      title: payload.title.trim(),
      description: payload.description || '',
      location: payload.location || '',
      event_date: payload.event_date,
      ...(payload.end_date && payload.end_date > payload.event_date ? { end_date: payload.end_date } : {}),
      start_time: payload.start_time || null,
      end_time: payload.end_time || null,
      category_id: payload.category_id === '' ? null : payload.category_id,
    };
    const saved = eventForm?.event?.id
      ? await updateEvent(eventForm.event.id, eventPayload)
      : await createEvent(eventPayload);
    // Merge the backend response into state right away (same pattern as task
    // creation) so the event shows without a page reload; loadEvents refreshes.
    if (saved?.id) {
      setEvents((current) => {
        const exists = current.some((item) => String(item.id) === String(saved.id));
        return exists
          ? current.map((item) => (String(item.id) === String(saved.id) ? { ...item, ...saved } : item))
          : [...current, saved];
      });
    }
    const offsets = { at_time: 0, '15m': 15, '10m': 10, '1h': 60, '1d': 1440 };
    const baseTime = saved?.event_date
      ? new Date(`${saved.event_date}T${timeText(saved.start_time) || '00:00'}:00`)
      : null;
    if (baseTime) {
      await Promise.all((payload.reminders || []).map((reminder) => {
        const offset = offsets[reminder];
        if (offset === undefined) return Promise.resolve();
        const notifyAt = new Date(baseTime.getTime() - offset * 60000);
        if (notifyAt <= new Date()) return Promise.resolve();
        return createReminder({
          type: 'event_reminder',
          eventId: saved.id,
          notifyAt: notifyAt.toISOString(),
          title: saved.title,
        }).catch(() => {});
      }));
    }
    setEventForm(null);
    setSelectedEvent(null);
    await loadEvents();
  }

  async function confirmDeleteEvent() {
    try {
      await deleteEvent(eventToDelete.id);
      setEvents((current) => current.filter((event) => String(event.id) !== String(eventToDelete.id)));
      setEventToDelete(null);
    } catch (requestError) {
      setEventError(requestError.message || 'Unable to delete this event.');
      setEventToDelete(null);
    }
  }

  async function toggleTask(task) {
    const taskBoardId = task.board_id ?? task.board?.id ?? task.board;
    const boardStatuses = taskBoardId
      ? effectiveStatuses
        .filter((status) => String(status.board_id ?? status.board?.id ?? status.board) === String(taskBoardId))
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      : [...effectiveStatuses].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    const currentStatusId = task.status_id ?? task.status?.id ?? task.status;
    const completed = taskIsCompleted(task, boardStatuses)
      || (boardStatuses.length > 1 && String(boardStatuses[boardStatuses.length - 1]?.id) === String(currentStatusId));

    setPageError('');
    setOptimisticDone((prev) => ({ ...prev, [task.id]: !completed }));
    // Snapshot the overview payload so a failed request can restore it exactly.
    const overviewSnapshot = overview;
    const applyOverviewPatch = (patch) => {
      setOverview((current) => current && ({
        ...current,
        tasks: current.tasks.map((item) => (item.id === task.id ? { ...item, ...patch } : item)),
      }));
    };
    const revertOverview = () => { if (overviewSnapshot) setOverview(overviewSnapshot); };
    try {
      if (boardStatuses.length > 0) {
        const targetStatus = completed
          ? boardStatuses.find((status) => !statusIsCompleted(status) && String(status.id) !== String(currentStatusId)) || boardStatuses[0]
          : boardStatuses.find((status) => statusIsCompleted(status)) || boardStatuses[boardStatuses.length - 1];
        if (!targetStatus || String(targetStatus.id) === String(currentStatusId)) {
          setOptimisticDone((prev) => {
            const next = { ...prev };
            delete next[task.id];
            return next;
          });
          setPageError(completed
            ? 'Add a non-completed status to this board to reopen tasks.'
            : 'Add a completed status to this board to complete tasks.');
          return;
        }
        // Flip the card immediately; the context update is optimistic too, so
        // nothing on screen waits for the backend answer.
        if (overviewState === 'ready') {
          applyOverviewPatch({ status_id: targetStatus.id, status: null, status_name: targetStatus.name });
        }
        await setTaskStatus(task.id, targetStatus.name, targetStatus.id);
      } else {
        if (overviewState === 'ready') {
          applyOverviewPatch({ is_completed: !completed });
        }
        await setTaskStatus(task.id, undefined, undefined, !completed);
      }
    } catch (requestError) {
      revertOverview();
      setOptimisticDone((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
      setPageError(requestError.message || 'Unable to update task status.');
    }
  }

  function refreshBrief() {
    setBriefRefreshing(true);
    const tasksRefresh = overviewState === 'ready'
      ? reloadOverview()
      : Promise.all([loadTasks({ fields: TASK_FIELDS.overview, all_boards: true }), loadCalendarTasks('week', todayKey)]);
    Promise.all([tasksRefresh, loadEvents(), loadBudget()])
      .catch((requestError) => setPageError(requestError.message || 'Unable to refresh your overview.'))
      .finally(() => setBriefRefreshing(false));
  }

  const tasksBusy = overviewState === 'loading' || (overviewState === 'fallback' && tasksLoading);
  const monthLabel = currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const todayLabel = currentDate.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const weekLabel = (() => {
    const first = startOfWeek(currentDate);
    const last = new Date(first);
    last.setDate(last.getDate() + 6);
    return `${first.toLocaleDateString('en-US', { month: 'long' })} ${first.getDate()}–${last.getDate()}`;
  })();

  return (
    <div className="workspace-page overview-page">
      <header className="overview-heading">
        <div>
          <h1>{greeting()}, {displayName}</h1>
          <p>Here's what's happening in your space today.</p>
        </div>
        <div className="overview-heading-actions">
          <div className="overview-date">
            <strong>{todayLabel}</strong>
            <span>{currentDate.getFullYear()} · Personal space</span>
          </div>
          <div className="overview-quick-add">
            <button type="button" className="overview-quick-button" aria-expanded={quickAddOpen} onClick={() => setQuickAddOpen((open) => !open)}>
              <UilPlus size="14" /> Quick Add
            </button>
            {quickAddOpen && (
              <div className="overview-quick-menu">
                <button type="button" onClick={() => { setTaskFormOpen(true); setQuickAddOpen(false); }}>New Task</button>
                <button type="button" onClick={() => navigate('/planner?view=calendar&createEvent=1')}>New Event</button>
                <button type="button" onClick={() => navigate('/budget?newTransaction=1')}>Add Transaction</button>
              </div>
            )}
          </div>
        </div>
      </header>

      {pageError && <p className="overview-alert" role="alert">{pageError}<button type="button" onClick={() => setPageError('')}>Dismiss</button></p>}

      <section className="overview-brief overview-panel">
        <div className="overview-brief-main">
          <div className="overview-brief-title"><img src={assistantIcon} alt="" aria-hidden="true" /><h2>Your daily brief</h2><span>Avenor AI</span></div>
          <p className="overview-brief-lead">A clear plan. A little breathing room.</p>
          <p className="overview-brief-summary">
            {todayTasks.length} tasks today{upcomingEvents[0] ? ` · ${upcomingEvents[0].title} at ${timeText(upcomingEvents[0].start_time) || 'today'}` : ''} · Focus plan ready to review.
          </p>
          <div className="overview-brief-links">
            <button type="button" onClick={() => navigate('/ai-assistant')}>View full brief</button>
            <button type="button" onClick={refreshBrief} disabled={briefRefreshing} aria-busy={briefRefreshing}>Refresh summary</button>
          </div>
        </div>
        <div className="overview-brief-aside">
          <span>Connected to your space · Updated just now</span>
          <p className="overview-brief-callout">Start with your focus plan. Leave a 30-minute buffer before {upcomingEvents[0]?.title || 'your next event'}.</p>
        </div>
        <button type="button" className="overview-brief-assistant" onClick={() => navigate('/ai-assistant')}>Open AI Assistant <UilArrowRight size="14" /></button>
      </section>

      <div className="overview-grid">
        <section className="overview-panel overview-tasks">
          <header className="overview-panel-header">
            <h2>My tasks</h2>
            <span><b>{completedWeek}</b> of {weekTasks.length} completed</span>
          </header>
          <nav className="overview-task-tabs" aria-label="Task filters">
            {[
              ['today', 'Today'],
              ['upcoming', 'Upcoming'],
              ['overdue', 'Overdue'],
            ].map(([key, label]) => (
              <button type="button" key={key} className={taskTab === key ? 'is-active' : ''} onClick={() => setTaskTab(key)}>{label}</button>
            ))}
          </nav>
          <div className="overview-task-list" aria-busy={tasksBusy}>
            {tasksBusy && !sourceTasks.length && <p className="overview-empty">Loading tasks…</p>}
            {!tasksBusy && visibleTasks.length === 0 && <p className="overview-empty">No {taskTab === 'today' ? 'tasks due today' : taskTab === 'upcoming' ? 'upcoming tasks' : 'overdue tasks'}.</p>}
            {visibleTasks.slice(0, 6).map((task) => {
              const isDone = isTaskDone(task);
              const categoryId = task.category_id ?? task.category?.id ?? task.category;
              const category = categories.find((item) => String(item.id) === String(categoryId));
              const priority = priorityName(task.priority) || 'medium';
              const taskBoardId = task.board_id ?? task.board?.id ?? task.board;
              const boardName = boards.find((board) => String(board.id) === String(taskBoardId))?.name
                || (String(taskBoardId) === String(activeBoard?.id) ? activeBoard?.name : '');
              return (
                <article className={`overview-task${isDone ? ' is-complete' : ''}`} key={task.id}>
                  <button type="button" className={`overview-task-check${isDone ? ' checked' : ''}`} aria-label={isDone ? `Reopen ${task.title}` : `Complete ${task.title}`} onClick={() => toggleTask(task)}>
                    {isDone && <UilCheck size="13" />}
                  </button>
                  <div className="overview-task-copy">
                    <strong>
                      <Link
                        className="overview-task-link"
                        to={`/kanban?board=${taskBoardId ?? ''}`}
                      >
                        {task.title}
                      </Link>
                    </strong>
                    <span>
                      {category?.name || task.category_name || 'No category'} · {priority[0].toUpperCase() + priority.slice(1)} priority
                      {boardName ? ` · ${boardName}` : ''}
                    </span>
                  </div>
                  <time>{task.due_date === todayKey ? 'Today' : task.due_date || 'No date'}</time>
                </article>
              );
            })}
          </div>
          <footer className="overview-panel-footer">
            <button type="button" className="overview-link" onClick={() => setTaskFormOpen(true)}><UilPlus size="14" /> Add task</button>
            <button type="button" className="overview-link" onClick={() => navigate('/kanban')}>View all tasks <UilArrowRight size="14" /></button>
          </footer>
        </section>

        <section className="overview-panel overview-events">
          <header className="overview-panel-header">
            <h2>Upcoming events</h2>
            <button type="button" className="overview-link" onClick={() => navigate('/planner?view=calendar&createEvent=1')}><UilPlus size="13" /> Add event</button>
          </header>
          <p className="overview-panel-subtitle">A little space for what’s next.</p>
          {eventError && <p className="overview-inline-error" role="alert">{eventError}</p>}
          <div className="overview-event-list">
            {!upcomingEvents.length && !eventError && <p className="overview-empty">Nothing scheduled yet.</p>}
            {upcomingEvents.map((event) => {
              const date = formatEventDate(event.event_date);
              return (
                <button type="button" className="overview-event" key={event.id} onClick={() => setSelectedEvent(event)}>
                  <span className="overview-event-date">
                    <small>{date?.month || 'DATE'}</small>
                    <strong>{date?.day || '—'}</strong>
                  </span>
                  <span className="overview-event-copy">
                    <strong>{event.title}</strong>
                    <span>{event.event_date === todayKey ? 'Today' : new Date(`${event.event_date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' })} · {formatEventTime(event)}</span>
                    <small>{event.category_name || event.category?.name || 'No category'} · {event.location || 'No location'}</small>
                  </span>
                </button>
              );
            })}
          </div>
          {upcomingEvents[0] && (
            <div className="overview-reminder">
              <strong><UilClock size="14" /> A moment to prepare</strong>
              <span>{reminderText ? `Your reminder is set for ${reminderText}.` : 'Take a few minutes to prepare for what’s next.'}</span>
            </div>
          )}
          <button type="button" className="overview-link overview-calendar-link" onClick={() => navigate('/planner?view=calendar')}>View Calendar <UilArrowRight size="14" /></button>
        </section>

        <section className="overview-panel overview-budget">
          <header className="overview-panel-header">
            <h2>Budget overview</h2>
            <span className="overview-month">{monthLabel}</span>
          </header>
          {budgetError && <p className="overview-inline-error" role="alert">{budgetError}</p>}
          <div className="overview-budget-values">
            <div><span>Current balance</span><strong>{summary ? formatCurrency(balance) : '—'}</strong></div>
            <div><span>Income <b className="income-arrow">↗</b></span><strong>{summary ? formatCurrency(income) : '—'}</strong></div>
            <div><span>Expenses <b className="expense-arrow">↘</b></span><strong>{summary ? formatCurrency(expense) : '—'}</strong></div>
          </div>
          <div className="overview-budget-progress-label"><span>Expenses as a share of income</span><strong>{summary ? `${expenseShare.toFixed(1)}%` : '—'}</strong></div>
          <div className="overview-progress"><span style={{ width: `${Math.min(expenseShare, 100)}%` }} /></div>
          <button type="button" className="overview-link" onClick={() => navigate('/budget')}>View Budget <UilArrowRight size="14" /></button>
        </section>

        <section className="overview-panel overview-week">
          <h2>Weekly progress</h2>
          <div className="overview-week-total"><strong>{completedWeek}</strong><span>of {weekTasks.length} tasks completed</span></div>
          <div className="overview-progress"><span style={{ width: `${weekProgress}%` }} /></div>
          <div className="overview-week-caption"><span>{weekLabel}</span><strong>{weekProgress}%</strong></div>
          <p>Small steps. Meaningful momentum.</p>
        </section>
      </div>

      {taskFormOpen && (
        <TaskForm
          date={todayKey}
          statuses={statuses}
          categories={categories}
          boardName={activeBoard?.name || 'No board selected'}
          onClose={() => setTaskFormOpen(false)}
          onSubmit={saveTask}
        />
      )}
      {eventForm && (
        <EventForm
          date={eventForm.event?.event_date || todayKey}
          event={eventForm.event}
          categories={categories}
          onClose={() => setEventForm(null)}
          onSubmit={saveEvent}
        />
      )}
      {selectedEvent && (
        <div className="modal-backdrop overview-event-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setSelectedEvent(null)}>
          <div className="overview-event-modal" role="dialog" aria-modal="true" aria-label={`Event details: ${selectedEvent.title}`}>
            <EventDetails
              event={selectedEvent}
              categories={categories}
              statuses={statuses}
              onClose={() => setSelectedEvent(null)}
              onEdit={(event) => { setSelectedEvent(null); setEventForm({ event }); }}
              onDelete={(event) => { setSelectedEvent(null); setEventToDelete(event); }}
            />
          </div>
        </div>
      )}
      {eventToDelete && (
        <ConfirmModal
          title="Delete event?"
          message={`Delete "${eventToDelete.title}"?`}
          onClose={() => setEventToDelete(null)}
          onConfirm={confirmDeleteEvent}
        />
      )}
    </div>
  );
}
