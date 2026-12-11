/** Matches backend `SYNC_PAST_DAYS` / `SYNC_FUTURE_DAYS` (EVENT+NOTIFY_front.md). */
export const GOOGLE_SYNC_PAST_DAYS = 30;
export const GOOGLE_SYNC_FUTURE_DAYS = 365;
export const GOOGLE_CALENDAR_BOARD_LIMIT = 10;

const BIRTHDAY_TITLE = /birthday|день\s*народження|з\s*днем\s*народження|happy\s*birthday/i;

function startOfLocalDay(value = new Date()) {
  const date = value instanceof Date ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}

function parseTaskDay(task) {
  const raw = task?.due_date || task?.start_date;
  if (!raw) return null;
  return startOfLocalDay(`${String(raw).slice(0, 10)}T00:00:00`);
}

export function looksLikeBirthdayTitle(title) {
  return BIRTHDAY_TITLE.test(String(title || ''));
}

/** True when the task falls in [today − 30d, today + 365d]. */
export function taskInGoogleSyncWindow(task, now = new Date()) {
  const day = parseTaskDay(task);
  if (!day) return false;
  const today = startOfLocalDay(now);
  const earliest = new Date(today);
  earliest.setDate(today.getDate() - GOOGLE_SYNC_PAST_DAYS);
  const latest = new Date(today);
  latest.setDate(today.getDate() + GOOGLE_SYNC_FUTURE_DAYS);
  return day >= earliest && day <= latest;
}

/** True when the task falls in the current calendar month. */
export function taskInCurrentMonth(task, now = new Date()) {
  const day = parseTaskDay(task);
  if (!day) return false;
  const today = startOfLocalDay(now);
  return day.getFullYear() === today.getFullYear() && day.getMonth() === today.getMonth();
}

/**
 * Google Calendar system board: keep only current-month tasks and drop
 * leftover birthday imports. The Calendar page shows all tasks and events.
 */
export function filterGoogleCalendarBoardTasks(tasks, now = new Date()) {
  return tasks
    .filter((task) => {
      if (looksLikeBirthdayTitle(task.title) && task.external_event_id) return false;
      return taskInCurrentMonth(task, now);
    })
    .sort((a, b) => {
      const da = parseTaskDay(a)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const db = parseTaskDay(b)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      return da - db;
    });
}
