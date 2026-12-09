import {
  filterGoogleCalendarBoardTasks,
  taskInGoogleSyncWindow,
} from '../utils/googleCalendarWindow';

const day = (offset) => {
  const date = new Date('2026-12-09T12:00:00');
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
};

test('keeps tasks inside the 30-day / 365-day Google sync window', () => {
  const now = new Date('2026-12-09T12:00:00');
  expect(taskInGoogleSyncWindow({ due_date: day(-30) }, now)).toBe(true);
  expect(taskInGoogleSyncWindow({ due_date: day(-31) }, now)).toBe(false);
  expect(taskInGoogleSyncWindow({ due_date: day(365) }, now)).toBe(true);
  expect(taskInGoogleSyncWindow({ due_date: day(366) }, now)).toBe(false);
});

test('hides leftover birthday imports and out-of-window cards on the Google board', () => {
  const now = new Date('2026-12-09T12:00:00');
  const filtered = filterGoogleCalendarBoardTasks(
    [
      { id: 1, title: 'Standup', due_date: day(0), external_event_id: 'a' },
      { id: 2, title: 'День народження: Артур', due_date: day(10), external_event_id: 'b' },
      { id: 3, title: 'Old note', due_date: day(-40), external_event_id: 'c' },
      { id: 4, title: 'Local birthday party', due_date: day(2) },
    ],
    now
  );
  expect(filtered.map((task) => task.id)).toEqual([1, 4]);
});
