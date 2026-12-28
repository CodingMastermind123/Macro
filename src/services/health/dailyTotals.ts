import { addDays, daysBetween, toDayKey } from '@/domain/dates';

export interface DailyTotals {
  day: string;
  steps: number | null;
  distanceMi: number | null;
  activeKcal: number | null;
  restingKcal: number | null;
}

export type Metric = Exclude<keyof DailyTotals, 'day'>;

/** The part of a HealthKit statistics bucket that is read. */
export interface Bucket {
  startDate?: Date;
  sumQuantity?: { quantity: number };
}

/**
 * One row per day from `fromDay` to `toDay` inclusive. Buckets are matched by
 * the local date of `startDate`, because days without data may be absent. A
 * missing value stays null: HealthKit cannot tell "no data" from "denied".
 */
export function mergeDailyTotals(
  fromDay: string,
  toDay: string,
  buckets: Record<Metric, readonly Bucket[]>,
): DailyTotals[] {
  const rows = new Map<string, DailyTotals>();
  for (let i = 0; i <= daysBetween(fromDay, toDay); i++) {
    const day = addDays(fromDay, i);
    rows.set(day, { day, steps: null, distanceMi: null, activeKcal: null, restingKcal: null });
  }

  for (const metric of Object.keys(buckets) as Metric[]) {
    for (const { startDate, sumQuantity } of buckets[metric]) {
      const row = startDate && rows.get(toDayKey(startDate));
      if (row) row[metric] = sumQuantity?.quantity ?? null;
    }
  }

  return [...rows.values()];
}
