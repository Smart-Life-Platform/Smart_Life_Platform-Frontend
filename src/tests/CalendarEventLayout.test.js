import { layoutCalendarEvents, layoutCalendarTasks } from '../components/calendar/CalendarGrid';

test('all-day events use a single full-width lane and stack vertically', () => {
  const events = [
    { id: 1, start_time: null, end_time: null },
    { id: 2 },
    { id: 3, start_time: null, end_time: null },
  ];

  expect(layoutCalendarEvents(events)).toEqual([
    { event: events[0], lane: 0, laneCount: 1, stackRow: 0, allDay: true },
    { event: events[1], lane: 0, laneCount: 1, stackRow: 0, allDay: true },
    { event: events[2], lane: 0, laneCount: 1, stackRow: 1, allDay: true },
  ]);
});

test('timed events split into at most two lanes and stack additional overlaps below', () => {
  const events = [
    { id: 1, start_time: '10:00:00', end_time: '11:00:00' },
    { id: 2, start_time: '10:00:00', end_time: '10:30:00' },
    { id: 3, start_time: '10:00:00', end_time: '10:45:00' },
    { id: 4, start_time: '10:00:00', end_time: '11:30:00' },
    { id: 5, start_time: '10:30:00', end_time: '11:00:00' },
  ];

  expect(layoutCalendarEvents(events).map(({ lane, laneCount, stackRow }) => [lane, laneCount, stackRow])).toEqual([
    [0, 2, 0],
    [1, 2, 0],
    [0, 2, 1],
    [1, 2, 1],
    [0, 1, 0],
  ]);
});

test('tasks with the same due time also use no more than two lanes', () => {
  const tasks = [
    { id: 1, due_time: '09:00:00' },
    { id: 2, due_time: '09:00:00' },
    { id: 3, due_time: '09:00:00' },
  ];

  expect(layoutCalendarTasks(tasks).map(({ lane, laneCount, stackRow }) => [lane, laneCount, stackRow])).toEqual([
    [0, 2, 0],
    [1, 2, 0],
    [0, 2, 1],
  ]);
});
