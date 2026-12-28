import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { UilAngleLeft, UilAngleRight, UilCalendarAlt, UilEditAlt, UilTrashAlt, UilPlus, UilArrowRight, UilSearch, UilBars, UilFileAlt, UilUser } from '@iconscout/react-unicons';
import CalendarGrid from '../components/calendar/CalendarGrid';
import { useTaskContext } from '../context/TaskContext';
import useCalendar from '../hooks/useCalendar';
import { isWithinWindow, snapTime, windowLabel } from '../utils/schedulingRules';
import useHolidays from '../hooks/useHolidays';
import useCalendarSettings from '../hooks/useCalendarSettings';
import { tasksByDate, useFilteredTasks } from '../hooks/useTasks';
import TaskForm from '../components/tasks/TaskForm';
import ConfirmModal from '../components/common/ConfirmModal';
import CalendarEventDetails from '../components/calendar/CalendarEventDetails';
import { dateKey } from '../utils/dateUtils';
import { taskIsCompleted } from '../utils/taskStatus';
import { createEvent, createReminder, deleteEvent, getEvents, updateEvent } from '../api/eventsApi';
import { syncGoogleCalendarInBackground } from '../utils/googleSync';
import { getTask, TASK_FIELDS } from '../api/tasksApi';
import { syncRecurringRule } from '../api/recurringApi';
import EventForm from '../components/calendar/EventForm';
import EventDetails from '../components/calendar/EventDetails';

const CALENDAR_VIEWS = [{ key: 'day', label: 'Day' }, { key: 'week', label: 'Week' }, { key: 'month', label: 'Month' }];
const HOUR_VIEWS = ['hour', '4hours'];

const statusName = (task, statuses) => task.status_name || statuses.find((item) => String(item.id) === String(task.status_id ?? task.status?.id ?? task.status))?.name || task.status?.name || 'Unknown status';
const categoryName = (task, categories) => task.category_name || categories.find((item) => String(item.id) === String(task.category_id ?? task.category?.id ?? task.category))?.name || task.category?.name || 'No category';
const categoryColor = (task, categories) => task.category_color || task.category?.color || task.category?.color_code ||
  categories.find((item) => String(item.id) === String(task.category_id ?? task.category?.id ?? task.category))?.color ||
  categories.find((item) => String(item.id) === String(task.category_id ?? task.category?.id ?? task.category))?.color_code || '';
const isDone = (task, statuses) => taskIsCompleted(task, statuses);

const eventMinutes = (value) => {
  const [hours, minutes] = String(value || '0:0').split(':').map(Number);
  return (hours || 0) * 60 + (minutes || 0);
};

const formatEventMinutes = (total) =>
  `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

function calendarDateLabel(view, date, days) {
  if (view === 'month') return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  if (view !== 'week') {
    return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }

  const first = days[0];
  const last = days[days.length - 1];
  const firstMonth = first.toLocaleDateString('en-US', { month: 'long' });
  const lastMonth = last.toLocaleDateString('en-US', { month: 'long' });
  if (first.getFullYear() === last.getFullYear() && first.getMonth() === last.getMonth()) {
    return `${firstMonth} ${first.getDate()}–${last.getDate()}, ${last.getFullYear()}`;
  }
  if (first.getFullYear() === last.getFullYear()) {
    return `${firstMonth} ${first.getDate()} – ${lastMonth} ${last.getDate()}, ${last.getFullYear()}`;
  }
  return `${firstMonth} ${first.getDate()}, ${first.getFullYear()} – ${lastMonth} ${last.getDate()}, ${last.getFullYear()}`;
}

export default function PlannerPage() {
  const {
    tasks, overdueTasks, calendarTasks, statuses, categories, priorities, loading, loadTasks, loadCalendarTasks,
    createTask, updateTask, setTaskStatus, deleteTask,
  } = useTaskContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const showCalendar = searchParams.get('view') === 'calendar';
  const [calendarView, setCalendarView] = useState('week');
  const [selectedTask, setSelectedTask] = useState(null);
  const [selectedHour, setSelectedHour] = useState(new Date().getHours());
  const [selectedBlock, setSelectedBlock] = useState(Math.floor(new Date().getHours() / 4));
  const { week, days, shiftWeek, resetToToday, goToDate, todayKey } = useCalendar(calendarView);
  const calendarSettings = useCalendarSettings();
  const preferences = calendarSettings.settings.preferences;
  const windowError = `You can schedule tasks up to ${windowLabel(preferences.schedulingWeeks)} ahead. Change this in Settings → Preferences.`;
  const holidays = useHolidays(days, calendarSettings.settings.calendars.holidaysEnabled);
  const [modalDate, setModalDate] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [taskToDelete, setTaskToDelete] = useState(null);
  const [events, setEvents] = useState([]);
  const [googleSyncVersion, setGoogleSyncVersion] = useState(0);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [eventForm, setEventForm] = useState(null); // { event?, date? }
  const [eventToDelete, setEventToDelete] = useState(null);
  const [metadataMenu, setMetadataMenu] = useState(null);
  const handledEventParam = useRef(null);
  const [filters, setFilters] = useState({ search: '', status: '', category: '', priority: '', ordering: 'due_date' });
  const [error, setError] = useState('');
  const filteredTasks = useFilteredTasks(tasks, filters);
  const filteredCalendarTasks = useFilteredTasks(calendarTasks, filters);
  const overdueTaskIds = new Set(overdueTasks.filter((task) => !isDone(task, statuses)).map((task) => String(task.id)));
  const calendarTasksByDate = tasksByDate(filteredCalendarTasks.map((task) => ({
    ...task,
    overdue: overdueTaskIds.has(String(task.id)),
    completed: isDone(task, statuses),
    categoryColor: categoryColor(task, categories),
  })));

  const eventCategoryColor = (event) => {
    const match = categories.find((item) => String(item.id) === String(event.category_id));
    return match?.color || '';
  };
  const eventsByDate = events.reduce((acc, event) => {
    const startKey = event.event_date;
    if (!startKey) return acc;
    const entry = { ...event, categoryColor: eventCategoryColor(event) };
    const endKey = event.end_date && event.end_date >= startKey ? event.end_date : startKey;
    const cursor = new Date(`${startKey}T00:00:00`);
    const limit = new Date(`${endKey}T00:00:00`);
    if (Number.isNaN(cursor.getTime()) || Number.isNaN(limit.getTime())) {
      (acc[startKey] ||= []).push(entry);
      return acc;
    }
    for (let dayCount = 0; cursor <= limit && dayCount < 60; dayCount += 1) {
      const key = dateKey(cursor);
      (acc[key] ||= []).push(entry);
      cursor.setDate(cursor.getDate() + 1);
    }
    return acc;
  }, {});
  Object.values(eventsByDate).forEach((list) =>
    list.sort((a, b) => {
      const aIsAllDay = !a.start_time && !a.end_time;
      const bIsAllDay = !b.start_time && !b.end_time;
      if (aIsAllDay !== bIsAllDay) return aIsAllDay ? -1 : 1;
      return String(a.start_time || '').localeCompare(String(b.start_time || ''));
    })
  );
  const calendarHeading = calendarDateLabel(calendarView, week, days);
  const mobileAgendaDays = calendarView === 'month'
    ? days.filter((day) => day.getMonth() === week.getMonth() && day.getFullYear() === week.getFullYear())
    : calendarView === 'week' ? days : [];

  function agendaEntriesFor(day) {
    const key = dateKey(day);
    const tasksForDay = (calendarTasksByDate[key] || []).map((task) => ({
      item: task,
      kind: 'task',
      time: (task.due_time || '09:00').slice(0, 5),
      label: statusName(task, statuses),
    }));
    const eventsForDay = (eventsByDate[key] || []).map((event) => ({
      item: event,
      kind: 'event',
      time: event.start_time ? event.start_time.slice(0, 5) : 'All day',
      label: event.category_name || 'Event',
    }));
    return [...tasksForDay, ...eventsForDay].sort((a, b) => a.time.localeCompare(b.time));
  }

  useEffect(() => {
    const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''));
    loadTasks({ ...params, fields: TASK_FIELDS.card }).catch((requestError) => {
      console.error('Failed to load planner tasks:', requestError);
    });
  }, [filters, googleSyncVersion, loadTasks]);

  useEffect(() => {
    loadCalendarTasks(calendarView, dateKey(week)).catch((requestError) => {
      console.error('Failed to load calendar tasks:', requestError);
    });
  }, [calendarView, googleSyncVersion, week, loadCalendarTasks]);

  const loadEvents = useCallback(async () => {
    try {
      setEvents(await getEvents());
    } catch (requestError) {
      console.error('Failed to load calendar events:', requestError);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [googleSyncVersion, loadEvents]);

  // The calendar view is the other place that needs the Google connection:
  // sync runs in the background on entry and the connect prompt reopens when
  // the connection is missing or expired.
  useEffect(() => {
    syncGoogleCalendarInBackground({
      onSynced: () => setGoogleSyncVersion((version) => version + 1),
      onError: (requestError) => console.error('Google Calendar sync failed:', requestError),
    });
  }, []);

  // Deep link from global search: /planner?view=calendar&event={id} jumps to the
  // event's date and opens its details panel once the events have loaded.
  const eventParam = searchParams.get('event');
  useEffect(() => {
    if (!eventParam || handledEventParam.current === eventParam || !events.length) return;
    const match = events.find((event) => String(event.id) === String(eventParam));
    if (!match) return;
    handledEventParam.current = eventParam;
    if (match.event_date) resetToToday(match.event_date);
    setSelectedEvent(match);
  }, [eventParam, events, resetToToday]);

  useEffect(() => {
    if (searchParams.get('createEvent') !== '1') return;
    setEventForm({ date: dateKey(new Date()), event: null, clickTime: null });
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('createEvent');
      return next;
    }, { replace: true });
  }, [searchParams, setSearchParams]);

  const openCreate = (date = todayKey()) => {
    if (!isWithinWindow(date, preferences.schedulingWeeks)) {
      setError(windowError);
      return;
    }
    setError('');
    setEditingTask(null);
    setModalDate(date);
  };
  const selectCalendarDate = (date, clickTime = null) => {
    if (calendarView === 'month') {
      goToDate(date);
      setCalendarView('day');
      return;
    }
    // Open event form instead of task form
    openEventForm(date, null);
  };
  const openEdit = (task) => { setEditingTask(task); setModalDate(task.due_date || todayKey()); };
  const closeModal = () => { setModalDate(null); setEditingTask(null); };
  const selectTask = (task) => {
    setSelectedTask(task);
    setSelectedEvent(null);
  };
  const selectEvent = (event) => {
    setSelectedEvent(event);
    setSelectedTask(null);
  };

  async function moveTask(task, dueDate, requestedTime) {
    const dueTime = snapTime(requestedTime, preferences.intervals);
    if (!isWithinWindow(dueDate, preferences.schedulingWeeks)) {
      setError(windowError);
      return;
    }
    if (task.due_date === dueDate && (task.due_time || '09:00').slice(0, 5) === dueTime) return;
    setError('');
    try {
      await updateTask(task.id, {
        title: task.title,
        description: task.description || '',
        due_date: dueDate,
        due_time: dueTime,
        priority: task.priority || 'medium',
        status_id: task.status_id ?? task.status?.id ?? task.status,
        category_id: task.category_id ?? task.category?.id ?? task.category ?? '',
      });
    } catch (requestError) {
      console.error('Failed to move planner task:', requestError);
    }
  }

  /** Moves a calendar event to another date/time, mirroring moveTask. */
  async function moveEvent(event, eventDate, requestedTime, view) {
    if (!event?.id || !eventDate) return;
    setError('');
    const payload = { event_date: eventDate };

    // Multi-day events keep their length: shift end_date by the same delta.
    if (event.end_date && event.end_date !== event.event_date) {
      const spanDays = Math.round(
        (new Date(`${event.end_date}T00:00:00`) - new Date(`${event.event_date}T00:00:00`)) / 86400000
      );
      if (Number.isFinite(spanDays)) {
        const movedEnd = new Date(`${eventDate}T00:00:00`);
        movedEnd.setDate(movedEnd.getDate() + spanDays);
        payload.end_date = dateKey(movedEnd);
      }
    }

    // Timed events get the drop time in time-based views; month cells carry no
    // meaningful time, so the event keeps its schedule there. All-day events
    // only change their date. Overnight events (end <= start) keep both times.
    const startMin = eventMinutes(event.start_time);
    const endMin = eventMinutes(event.end_time);
    const overnight = Boolean(event.end_time) && endMin <= startMin;
    if (event.start_time && !overnight && view !== 'month') {
      const startTime = snapTime(requestedTime, preferences.intervals);
      payload.start_time = startTime;
      if (event.end_time) {
        const [hours, minutes] = startTime.split(':').map(Number);
        payload.end_time = formatEventMinutes(hours * 60 + minutes + (endMin - startMin));
      }
    }

    const unchanged = event.event_date === eventDate
      && (!payload.start_time || (event.start_time || '').slice(0, 5) === payload.start_time)
      && (!payload.end_time || (event.end_time || '').slice(0, 5) === payload.end_time)
      && (!payload.end_date || payload.end_date === event.end_date);
    if (unchanged) return;

    try {
      const saved = await updateEvent(event.id, payload);
      if (saved?.id) {
        setEvents((current) => current.map((item) => (String(item.id) === String(saved.id) ? { ...item, ...saved } : item)));
      }
      await loadEvents();
    } catch (requestError) {
      setError(requestError.message || 'Unable to move this event.');
    }
  }

  async function advanceTaskStatus(task) {
    const currentId = task.status_id ?? task.status?.id ?? task.status;
    const currentIndex = statuses.findIndex((status) => String(status.id) === String(currentId));
    const nextStatus = statuses[currentIndex + 1];
    if (!nextStatus) return;

    setError('');
    try {
      await setTaskStatus(task.id, nextStatus.name);
      syncGoogleCalendarInBackground({
        onSynced: () => setGoogleSyncVersion((version) => version + 1),
      });
    } catch (requestError) {
      console.error('Failed to update planner task status:', requestError);
    }
  }

  const REMINDER_OFFSETS = { at_time: 0, '15m': 15, '10m': 10, '1h': 60, '1d': 1440 };

  /** Best-effort reminder scheduling; the backend rejects past notify_at times. */
  async function scheduleReminder({ type, taskId, eventId, base, reminders, title }) {
    if (!base || !reminders || reminders.length === 0) return;
    await Promise.all(
      reminders.map((reminder) => {
        const offset = REMINDER_OFFSETS[reminder];
        if (offset === undefined) return Promise.resolve();
        const notifyAt = new Date(new Date(base).getTime() - offset * 60000);
        if (notifyAt <= new Date()) return Promise.resolve();
        return createReminder({
          type,
          taskId,
          eventId,
          notifyAt: notifyAt.toISOString(),
          title,
        }).catch(() => {
          // A past or duplicate reminder must not fail the save itself.
        });
      })
    );
  }

  async function saveTask(rawPayload) {
    if (!isWithinWindow(rawPayload.due_date, preferences.schedulingWeeks)) {
      throw new Error(windowError);
    }
    const { recurrence_rule: recurrenceRule, recurrence_rule_id: recurrenceRuleId, ...restPayload } = rawPayload;
    const payload = restPayload.due_time
      ? { ...restPayload, due_time: snapTime(restPayload.due_time, preferences.intervals) }
      : restPayload;
    setError('');
    const saved = editingTask
      ? await updateTask(editingTask.id, payload)
      : await createTask(payload);
    const taskId = saved?.id || editingTask?.id;
    if (taskId && (recurrenceRule || editingTask)) {
      await syncRecurringRule(taskId, recurrenceRule, recurrenceRuleId).catch((ruleError) => {
        setError(`Task saved, but the repeat rule failed: ${ruleError.message}`);
      });
    }
    const reminderBase = saved?.due_date
      ? `${saved.due_date}T${(saved.due_time || rawPayload.due_time || '09:00').slice(0, 5)}:00`
      : null;
    await scheduleReminder({
      type: 'task_reminder',
      taskId: saved?.id,
      base: reminderBase,
      reminders: rawPayload.reminders,
      title: saved?.title || rawPayload.title,
    });
    syncGoogleCalendarInBackground({
      onSynced: () => setGoogleSyncVersion((version) => version + 1),
      onError: (syncError) => console.error('Task saved, but Google Calendar sync failed:', syncError),
    });
    closeModal();
  }

  const openEventForm = (date = todayKey(), event = null, clickTime = null) => {
    setEventForm({ date, event, clickTime });
  };

  async function saveEvent(rawPayload) {
    setError('');
    const payload = {
      title: rawPayload.title.trim(),
      description: rawPayload.description || '',
      location: rawPayload.location || '',
      event_date: rawPayload.event_date,
      ...(rawPayload.end_date && rawPayload.end_date > rawPayload.event_date ? { end_date: rawPayload.end_date } : {}),
      start_time: rawPayload.start_time || null,
      end_time: rawPayload.end_time || null,
      category_id: rawPayload.category_id === '' ? null : rawPayload.category_id,
    };
    const saved = eventForm?.event?.id
      ? await updateEvent(eventForm.event.id, payload)
      : await createEvent(payload);
    // Show the saved event immediately — same pattern as task creation, which
    // merges the backend response into state instead of waiting for a refetch.
    if (saved?.id) {
      setEvents((current) => {
        const exists = current.some((item) => String(item.id) === String(saved.id));
        return exists
          ? current.map((item) => (String(item.id) === String(saved.id) ? { ...item, ...saved } : item))
          : [...current, saved];
      });
    }
    const reminderBase = saved?.event_date
      ? `${saved.event_date}T${(saved.start_time || '00:00').slice(0, 5)}:00`
      : null;
    await scheduleReminder({
      type: 'event_reminder',
      eventId: saved?.id,
      base: reminderBase,
      reminders: rawPayload.reminders,
      title: saved?.title || payload.title,
    });
    setEventForm(null);
    syncGoogleCalendarInBackground({
      onSynced: () => {
        setGoogleSyncVersion((version) => version + 1);
        loadEvents();
      },
      onError: (syncError) => {
        console.error('Event saved, but Google Calendar sync failed:', syncError);
        loadEvents();
      },
    });
    loadEvents();
  }

  async function confirmRemoveEvent() {
    try {
      setError('');
      await deleteEvent(eventToDelete.id);
      setEventToDelete(null);
      setSelectedEvent(null);
      syncGoogleCalendarInBackground({
        onSynced: () => setGoogleSyncVersion((version) => version + 1),
        onError: (syncError) => console.error('Event deleted, but Google Calendar sync failed:', syncError),
      });
      await loadEvents();
    } catch (requestError) {
      console.error('Failed to delete calendar event:', requestError);
    }
  }

  async function removeTask(task) {
    // Re-check the task still exists before asking for confirmation — a stale
    // card (e.g. an occurrence removed elsewhere) must not open the modal.
    try {
      const fresh = await getTask(task.id);
      setTaskToDelete(fresh?.id ? fresh : task);
    } catch (requestError) {
      if (requestError?.status === 404) {
        deleteTask(task.id).catch(() => {});
        setError('This task was already deleted.');
        return;
      }
      setTaskToDelete(task);
    }
  }

  async function confirmRemoveTask() {
    try {
      setError('');
      await deleteTask(taskToDelete.id);
      setTaskToDelete(null);
    } catch (requestError) {
      setError(requestError.message || 'Unable to delete this task.');
    }
  }

  const columns = statuses.length ? statuses : [
    { id: 'inbox', name: 'Inbox' }, { id: 'planned', name: 'Planned' }, { id: 'progress', name: 'In progress' },
    { id: 'approval', name: 'Needs approval' }, { id: 'done', name: 'Done' },
  ];
  const tasksForColumn = (status) => filteredTasks.filter((task) => String(task.status_id ?? task.status?.id ?? task.status) === String(status.id) || statusName(task, statuses).toLowerCase() === status.name.toLowerCase());

  if (showCalendar) return <div className="planner-layout calendar-layout">
    <section className="calendar-area">
      <header className="calendar-head">
        <h1>Calendar</h1>
        <div className="calendar-head-actions">
          <label className="calendar-granularity">
            <span className="sr-only">Hour detail</span>
            <select className="calendar-view-select" value={HOUR_VIEWS.includes(calendarView) ? calendarView : ''} onChange={(event) => { setCalendarView(event.target.value || 'week'); }}>
              <option value="">All day</option>
              <option value="hour">1 hour</option>
              <option value="4hours">4 hours</option>
            </select>
          </label>
          {calendarView === 'hour' && (
            <label className="calendar-granularity">
              <span className="sr-only">Select hour</span>
              <select className="calendar-view-select" value={selectedHour} onChange={(event) => setSelectedHour(Number(event.target.value))}>
                {Array.from({ length: 24 }, (_, hour) => <option key={hour} value={hour}>{String(hour).padStart(2, '0')}:00</option>)}
              </select>
            </label>
          )}
          {calendarView === '4hours' && (
            <label className="calendar-granularity">
              <span className="sr-only">Select four-hour interval</span>
              <select className="calendar-view-select" value={selectedBlock} onChange={(event) => setSelectedBlock(Number(event.target.value))}>
                {Array.from({ length: 6 }, (_, block) => <option key={block} value={block}>{String(block * 4).padStart(2, '0')}:00 - {String((block + 1) * 4).padStart(2, '0')}:00</option>)}
              </select>
            </label>
          )}
          <button className="new-task-button" onClick={() => openEventForm()}><UilPlus size="16" /> New event</button>
          <button className="ghost-button" onClick={() => openCreate()}>New task</button>
        </div>
      </header>

      <div className="calendar-toolbar">
        <div className="toolbar-left">
          <button className="today-button" onClick={resetToToday}>Today</button>
          <button className="round-button" aria-label="Previous period" onClick={() => shiftWeek(-1)}><UilAngleLeft size="18" /></button>
          <h2><UilCalendarAlt size="16" />{calendarHeading}</h2>
          <button className="round-button" aria-label="Next period" onClick={() => shiftWeek(1)}><UilAngleRight size="18" /></button>
        </div>
        <div className="calendar-view-tabs">
          {CALENDAR_VIEWS.map(({ key, label }) => (
            <button key={key} type="button" className={calendarView === key ? 'selected' : ''} onClick={() => setCalendarView(key)}>{label}</button>
          ))}
        </div>
      </div>

      {calendarView === 'week' && (
        <nav className="calendar-mobile-week-strip" aria-label="Select a day">
          {days.map((day) => (
            <button
              type="button"
              key={dateKey(day)}
              className={dateKey(day) === dateKey(week) ? 'selected' : ''}
              onClick={() => goToDate(dateKey(day))}
              aria-current={dateKey(day) === dateKey(week) ? 'date' : undefined}
            >
              <span>{day.toLocaleDateString('en-US', { weekday: 'short' })}</span>
              <strong>{day.getDate()}</strong>
            </button>
          ))}
        </nav>
      )}

      {error && <p className="form-error">{error}</p>}

      <div className={`calendar-stage${selectedTask || selectedEvent ? ' with-details' : ''}`}>
        <CalendarGrid days={days} holidays={holidays} workingHours={calendarSettings.settings.hours} tasksByDate={calendarTasksByDate} eventsByDate={eventsByDate} onSelectDate={selectCalendarDate} onSelectTask={selectTask} onSelectEvent={selectEvent} onMoveTask={moveTask} onMoveEvent={moveEvent} onAdvanceTaskStatus={advanceTaskStatus} statuses={statuses} categories={categories} view={calendarView} selectedHour={selectedHour} selectedBlock={selectedBlock} selectedTaskId={selectedTask?.id} selectedEventId={selectedEvent?.id} />
        {selectedTask && (
          <CalendarEventDetails
            task={selectedTask}
            statuses={statuses}
            categories={categories}
            onClose={() => setSelectedTask(null)}
            onEdit={(task) => { setSelectedTask(null); openEdit(task); }}
            onDelete={(task) => { setSelectedTask(null); removeTask(task); }}
          />
        )}
        {selectedEvent && (
          <EventDetails
            event={selectedEvent}
            categories={categories}
            statuses={statuses}
            onClose={() => setSelectedEvent(null)}
            onEdit={(event) => { setSelectedEvent(null); openEventForm(event.event_date, event); }}
            onDelete={(event) => { setSelectedEvent(null); setEventToDelete(event); }}
          />
        )}
      </div>

      {mobileAgendaDays.length > 0 && (
        <section className={`calendar-mobile-agenda calendar-mobile-agenda-${calendarView}`} aria-label={`${calendarView} agenda`}>
          <h2>{calendarView === 'month' ? `${week.toLocaleDateString('en-US', { month: 'long' })} agenda` : 'Week agenda'}</h2>
          {mobileAgendaDays.map((day) => {
            const entries = agendaEntriesFor(day);
            if (calendarView === 'month' && !entries.length) return null;
            return (
              <section className="calendar-agenda-day" key={dateKey(day)}>
                <h3>{day.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
                {entries.length ? entries.map(({ item, kind, time, label }) => (
                  <button
                    type="button"
                    className={`calendar-agenda-item ${kind}`}
                    key={`${kind}-${item.id}`}
                    style={{ '--category-color': item.categoryColor || 'var(--color-accent)' }}
                    onClick={() => (kind === 'event' ? selectEvent(item) : selectTask(item))}
                  >
                    <time>{time}</time>
                    <span>
                      <strong>{item.title}</strong>
                      <small>{label}</small>
                    </span>
                  </button>
                )) : <p className="calendar-agenda-empty">Nothing scheduled</p>}
              </section>
            );
          })}
        </section>
      )}

      <div className="calendar-legend">
        <span className="calendar-legend-item"><i className="calendar-legend-dot task" />Tasks</span>
        <span className="calendar-legend-item"><i className="calendar-legend-dot event" />Events</span>
        {statuses.map((status) => (
          <span className="calendar-legend-item" key={status.id}>
            <i className="calendar-legend-dot" style={{ background: status.color || 'var(--color-secondary)' }} />
            {status.name}
          </span>
        ))}
        <strong>Drag tasks and events to another date or time</strong>
      </div>
    </section>
  {modalDate && <TaskForm date={modalDate} task={editingTask} statuses={statuses} categories={categories} onClose={closeModal} onSubmit={saveTask} />}
  {eventForm && <EventForm date={eventForm.date} event={eventForm.event} categories={categories} clickTime={eventForm.clickTime} onClose={() => setEventForm(null)} onSubmit={saveEvent} />}
  {taskToDelete && <ConfirmModal key={taskToDelete.id} title="Delete task?" message={`Delete "${taskToDelete.title}"?`} onClose={() => setTaskToDelete(null)} onConfirm={confirmRemoveTask} />}
  {eventToDelete && <ConfirmModal key={eventToDelete.id} title="Delete event?" message={`Delete "${eventToDelete.title}"?`} onClose={() => setEventToDelete(null)} onConfirm={confirmRemoveEvent} />}
  </div>;

  return <div className="workspace-page">
    <section className="board-heading">
      <div><h1>My task board</h1><p>A clearer day starts here. Plan it, delegate it, get it done.</p></div>
      <div className="board-heading-actions">
        <span className="collaborators" aria-label="User account"><UilUser size="14" /></span>
        <div className="metadata-menu">
          <button className="metadata-button" onClick={() => setMetadataMenu(metadataMenu === 'statuses' ? null : 'statuses')}>Statuses <UilPlus size="14" /></button>
          {metadataMenu === 'statuses' && <div className="metadata-list"><strong>Statuses</strong>{statuses.length ? statuses.map((status) => <span key={status.id}>{status.name}</span>) : <span>No statuses</span>}</div>}
        </div>
        <div className="metadata-menu">
          <button className="metadata-button" onClick={() => setMetadataMenu(metadataMenu === 'categories' ? null : 'categories')}>Categories <UilPlus size="14" /></button>
          {metadataMenu === 'categories' && <div className="metadata-list"><strong>Categories</strong>{categories.length ? categories.map((category) => <span key={category.id}>{category.name}</span>) : <span>No categories</span>}</div>}
        </div>
        <button className="new-task-button" onClick={() => openCreate()}><UilPlus size="16" /> New task</button>
      </div>
    </section>
    <div className="board-tabs"><button className="selected"><UilBars size="16" />Board</button><button><UilFileAlt size="16" />List</button><a href="/planner?view=calendar"><UilCalendarAlt size="16" />Calendar</a><div className="board-tools"><label className="board-search"><UilSearch size="15" /><input className="board-control" value={filters.search} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Search tasks" /></label><select className="board-control" value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))} aria-label="Filter by status"><option value="">All statuses</option>{statuses.map((status) => <option value={status.id} key={status.id}>{status.name}</option>)}</select><select className="board-control" value={filters.category} onChange={(event) => setFilters((current) => ({ ...current, category: event.target.value }))} aria-label="Filter by category"><option value="">All categories</option>{categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select><select className="board-control" value={filters.priority} onChange={(event) => setFilters((current) => ({ ...current, priority: event.target.value }))} aria-label="Filter by priority"><option value="">All priorities</option>{priorities.map((priority) => <option value={priority} key={priority}>{priority}</option>)}</select><select className="board-control" value={filters.ordering} onChange={(event) => setFilters((current) => ({ ...current, ordering: event.target.value }))} aria-label="Sort tasks"><option value="due_date">Due date</option><option value="-created_at">Newest</option><option value="priority">Priority</option></select></div></div>
    {error && <p className="form-error">{error}</p>}
    <div className="board-columns">
      {columns.map((status) => <section className="board-column" key={status.id}>
        <div className="column-heading"><span className="status-dot" /> <strong>{status.name}</strong><b>{tasksForColumn(status).length}</b><button>•••</button><button onClick={() => openCreate()}>+</button></div>
        <div className="column-cards">
          {loading && <p className="muted">Loading tasks...</p>}
          {!loading && tasksForColumn(status).map((task) => <article className={`board-card${overdueTaskIds.has(String(task.id)) ? ' overdue' : ''}`} key={task.id}>
            <div className="card-topline"><span>{categoryName(task, categories)}</span><button onClick={() => openEdit(task)}>•••</button></div>
            <h3>{task.title}</h3><p>{task.description || 'No description added yet.'}</p>
            <div className="card-meta"><span>▣ {task.due_date || 'No due date'}</span><span>☷ {task.priority || 'Medium'}</span><span className="mini-avatar">AL</span></div>
            <div className="card-actions"><button onClick={() => openEdit(task)}><UilEditAlt size="13" /> Edit</button><button onClick={() => removeTask(task)}><UilTrashAlt size="13" /></button>{statuses.findIndex((item) => String(item.id) === String(task.status_id ?? task.status?.id ?? task.status)) < statuses.length - 1 && <button onClick={() => advanceTaskStatus(task)}><UilArrowRight size="13" /></button>}</div>
          </article>)}
          <button className="column-add" onClick={() => openCreate()}>+ Add task</button>
        </div>
      </section>)}
    </div>
    {modalDate && <TaskForm date={modalDate} task={editingTask} statuses={statuses} categories={categories} onClose={closeModal} onSubmit={saveTask} />}
    {taskToDelete && <ConfirmModal key={taskToDelete.id} title="Delete task?" message={`Delete "${taskToDelete.title}"?`} onClose={() => setTaskToDelete(null)} onConfirm={confirmRemoveTask} />}
  </div>;
}
