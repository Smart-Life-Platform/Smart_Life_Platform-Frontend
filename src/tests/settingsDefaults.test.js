import {
  DAYS,
  DEFAULT_SETTINGS,
  TIMEZONES,
  mergeDeep,
  timezoneOptions,
  validateWeek,
} from '../utils/settingsDefaults';

const copy = (value) => JSON.parse(JSON.stringify(value));

describe('DEFAULT_SETTINGS', () => {
  test('working hours are on for weekdays and off for the weekend', () => {
    const { working } = DEFAULT_SETTINGS.hours;
    ['mon', 'tue', 'wed', 'thu', 'fri'].forEach((day) => {
      expect(working[day]).toEqual({ on: true, start: '09:00', end: '17:00' });
    });
    expect(working.sat.on).toBe(false);
    expect(working.sun.on).toBe(false);
  });

  test('personal hours are on every day', () => {
    DAYS.forEach(([day]) => expect(DEFAULT_SETTINGS.hours.personal[day].on).toBe(true));
  });

  test('every default week is valid', () => {
    expect(validateWeek(DEFAULT_SETTINGS.hours.working)).toBe('');
    expect(validateWeek(DEFAULT_SETTINGS.hours.personal)).toBe('');
  });

  test('preferences and notifications have usable defaults', () => {
    expect(DEFAULT_SETTINGS.preferences.intervals).toEqual([0, 15, 30, 45]);
    expect(DEFAULT_SETTINGS.preferences.schedulingWeeks).toBeGreaterThanOrEqual(1);
    expect(DEFAULT_SETTINGS.preferences.schedulingWeeks).toBeLessThanOrEqual(8);
    expect(DEFAULT_SETTINGS.preferences.aiEnabled).toBe(true);
    expect(DEFAULT_SETTINGS.notifications).toEqual({
      dailyBriefing: true,
      deadlineReminders: true,
      weeklyReview: false,
    });
  });
});

describe('mergeDeep', () => {
  test('merges nested objects without changing the base', () => {
    const base = { a: { x: 1, y: 2 }, b: 1 };
    const result = mergeDeep(base, { a: { y: 3 }, c: 4 });
    expect(result).toEqual({ a: { x: 1, y: 3 }, b: 1, c: 4 });
    expect(base).toEqual({ a: { x: 1, y: 2 }, b: 1 });
  });

  test('replaces arrays instead of merging them', () => {
    expect(mergeDeep({ intervals: [0, 15, 30, 45] }, { intervals: [0] }).intervals).toEqual([0]);
  });

  test('treats an empty or missing patch as no change', () => {
    expect(mergeDeep({ a: 1 }, {})).toEqual({ a: 1 });
    expect(mergeDeep({ a: 1 }, undefined)).toEqual({ a: 1 });
  });

  test('keeps defaults for keys missing in saved settings', () => {
    const merged = mergeDeep(DEFAULT_SETTINGS, { preferences: { schedulingWeeks: 3 } });
    expect(merged.preferences.schedulingWeeks).toBe(3);
    expect(merged.preferences.aiEnabled).toBe(true);
    expect(merged.hours).toEqual(DEFAULT_SETTINGS.hours);
  });
});

describe('timezoneOptions', () => {
  test('returns the list as it is for a known zone', () => {
    expect(timezoneOptions('Europe/Kyiv')).toBe(TIMEZONES);
  });

  test('adds an unknown zone so that it can still be selected', () => {
    const options = timezoneOptions('Pacific/Fiji');
    expect(options).toHaveLength(TIMEZONES.length + 1);
    expect(options[options.length - 1]).toEqual({ value: 'Pacific/Fiji', label: 'Pacific/Fiji' });
  });

  test('returns the list when there is no zone', () => {
    expect(timezoneOptions('')).toBe(TIMEZONES);
  });
});

describe('validateWeek', () => {
  test('reports a day whose end is before the start', () => {
    const week = copy(DEFAULT_SETTINGS.hours.working);
    week.mon = { on: true, start: '17:00', end: '09:00' };
    expect(validateWeek(week)).toBe('Monday: end time must be later than start time.');
  });

  test('equal start and end is not allowed', () => {
    const week = copy(DEFAULT_SETTINGS.hours.working);
    week.tue = { on: true, start: '10:00', end: '10:00' };
    expect(validateWeek(week)).toContain('Tuesday');
  });

  test('ignores disabled days', () => {
    const week = copy(DEFAULT_SETTINGS.hours.working);
    week.sat = { on: false, start: '17:00', end: '09:00' };
    expect(validateWeek(week)).toBe('');
  });

  test('an enabled day needs both times', () => {
    const week = copy(DEFAULT_SETTINGS.hours.working);
    week.wed = { on: true, start: '', end: '17:00' };
    expect(validateWeek(week)).toContain('Wednesday');
  });
});
