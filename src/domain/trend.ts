// The weight trend. Daily weights are noisy, so single values are not used alone.
import { addDays, daysBetween } from './dates';

export interface Weight {
  day: string;
  weightKg: number;
}

export const TREND_DAYS = 7;
export const RATE_WINDOW_DAYS = 28;
export const RATE_MIN_ENTRIES = 3;
export const RATE_MIN_SPAN_DAYS = 7;

const lastDays = (entries: Weight[], today: string, days: number) => {
  const from = addDays(today, 1 - days);
  return entries.filter((e) => e.day >= from && e.day <= today);
};

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** Mean of the entries in the 7 calendar days ending today, or `null` for none. */
export function trendWeightKg(entries: Weight[], today: string): number | null {
  const recent = lastDays(entries, today, TREND_DAYS);
  return recent.length ? mean(recent.map((e) => e.weightKg)) : null;
}

/** The trend, or else the latest weight ever entered. */
export function currentWeightKg(entries: Weight[], today: string): number | null {
  const past = entries.filter((e) => e.day <= today).sort((a, b) => a.day.localeCompare(b.day));
  return trendWeightKg(past, today) ?? past.at(-1)?.weightKg ?? null;
}

/**
 * Least-squares change over the last 4 weeks, by real dates so gaps count.
 * Negative when losing. `null` with too little data.
 */
export function weeklyChangeKg(entries: Weight[], today: string): number | null {
  const recent = lastDays(entries, today, RATE_WINDOW_DAYS);
  if (recent.length < RATE_MIN_ENTRIES) return null;
  const xs = recent.map((e) => daysBetween(today, e.day));
  if (Math.max(...xs) - Math.min(...xs) < RATE_MIN_SPAN_DAYS) return null;
  const x = mean(xs);
  const y = mean(recent.map((e) => e.weightKg));
  const covariance = recent.reduce((sum, e, i) => sum + (xs[i] - x) * (e.weightKg - y), 0);
  const variance = xs.reduce((sum, value) => sum + (value - x) ** 2, 0);
  return (covariance / variance) * 7;
}
