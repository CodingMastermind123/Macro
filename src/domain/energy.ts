// Energy burned. Estimates only: the weight trend has the final say.
import { dayKeyToLocalDate } from './dates';

export type Sex = 'male' | 'female';

/** Every factor already includes exercise, so workouts are never added on top. */
export const ACTIVITY_LEVELS = [
  { factor: 1.2, name: 'Sedentary', description: 'Desk job and little or no exercise.' },
  { factor: 1.375, name: 'Light', description: 'Exercise 1 to 3 days a week, included here.' },
  { factor: 1.55, name: 'Moderate', description: 'Exercise 3 to 5 days a week, included here.' },
  { factor: 1.725, name: 'Very active', description: 'Hard exercise 6 to 7 days a week, included here.' },
] as const;

/** Whole years on `today`, both day keys. */
export function ageOn(birthDay: string, today: string): number {
  const birth = dayKeyToLocalDate(birthDay);
  const now = dayKeyToLocalDate(today);
  const beforeBirthday =
    now.getMonth() < birth.getMonth() ||
    (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate());
  return now.getFullYear() - birth.getFullYear() - (beforeBirthday ? 1 : 0);
}

/** Mifflin-St Jeor. */
export function restingKcal(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
}

export const formulaBurn = (resting: number, activityFactor: number) => resting * activityFactor;
