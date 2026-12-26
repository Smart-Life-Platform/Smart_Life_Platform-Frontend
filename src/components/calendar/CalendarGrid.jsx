import { dateKey } from '../../utils/dateUtils';
import { priorityName } from '../../utils/priority';
import { UilArrowDown, UilArrowUp, UilMinus } from '@iconscout/react-unicons';
import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { useState } from 'react';

const HOURS_IN_DAY = 24;
const EVENT_STACK_OFFSET = 120;

function getUserTimeZone() {
  const cookie = document.cookie.split('; ').find((item) => item.startsWith('timezone='));
  const cookieTimeZone = cookie ? decodeURIComponent(cookie.slice('timezone='.length)) : '';
  return cookieTimeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function getTimeZoneLabel(timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date());
    return parts.find((part) => part.type === 'timeZoneName')?.value || 'GMT';
  } catch {
    return 'GMT';
  }
}

function priorityIcon(priority) {
  if (priority === 'high') return <UilArrowUp size="14" />;
  if (priority === 'low') return <UilArrowDown size="14" />;
  return <UilMinus size="14" />;
}

function taskTop(task, view = 'day', selectedHour = 0, selectedBlock = 0) {
  const [hours, minutes] = (task.due_time || '09:00').split(':').map(Number);
  const start = view === 'hour' ? selectedHour * 60 : view === '4hours' ? selectedBlock * 240 : 0;
  const range = view === 'hour' ? 60 : view === '4hours' ? 240 : HOURS_IN_DAY * 60;
  return `${Math.max(0, Math.min(range - 1, hours * 60 + minutes - start)) / range * 100}%`;
}

function taskLeftPercent(lane = 0, laneCount = 1) {
  if (laneCount === 1) return '8px';
  return `calc(${lane * 100 / laneCount}% + 8px)`;
}

function taskRightPercent(lane = 0, laneCount = 1) {
  if (laneCount === 1) return '8px';
  return `calc(${(laneCount - lane - 1) * 100 / laneCount}% + 8px)`;
}

function formatTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60) % HOURS_IN_DAY;
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function isToday(day) {
  return dateKey(day) === dateKey(new Date());
}

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function toMinutes(value) {
  const [hours, minutes] = (value || '0:0').split(':').map(Number);
  return hours * 60 + (minutes || 0);
}

// Colored bands for the user's working / personal hours inside the visible time range.
function hoursBands(day, hours, rangeStart, range) {
  if (!hours) return [];
  const key = WEEKDAY_KEYS[day.getDay()];
  return ['working', 'personal'].flatMap((kind) => {
    const slot = hours[kind]?.[key];
    if (!slot || !slot.on) return [];
    const from = Math.max(toMinutes(slot.start), rangeStart);
    const to = Math.min(toMinutes(slot.end), rangeStart + range);
    if (to <= from) return [];
    return [{ kind, top: ((from - rangeStart) / range) * 100, height: ((to - from) / range) * 100 }];
  });
}

function HoursBands({ bands }) {
  return bands.map((band) => (
    <span key={band.kind} className={`hours-band hours-band-${band.kind}`} style={{ top: `${band.top}%`, height: `${band.height}%` }} aria-hidden="true" />
  ));
}

function minutesNowInTimeZone(timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date());
    const hours = Number(parts.find((part) => part.type === 'hour').value);
    const minutes = Number(parts.find((part) => part.type === 'minute').value);
    return hours * 60 + minutes;
  } catch {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  }
}

function currentTimePosition(view, selectedHour, selectedBlock) {
  const currentMinutes = minutesNowInTimeZone(getUserTimeZone());
  const start = view === 'hour' ? selectedHour * 60 : view === '4hours' ? selectedBlock * 240 : 0;
  const range = view === 'hour' ? 60 : view === '4hours' ? 240 : HOURS_IN_DAY * 60;
  if (currentMinutes < start || currentMinutes >= start + range) return null;
  return `${((currentMinutes - start) / range) * 100}%`;
}

function timeFromDrop(active, over) {
  const activeRect = active.rect.current.translated;
  if (over.data.current.axis === 'horizontal') {
    const taskCenter = activeRect ? activeRect.top + activeRect.height / 2 : over.rect.top;
    const rangeMinutes = over.data.current.view === 'hour' ? 60 : over.data.current.view === '4hours' ? 240 : HOURS_IN_DAY * 60;
    const offset = over.data.current.view === 'hour'
      ? over.data.current.selectedHour * 60
      : over.data.current.view === '4hours'
        ? over.data.current.selectedBlock * 240
        : 0;
    const minutes = Math.max(0, Math.min(rangeMinutes - 1, ((taskCenter - over.rect.top) / over.rect.height) * rangeMinutes));
    const hour = Math.floor((minutes + offset) / 60);
    const minute = Math.min(59, Math.round((minutes + offset) % 60));
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }
  const taskCenter = activeRect ? activeRect.top + activeRect.height / 2 : over.rect.top;
  const rangeMinutes = over.data.current.view === 'hour' ? 60 : over.data.current.view === '4hours' ? 240 : HOURS_IN_DAY * 60;
  const offset = over.data.current.view === 'hour'
    ? over.data.current.selectedHour * 60
    : over.data.current.view === '4hours'
      ? over.data.current.selectedBlock * 240
      : 0;
  const minutes = Math.max(0, Math.min(rangeMinutes - 1, ((taskCenter - over.rect.top) / over.rect.height) * rangeMinutes));
  const totalMinutes = Math.floor(minutes + offset);
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, '0')}:${String(totalMinutes % 60).padStart(2, '0')}`;
}

function dateTimePreview(active, over) {
  if (!over) return null;
  const time = timeFromDrop(active, over);
  return {
    date: over.data.current.date,
    time,
    hour: Number(time.slice(0, 2)),
  };
}

function eventStartMinutes(event) {
  if (!event.start_time) return 0;
  const [hours, minutes] = (event.start_time || '09:00').split(':').map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

function isAllDayEvent(event) {
  return !event.start_time && !event.end_time;
}

function layoutTimedItems(items, getTime) {
  const groups = new Map();
  items.forEach((item) => {
    const time = String(getTime(item) || '').slice(0, 5);
    groups.set(time, [...(groups.get(time) || []), item]);
  });

  return items.map((item) => {
    const group = groups.get(String(getTime(item) || '').slice(0, 5));
    const index = group.indexOf(item);
    return {
      item,
      lane: index % 2,
      laneCount: Math.min(group.length, 2),
      stackRow: Math.floor(index / 2),
    };
  });
}

export function layoutCalendarEvents(events) {
  const timedLayouts = new Map(
    layoutTimedItems(events.filter((event) => !isAllDayEvent(event)), (event) => event.start_time)
      .map((layout) => [layout.item, layout])
  );
  let allDayIndex = 0;
  return events.map((event) => {
    if (isAllDayEvent(event)) {
      const stackRow = allDayIndex;
      allDayIndex += 1;
      return { event, lane: 0, laneCount: 1, stackRow, allDay: true };
    }

    const layout = timedLayouts.get(event);
    return {
      event,
      lane: layout.lane,
      laneCount: layout.laneCount,
      stackRow: layout.stackRow,
      allDay: false,
    };
  });
}

export function layoutCalendarTasks(tasks) {
  return layoutTimedItems(tasks, (task) => task.due_time || task.start_time || '09:00')
    .map(({ item, ...layout }) => ({ task: item, ...layout }));
}

function eventTimeLabel(event) {
  const start = (event.start_time || '').slice(0, 5);
  const end = (event.end_time || '').slice(0, 5);
  if (start && end) return `${start}–${end}`;
  return start || 'All day';
}

function priorityLabel(priority) {
  if (priority === 'high') return 'High priority';
  if (priority === 'low') return 'Low priority';
  return 'Normal priority';
}

function taskTimeLabel(task) {
  const start = (task.due_time || task.start_time || '09:00').slice(0, 5);
  const end = task.end_time?.slice(0, 5);
  return end ? `${start}–${end}` : start;
}

function shortPriorityLabel(priority) {
  const normalizedPriority = priorityName(priority) || 'medium';
  if (normalizedPriority === 'critical') return 'Critical';
  if (normalizedPriority === 'high') return 'High';
  if (normalizedPriority === 'low') return 'Low';
  return 'Medium';
}

function formatDueDate(dueDate) {
  if (!dueDate) return '';
  const date = new Date(dueDate);
  const now = new Date();
  const month = date.toLocaleDateString('en-US', { month: 'short' });
  const day = date.getDate();
  const year = date.getFullYear();
  const currentYear = now.getFullYear();
  return year !== currentYear ? `${month} ${day}, ${year}` : `${month} ${day}`;
}

function EventChip({ event, dndId, compact, lane, laneCount, stackRow, allDay, allDayOffset = 0, timeline, view, selectedHour, selectedBlock, onSelectEvent, categories = [], statuses = [], selectedEventId = null }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: dndId });
  const singleLane = laneCount === 1;
  const baseTop = allDay
    ? '6px'
    : compact
      ? `${lane * 24 + 6}px`
      : taskTop({ due_time: event.start_time || '09:00' }, view, selectedHour, selectedBlock);
  const style = {
    top: stackRow || (!allDay && allDayOffset)
      ? `calc(${baseTop} + ${stackRow * EVENT_STACK_OFFSET + (allDay ? 0 : allDayOffset)}px)`
      : baseTop,
    left: timeline
      ? (singleLane ? '8px' : taskLeftPercent(lane, laneCount))
      : (singleLane ? '5px' : `calc(${lane * 100 / laneCount}% + 5px)`),
    '--event-color': event.categoryColor || 'var(--color-accent)',
    right: timeline ? (singleLane ? '8px' : taskRightPercent(lane, laneCount)) : (singleLane ? '5px' : `calc(${(laneCount - lane - 1) * 100 / laneCount}% + 5px)`),
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    opacity: isDragging ? 0.6 : 1,
  };

  const categoryId = event.category_id ?? event.category?.id ?? event.category;
  const category = categories.find((item) => String(item.id) === String(categoryId));
  const categoryName = category?.name || event.category_name || '';
  const statusId = event.status_id ?? event.status?.id ?? event.status;
  const status = statuses.find((item) => String(item.id) === String(statusId));
  const statusName = status?.name || event.status_name || (typeof event.status === 'string' ? event.status : 'Planned');
  const dueDate = event.due_date || event.event_date;
  const isOverdue = Boolean(event.overdue || (dueDate && dueDate < dateKey(new Date())));
  const isSelected = String(event.id) === String(selectedEventId);

  return <span
    ref={setNodeRef}
    role="button"
    tabIndex="0"
    title={event.title}
    className={`calendar-event${compact ? ' compact-event' : ''}${view === 'week' ? ' week-view' : ''}${allDay ? ' all-day-event' : ''}${timeline ? ' timeline-event' : ''}${isOverdue ? ' overdue' : ''}${!categoryName ? ' no-category' : ''}${isSelected ? ' selected' : ''}`}
    style={style}
    {...listeners}
    {...attributes}
    onClick={(clickEvent) => { clickEvent.stopPropagation(); onSelectEvent?.(event); }}
    onKeyDown={(keyEvent) => {
      if (keyEvent.key === 'Enter') {
        keyEvent.stopPropagation();
        onSelectEvent?.(event);
      }
    }}
  >
    {compact && (
      <>
        <span className="calendar-event-title">{event.title}</span>
        <small className="calendar-event-time">{eventTimeLabel(event)}</small>
      </>
    )}
    {!compact && view === 'day' && (
      <>
        <div className="calendar-event-header">
          <span className="calendar-event-status-label">{statusName}</span>
          <span className="calendar-event-title">{event.title}</span>
        </div>
        <div className="calendar-event-footer">
          <div className="calendar-event-footer-left">
            <span className="calendar-event-time">{eventTimeLabel(event)}</span>
            {categoryName && <span className="calendar-event-category">{categoryName}</span>}
            <span className="calendar-event-type">Event</span>
          </div>
        </div>
      </>
    )}
    {!compact && view === 'week' && (
      <>
        <span className="calendar-event-title">{event.title}</span>
        <div className="calendar-event-week-meta">
          <div className="calendar-event-week-meta-row">
            {categoryName && <span className="calendar-event-category">{categoryName}</span>}
            <span className="calendar-event-status-label">{statusName}</span>
          </div>
          {event.event_date && (
            <span className="calendar-event-due">Due {formatDueDate(event.event_date)}</span>
          )}
          {event.location && <span className="calendar-event-location">{event.location}</span>}
          <span className="calendar-event-time">{eventTimeLabel(event)}</span>
        </div>
      </>
    )}
    {!compact && view !== 'day' && view !== 'week' && (
      <>
        <span className="calendar-event-title">{event.title}</span>
        <small className="calendar-event-time">{eventTimeLabel(event)}</small>
      </>
    )}
  </span>;
}

function DraggableTask({ task, onSelectTask, onAdvanceTaskStatus, canAdvance, lane, laneCount, stackRow = 0, allDayOffset = 0, compact, timeline, view, selectedHour, selectedBlock, categories = [], statuses = [], selectedTaskId = null }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: String(task.id) });
  const singleLane = laneCount === 1;
  const style = {
    top: compact
      ? `${lane * 24 + 6}px`
      : `calc(${taskTop(task, view, selectedHour, selectedBlock)} + ${stackRow * EVENT_STACK_OFFSET + allDayOffset}px)`,
    left: timeline
      ? (singleLane ? '8px' : taskLeftPercent(lane, laneCount))
      : (singleLane ? '5px' : `calc(${lane * 100 / laneCount}% + 5px)`),
    '--category-color': task.categoryColor || 'var(--color-accent)',
    right: timeline ? (singleLane ? '8px' : taskRightPercent(lane, laneCount)) : (singleLane ? '5px' : `calc(${(laneCount - lane - 1) * 100 / laneCount}% + 5px)`),
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    opacity: isDragging ? 0.6 : 1,
  };

  const categoryId = task.category_id ?? task.category?.id ?? task.category;
  const category = categories.find((item) => String(item.id) === String(categoryId));
  const categoryName = category?.name || task.category_name || '';
  const statusId = task.status_id ?? task.status?.id ?? task.status;
  const status = statuses.find((item) => String(item.id) === String(statusId));
  const statusName = status?.name || task.status_name || '';
  const isDone = task.completed || statusName.toLowerCase() === 'done';
  const isInProgress = statusName.toLowerCase() === 'in progress';
  const isSelected = String(task.id) === String(selectedTaskId);

  return <span ref={setNodeRef} role="button" tabIndex="0" title={task.title} className={`calendar-task${compact ? ' compact-task' : ''}${view === 'week' ? ' week-view' : ''}${!categoryName ? ' no-category' : ''}${timeline ? ' timeline-task' : ''}${task.overdue ? ' overdue' : ''}${task.completed ? ' is-completed' : ''}${isDone ? ' is-done' : ''}${isInProgress ? ' is-in-progress' : ''}${isSelected ? ' selected' : ''} status-${task.status_id ?? task.status?.id ?? task.status ?? 'unknown'} priority-${task.priority || 'medium'}`}
    style={style} {...listeners} {...attributes} onClick={(event) => { event.stopPropagation(); onSelectTask(task); }} onKeyDown={(event) => {
      if (event.key === 'Enter') {
        event.stopPropagation();
        onSelectTask(task);
      }
    }}>
    {compact && (
      <>
        <span className={`priority-marker priority-${task.priority || 'medium'}`} aria-label={`${task.priority || 'medium'} priority`}>{priorityIcon(task.priority)}</span>
        <span className="calendar-task-title">{task.title}</span>
        <small className="calendar-task-time">{(task.due_time || '09:00').slice(0, 5)}</small>
      </>
    )}
    {!compact && view === 'day' && (
      <>
        <div className="calendar-task-header">
          <span className="calendar-task-status">{statusName || 'No status'}</span>
          <span className={`calendar-task-title${isDone ? ' is-done' : ''}`}>{task.title}</span>
        </div>
        <div className="calendar-task-footer">
          <div className="calendar-task-footer-left">
            <span className="calendar-task-time">{taskTimeLabel(task)}</span>
            {categoryName && <span className="calendar-task-category">{categoryName}</span>}
            <span className="calendar-task-type">Task</span>
          </div>
          <div className="calendar-task-footer-right">
            <span className="calendar-task-priority">{priorityLabel(task.priority)}</span>
            {task.due_date && <span className="calendar-task-due">{formatDueDate(task.due_date)}</span>}
          </div>
        </div>
      </>
    )}
    {!compact && view === 'week' && (
      <>
        <span className="calendar-task-title">{task.title}</span>
        <div className="calendar-task-week-meta">
          <div className="calendar-task-week-meta-row">
            <span className="calendar-task-priority">{shortPriorityLabel(task.priority)}</span>
            {task.due_date && <span className="calendar-task-due">Due {formatDueDate(task.due_date)}</span>}
          </div>
          <div className="calendar-task-week-meta-row">
            {categoryName && <span className="calendar-task-category">{categoryName}</span>}
            <span className="calendar-task-status">{statusName || 'No status'}</span>
          </div>
          {task.location && <span className="calendar-task-location">{task.location}</span>}
          <span className="calendar-task-time">{taskTimeLabel(task)}</span>
        </div>
      </>
    )}
    {!compact && view !== 'day' && view !== 'week' && (
      <>
        <span className="calendar-task-title">{task.title}</span>
        <small className="calendar-task-time">{(task.due_time || '09:00').slice(0, 5)}</small>
      </>
    )}
  </span>;
}

function DayColumn({ day, tasks, events = [], workingHours, holidayNames = [], onSelectDate, onSelectTask, onSelectEvent, onAdvanceTaskStatus, statuses, categories, dropHour, timeSlots, hourStep, compact, timeline, view, selectedHour, selectedBlock, viewedMonth, selectedTaskId = null, selectedEventId = null }) {
  const key = dateKey(day);
  const outsideMonth = compact && viewedMonth != null && day.getMonth() !== viewedMonth;
  const { isOver, setNodeRef } = useDroppable({ id: key, data: { date: key, axis: 'vertical', view, selectedHour, selectedBlock } });
  const allDayOffset = events.filter(isAllDayEvent).length * EVENT_STACK_OFFSET;

  const handleTimelineClick = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const clickY = event.clientY - rect.top;
    const rangeMinutes = view === 'hour' ? 60 : view === '4hours' ? 240 : HOURS_IN_DAY * 60;
    const offset = view === 'hour' ? selectedHour * 60 : view === '4hours' ? selectedBlock * 240 : 0;
    const clickedMinutes = Math.floor((clickY / rect.height) * rangeMinutes) + offset;
    const hour = Math.floor(clickedMinutes / 60);
    const minute = clickedMinutes % 60;
    const clickTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    onSelectDate(key, clickTime);
  };

  if (timeline) return <div ref={setNodeRef} className={`day-timeline${isOver ? ' drag-over' : ''}`}>
    <div className="timeline-hours">{timeSlots.map((value) => {
      const hour = Math.floor(value / 60);
      const minute = value % 60;
      return <span className={minute % 10 === 0 ? 'timeline-major' : ''} key={value}>{formatTime(hour * 60 + minute)}</span>;
    })}</div>
    <div className="timeline-tasks" onClick={handleTimelineClick}>
      <HoursBands bands={hoursBands(day, workingHours, view === 'hour' ? selectedHour * 60 : view === '4hours' ? selectedBlock * 240 : 0, view === 'hour' ? 60 : view === '4hours' ? 240 : HOURS_IN_DAY * 60)} />
      {isToday(day) && currentTimePosition(view, selectedHour, selectedBlock) && <span className="current-time-line" style={{ top: currentTimePosition(view, selectedHour, selectedBlock) }} aria-label="Current time" />}
      {layoutCalendarTasks(tasks).map(({ task, lane, laneCount, stackRow }) => (
        <DraggableTask key={task.id} task={task} lane={lane} laneCount={laneCount} stackRow={stackRow} allDayOffset={allDayOffset} timeline view={view} selectedHour={selectedHour} selectedBlock={selectedBlock} onSelectTask={onSelectTask} onAdvanceTaskStatus={onAdvanceTaskStatus} categories={categories} statuses={statuses} selectedTaskId={selectedTaskId}
        canAdvance={statuses.findIndex((status) => String(status.id) === String(task.status_id ?? task.status?.id ?? task.status)) < statuses.length - 1} />
      ))}
      {layoutCalendarEvents(events).map(({ event, lane, laneCount, stackRow, allDay }) => (
        <EventChip key={`event-${event.id}`} dndId={`event-${event.id}@${key}`} event={event} lane={lane} laneCount={laneCount} stackRow={stackRow} allDay={allDay} allDayOffset={allDayOffset} timeline view={view} selectedHour={selectedHour} selectedBlock={selectedBlock} onSelectEvent={onSelectEvent} categories={categories} statuses={statuses} selectedEventId={selectedEventId} />
      ))}
    </div>
  </div>;

  const weekNowTop = !compact && !timeline && isToday(day)
    ? currentTimePosition(view, selectedHour, selectedBlock)
    : null;

  return <button ref={setNodeRef} className={`day-column${compact ? ' month-day' : ''}${compact && isToday(day) ? ' today' : ''}${!compact && isToday(day) ? ' is-today' : ''}${outsideMonth ? ' outside-month' : ''}${holidayNames.length ? ' is-holiday' : ''}${isOver ? ' drag-over' : ''}`} onClick={() => onSelectDate(key)}>{holidayNames.length > 0 && <span className={`holiday-badge${compact ? ' in-month' : ''}`} title={holidayNames.join(', ')}>{holidayNames[0]}</span>}
    {!compact && <HoursBands bands={hoursBands(day, workingHours, 0, HOURS_IN_DAY * 60)} />}
    {weekNowTop && <span className="current-time-line" style={{ top: weekNowTop }} aria-label="Current time" />}
    {dropHour !== null && <span className="drop-hour-indicator" style={{ '--drop-hour': dropHour / hourStep, '--hour-step': hourStep }} aria-hidden="true" />}
    {compact && <span className="month-day-number">{day.getDate()}</span>}
    {compact && (tasks.length + events.length) > 0 && <span className="month-task-count">{tasks.length + events.length === 1 ? '1 item' : `${tasks.length + events.length} items`}</span>}
    {layoutCalendarTasks(tasks.slice(0, compact ? 4 : tasks.length)).map(({ task, lane, laneCount, stackRow }) => (
      <DraggableTask key={task.id} task={task} compact={compact} lane={lane} laneCount={laneCount} stackRow={stackRow} allDayOffset={compact ? 0 : allDayOffset} view={view} onSelectTask={onSelectTask} onAdvanceTaskStatus={onAdvanceTaskStatus} categories={categories} statuses={statuses} selectedTaskId={selectedTaskId}
        canAdvance={statuses.findIndex((status) => String(status.id) === String(task.status_id ?? task.status?.id ?? task.status)) < statuses.length - 1} />
    ))}
    {layoutCalendarEvents(compact ? events.slice(0, Math.max(0, 4 - Math.min(tasks.length, 4))) : events)
      .map(({ event, lane, laneCount, stackRow, allDay }) => (
        <EventChip key={`event-${event.id}`} dndId={`event-${event.id}@${key}`} event={event} compact={compact} lane={lane} laneCount={laneCount} stackRow={stackRow} allDay={allDay} allDayOffset={compact ? 0 : allDayOffset} view={view} onSelectEvent={onSelectEvent} categories={categories} statuses={statuses} selectedEventId={selectedEventId} />
      ))}
    {compact && tasks.length + events.length > 4 && <span className="month-more">+{tasks.length + events.length - 4} more</span>}
  </button>;
}

export default function CalendarGrid({ days, tasksByDate, eventsByDate = {}, workingHours, holidays = {}, onSelectDate, onSelectTask, onSelectEvent, onMoveTask, onMoveEvent, onAdvanceTaskStatus, statuses, categories = [], view = 'week', selectedHour = 9, selectedBlock = 0, selectedTaskId = null, selectedEventId = null }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));
  const timeZone = getUserTimeZone();
  const timeZoneLabel = getTimeZoneLabel(timeZone);
  const taskById = new Map(days.flatMap((day) => tasksByDate[dateKey(day)] || []).map((task) => [String(task.id), task]));
  const eventById = new Map();
  days.forEach((day) => {
    const dayKey = dateKey(day);
    (eventsByDate[dayKey] || []).forEach((event) => {
      eventById.set(`event-${event.id}@${dayKey}`, event);
    });
  });
  const [draggedTask, setDraggedTask] = useState(null);
  const [draggedEvent, setDraggedEvent] = useState(null);
  const [dragPreview, setDragPreview] = useState(null);
  const hourStep = view === '4hours' ? 4 : 1;
  const timeSlots = view === 'hour'
    ? Array.from({ length: 12 }, (_, index) => selectedHour * 60 + index * 5)
    : view === '4hours'
      ? Array.from({ length: 4 }, (_, index) => selectedBlock * 240 + index * 60)
    : view === 'day'
      ? Array.from({ length: HOURS_IN_DAY / 2 }, (_, index) => index * 120)
      : Array.from({ length: HOURS_IN_DAY / hourStep }, (_, index) => index * hourStep);
  const timeline = view === 'hour' || view === '4hours' || view === 'day';
  const compact = view === 'month';
  const viewedMonth = compact ? days.find((day) => day.getDate() === 1)?.getMonth() ?? null : null;

  function handleDragStart({ active }) {
    const key = String(active.id);
    if (key.startsWith('event-')) {
      setDraggedEvent(eventById.get(key) || null);
      setDraggedTask(null);
    } else {
      setDraggedTask(taskById.get(key) || null);
      setDraggedEvent(null);
    }
  }

  function handleDragMove({ active, over }) {
    setDragPreview(dateTimePreview(active, over));
  }

  function handleDragEnd({ active, over }) {
    setDragPreview(null);
    setDraggedTask(null);
    setDraggedEvent(null);
    if (!over) return;
    const key = String(active.id);
    if (key.startsWith('event-')) {
      const event = eventById.get(key);
      if (event) onMoveEvent?.(event, over.data.current.date, timeFromDrop(active, over), view);
      return;
    }
    const task = taskById.get(key);
    if (task) onMoveTask(task, over.data.current.date, timeFromDrop(active, over));
  }

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragMove={handleDragMove} onDragCancel={() => {
      setDragPreview(null);
      setDraggedTask(null);
      setDraggedEvent(null);
    }} onDragEnd={handleDragEnd}>
    <div className="calendar">
      <div className="timezone">{timeZoneLabel}</div>
      {timeline && (holidays[dateKey(days[0])] || []).length > 0 && <div className="holiday-banner">{holidays[dateKey(days[0])].join(', ')}</div>}
      {!timeline && <div className={`day-headings calendar-view-${view}`}>{(view === 'month' ? ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] : days).map((day) => typeof day === 'string'
        ? <div key={day} className="day-heading"><span>{day}</span></div>
        : <div key={dateKey(day)} className={`day-heading${isToday(day) ? ' is-today' : ''}`}><span>{day.toLocaleDateString('en-US', { weekday: 'short' })}</span><b>{day.getDate()}</b></div>)}</div>}
      <div className="calendar-body">
        {!timeline && <div className={`time-column calendar-view-${view}`}>{timeSlots.map((hour) => <span key={hour}>{String(hour).padStart(2, '0')}:00</span>)}</div>}
        <div className={`day-columns calendar-view-${view}${timeline ? ' timeline-wrapper' : ''}`}>
          {days.map((day) => {
            const key = dateKey(day);
            const dayTasks = view === 'hour'
              ? (tasksByDate[key] || []).filter((task) => Number((task.due_time || '09:00').slice(0, 2)) === selectedHour)
              : view === '4hours'
                ? (tasksByDate[key] || []).filter((task) => {
                  const hour = Number((task.due_time || '09:00').slice(0, 2));
                  return hour >= selectedBlock * 4 && hour < (selectedBlock + 1) * 4;
                })
              : tasksByDate[key] || [];
            const dayEvents = view === 'hour'
              ? (eventsByDate[key] || []).filter((event) => isAllDayEvent(event) || Math.floor(eventStartMinutes(event) / 60) === selectedHour)
              : view === '4hours'
                ? (eventsByDate[key] || []).filter((event) => {
                  if (isAllDayEvent(event)) return true;
                  const hour = Math.floor(eventStartMinutes(event) / 60);
                  return hour >= selectedBlock * 4 && hour < (selectedBlock + 1) * 4;
                })
              : eventsByDate[key] || [];
            return <DayColumn key={key} day={day} tasks={dayTasks} events={dayEvents} workingHours={workingHours} holidayNames={holidays[key] || []} onSelectDate={onSelectDate} onSelectTask={onSelectTask} onSelectEvent={onSelectEvent}
              onAdvanceTaskStatus={onAdvanceTaskStatus} statuses={statuses} categories={categories}
              dropHour={dragPreview?.date === key ? dragPreview.hour : null} timeSlots={timeSlots} hourStep={hourStep}
              compact={compact} timeline={timeline} view={view} selectedHour={selectedHour} selectedBlock={selectedBlock} viewedMonth={viewedMonth} selectedTaskId={selectedTaskId} selectedEventId={selectedEventId} />;
          })}
        </div>
      </div>
      <DragOverlay>
        {draggedTask && (
          <div className="calendar-task" style={{ position: 'relative', cursor: 'grabbing' }}>
            <span className={`priority-marker priority-${draggedTask.priority || 'medium'}`}>{priorityIcon(draggedTask.priority)}</span>
            <span className="calendar-task-title">{draggedTask.title}</span>
            <small>{(draggedTask.due_time || '09:00').slice(0, 5)}</small>
          </div>
        )}
        {draggedEvent && (
          <div className="calendar-event" style={{ position: 'relative', cursor: 'grabbing', '--event-color': draggedEvent.categoryColor || 'var(--color-accent)' }}>
            <span className="calendar-event-title">{draggedEvent.title}</span>
            <small className="calendar-event-time">{eventTimeLabel(draggedEvent)}</small>
          </div>
        )}
      </DragOverlay>
    </div>
    </DndContext>
  );
}
