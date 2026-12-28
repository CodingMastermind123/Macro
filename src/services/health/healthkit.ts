// The only file that imports the HealthKit library. It hands out plain objects
// so the rest of the app, and its tests, never touch native types.
import {
  isHealthDataAvailable,
  queryStatisticsCollectionForQuantity,
  queryWorkoutSamples,
  requestAuthorization,
} from '@kingstinct/react-native-healthkit';

import { addDays, dayKeyToLocalDate } from '@/domain/dates';

import { type DailyTotals, mergeDailyTotals } from './dailyTotals';

export type { DailyTotals };

export interface Workout {
  uuid: string;
  activityType: number;
  startAt: Date;
  endAt: Date;
  durationS: number;
  activeKcal: number | null;
  sourceName: string;
}

export function isAvailable(): boolean {
  return isHealthDataAvailable();
}

/**
 * Must resolve before any query: querying a type that was never requested
 * crashes the app. Both query functions below await it for that reason.
 * Resolving does not mean access was granted; HealthKit never says.
 */
export async function requestReadAccess(): Promise<void> {
  await requestAuthorization({
    toRead: [
      'HKWorkoutTypeIdentifier',
      'HKQuantityTypeIdentifierStepCount',
      'HKQuantityTypeIdentifierDistanceWalkingRunning',
      'HKQuantityTypeIdentifierActiveEnergyBurned',
      'HKQuantityTypeIdentifierBasalEnergyBurned',
    ],
  });
}

export async function getDailyTotals(fromDay: string, toDay: string): Promise<DailyTotals[]> {
  await requestReadAccess();

  const anchor = dayKeyToLocalDate(fromDay);
  const filter = {
    date: { startDate: anchor, endDate: dayKeyToLocalDate(addDays(toDay, 1)) },
  };
  const query = (
    identifier:
      | 'HKQuantityTypeIdentifierStepCount'
      | 'HKQuantityTypeIdentifierDistanceWalkingRunning'
      | 'HKQuantityTypeIdentifierActiveEnergyBurned'
      | 'HKQuantityTypeIdentifierBasalEnergyBurned',
    unit: 'count' | 'mi' | 'kcal',
  ) =>
    // Statistics queries merge overlapping sources (iPhone and Watch), which
    // summing raw samples would double count.
    queryStatisticsCollectionForQuantity(
      identifier,
      ['cumulativeSum'],
      anchor,
      { day: 1 },
      { filter, unit },
    );

  const [steps, distanceMi, activeKcal, restingKcal] = await Promise.all([
    query('HKQuantityTypeIdentifierStepCount', 'count'),
    query('HKQuantityTypeIdentifierDistanceWalkingRunning', 'mi'),
    query('HKQuantityTypeIdentifierActiveEnergyBurned', 'kcal'),
    query('HKQuantityTypeIdentifierBasalEnergyBurned', 'kcal'),
  ]);

  return mergeDailyTotals(fromDay, toDay, { steps, distanceMi, activeKcal, restingKcal });
}

/** Newest first. */
export async function getWorkouts(from: Date, to: Date): Promise<Workout[]> {
  await requestReadAccess();

  const workouts = await queryWorkoutSamples({
    filter: { date: { startDate: from, endDate: to } },
    limit: 0, // all
    ascending: false,
  });

  try {
    return await Promise.all(
      workouts.map(async (workout) => {
        const energy = await workout.getStatistic(
          'HKQuantityTypeIdentifierActiveEnergyBurned',
          'kcal',
        );
        return {
          uuid: workout.uuid,
          activityType: workout.workoutActivityType,
          startAt: workout.startDate,
          endAt: workout.endDate,
          durationS: workout.duration.quantity,
          activeKcal: energy?.sumQuantity?.quantity ?? null,
          sourceName: workout.sourceRevision.source.name,
        };
      }),
    );
  } finally {
    // Workouts are native proxies and must be released.
    workouts.forEach((workout) => workout.dispose());
  }
}
