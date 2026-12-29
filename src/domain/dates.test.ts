import {
  addDays,
  dayKeyToLocalDate,
  daysBetween,
  isDayKey,
  startOfLocalDay,
  toDayKey,
} from './dates';

// Run under TZ=America/Chicago (daylight saving) and TZ=Asia/Kolkata as well.

test('an 11:30 pm local time stays on its own day', () => {
  expect(toDayKey(new Date(2026, 5, 15, 23, 30))).toBe('2026-06-15');
});

test('startOfLocalDay returns local midnight without changing the input', () => {
  const input = new Date(2026, 5, 15, 23, 30);
  expect(startOfLocalDay(input)).toEqual(new Date(2026, 5, 15));
  expect(input.getHours()).toBe(23);
});

test('a day key round-trips through a local date', () => {
  expect(dayKeyToLocalDate('2026-01-05')).toEqual(new Date(2026, 0, 5));
  expect(toDayKey(dayKeyToLocalDate('2026-01-05'))).toBe('2026-01-05');
});

test.each([
  ['2026-03-07', 1, '2026-03-08'],
  ['2026-03-08', 1, '2026-03-09'], // US spring forward
  ['2026-11-01', 1, '2026-11-02'], // US fall back
  ['2026-11-02', -1, '2026-11-01'],
  ['2026-01-31', 1, '2026-02-01'],
  ['2026-12-31', 1, '2027-01-01'],
  ['2027-01-01', -1, '2026-12-31'],
  ['2028-02-28', 1, '2028-02-29'],
  ['2028-02-29', 1, '2028-03-01'],
])('addDays(%s, %i) is %s', (from, n, expected) => {
  expect(addDays(from, n)).toBe(expected);
});

test('daysBetween counts whole calendar days across clock changes', () => {
  expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
  expect(daysBetween('2026-10-31', '2026-11-02')).toBe(2);
  expect(daysBetween('2026-11-02', '2026-10-31')).toBe(-2);
  expect(daysBetween('2028-02-01', '2028-03-01')).toBe(29);
  expect(daysBetween('2026-06-15', '2026-06-15')).toBe(0);
});

test('recognizes only real dates as day keys', () => {
  expect(isDayKey('2024-02-29')).toBe(true);
  for (const text of ['2025-02-29', '2025-13-01', '2025-1-1', '25-01-01', '0099-01-01', '', 'abc']) {
    expect(isDayKey(text)).toBe(false);
  }
});
