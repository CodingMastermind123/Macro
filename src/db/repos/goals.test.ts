import type { Db } from '../createDb';
import { openTestDb } from '../testDb';
import { getActiveGoal, type GoalPlan, saveGoalPlan } from './goals';
import { getProfile } from './profile';
import { getTargetForDay } from './targets';
import { deleteWeight, getWeights, saveWeight } from './weights';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const plan = (day: string, kcal: number): GoalPlan => ({
  profile: { sex: 'male', birthDate: '2000-01-01', heightCm: 180, activityFactor: 1.375 },
  goal: { startWeightKg: 80, goalWeightKg: 75, rateLbPerWeek: 1, proteinGPerLb: 0.8, fatPct: 28 },
  target: {
    effectiveDay: day,
    kcal,
    proteinG: 141,
    carbsG: 215,
    fatG: 62,
    burnKcal: 2481.875,
    method: 'formula',
  },
});

let db: Db;
beforeEach(async () => {
  db = await openTestDb();
});

test('a new target never changes what earlier days showed', async () => {
  await saveGoalPlan(db, plan('2026-03-01', 2000));
  await saveGoalPlan(db, plan('2026-03-10', 1800));

  expect(await getTargetForDay(db, '2026-02-28')).toBeNull();
  expect((await getTargetForDay(db, '2026-03-09'))?.kcal).toBe(2000);
  expect((await getTargetForDay(db, '2026-03-10'))?.kcal).toBe(1800);
  expect((await getTargetForDay(db, '2026-04-01'))?.kcal).toBe(1800);
});

test('there is one profile and one active goal, and one target a day', async () => {
  await saveGoalPlan(db, plan('2026-03-01', 2000));
  const second = plan('2026-03-01', 1900);
  await saveGoalPlan(db, {
    ...second,
    profile: { ...second.profile, activityFactor: 1.55 },
    goal: { ...second.goal, goalWeightKg: 72 },
  });

  expect((await getProfile(db))?.activityFactor).toBe(1.55);
  expect((await getActiveGoal(db))?.goalWeightKg).toBe(72);
  expect(await db.all('SELECT * FROM goals')).toHaveLength(2);
  expect(await db.all('SELECT * FROM targets')).toHaveLength(1);
});

test('a failing part saves nothing', async () => {
  const bad = plan('2026-03-01', -1);
  await expect(
    saveGoalPlan(db, { ...bad, weighIn: { day: '2026-03-01', weightKg: 80 } }),
  ).rejects.toThrow();

  expect(await getProfile(db)).toBeNull();
  expect(await getActiveGoal(db)).toBeNull();
  expect(await getWeights(db)).toEqual([]);
});

test('a second weight on a day replaces the first, and weights can be deleted', async () => {
  await saveWeight(db, '2026-03-02', 81);
  await saveWeight(db, '2026-03-01', 82);
  const [{ id }] = await getWeights(db);
  await saveWeight(db, '2026-03-02', 80);

  expect(await getWeights(db)).toEqual([
    { id, day: '2026-03-02', weightKg: 80 },
    expect.objectContaining({ day: '2026-03-01' }),
  ]);
  await deleteWeight(db, id);
  expect(await getWeights(db)).toHaveLength(1);
});
