import { isWithinWindow, snapTime, windowLabel } from '../utils/schedulingRules';

function dateOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

describe('windowLabel', () => {
  test('uses the singular for one week', () => {
    expect(windowLabel(1)).toBe('1 week');
  });

  test('uses the plural for several weeks', () => {
    expect(windowLabel(2)).toBe('2 weeks');
    expect(windowLabel(8)).toBe('8 weeks');
  });
});

describe('isWithinWindow', () => {
  test('allows today', () => {
    expect(isWithinWindow(dateOffset(0), 1)).toBe(true);
  });

  test('allows the last day of the window and rejects the next one', () => {
    expect(isWithinWindow(dateOffset(14), 2)).toBe(true);
    expect(isWithinWindow(dateOffset(15), 2)).toBe(false);
  });

  test('always allows dates in the past', () => {
    expect(isWithinWindow(dateOffset(-30), 1)).toBe(true);
  });

  test('allows missing or invalid dates, they are validated elsewhere', () => {
    expect(isWithinWindow('', 1)).toBe(true);
    expect(isWithinWindow(undefined, 1)).toBe(true);
    expect(isWithinWindow('not-a-date', 1)).toBe(true);
  });
});

describe('snapTime', () => {
  test('keeps the time when all four intervals are allowed', () => {
    expect(snapTime('10:17', [0, 15, 30, 45])).toBe('10:17');
  });

  test('rounds to the nearest allowed minute', () => {
    expect(snapTime('10:17', [0, 30])).toBe('10:30');
    expect(snapTime('10:05', [0, 30])).toBe('10:00');
  });

  test('rounds up into the next hour when that is nearest', () => {
    expect(snapTime('10:50', [0, 30])).toBe('11:00');
    expect(snapTime('10:50', [15])).toBe('11:15');
  });

  test('never goes past midnight', () => {
    expect(snapTime('23:50', [0, 30])).toBe('23:30');
  });

  test('leaves empty or invalid input untouched', () => {
    expect(snapTime('', [0, 30])).toBe('');
    expect(snapTime('abc', [0, 30])).toBe('abc');
    expect(snapTime('10:17', [])).toBe('10:17');
    expect(snapTime('10:17', undefined)).toBe('10:17');
  });
});
