// Day keys are local calendar dates, "YYYY-MM-DD". Never derive them from
// toISOString() (that is the UTC date) or from millisecond offsets (days are
// not always 24 hours long).

const pad = (n: number) => String(n).padStart(2, '0');

function parseDayKey(dayKey: string): [year: number, monthIndex: number, day: number] {
  const [y, m, d] = dayKey.split('-').map(Number);
  return [y, m - 1, d];
}

export function toDayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function dayKeyToLocalDate(dayKey: string): Date {
  return new Date(...parseDayKey(dayKey));
}

export function addDays(dayKey: string, n: number): string {
  const [y, m, d] = parseDayKey(dayKey);
  return toDayKey(new Date(y, m, d + n));
}

/** Calendar days from `a` to `b`. Negative when `b` is before `a`. */
export function daysBetween(a: string, b: string): number {
  // UTC has no daylight saving, so every UTC day has the same length.
  return (Date.UTC(...parseDayKey(b)) - Date.UTC(...parseDayKey(a))) / 86_400_000;
}

/** True for a real calendar date written as "YYYY-MM-DD". */
export function isDayKey(text: string): boolean {
  return /^[1-9]\d{3}-\d{2}-\d{2}$/.test(text) && toDayKey(dayKeyToLocalDate(text)) === text;
}
