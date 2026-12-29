import {
  computeTarget,
  estimatedGoalDay,
  maxLossLbPerWeek,
  minGoalWeightKg,
  type TargetInput,
  type TargetResult,
} from './targets';
import { cmToFeetInches, feetInchesToCm, lbToKg } from './units';

const base: TargetInput = {
  sex: 'male',
  age: 25,
  heightCm: 180,
  weightKg: 80,
  burnKcal: 2481.875,
  goalWeightKg: 75,
  rateLbPerWeek: 1,
  proteinGPerLb: 0.8,
  fatPct: 28,
};

const kinds = (result: TargetResult) => (result.ok ? [] : result.problems.map((p) => p.kind));
const run = (over: Partial<TargetInput>) => computeTarget({ ...base, ...over });

/** The suggestion must itself be allowed. */
function closest(over: Partial<TargetInput>): TargetInput {
  const result = run(over);
  if (result.ok || !result.closest) throw new Error('no suggestion');
  expect(computeTarget(result.closest).ok).toBe(true);
  return result.closest;
}

test('the fixed case from the plan', () => {
  expect(computeTarget(base)).toEqual({
    ok: true,
    target: { kcal: 1980, proteinG: 141, fatG: 62, carbsG: 215 },
  });
});

test('a rate of 0 is maintenance and a negative rate is a gain', () => {
  expect(run({ rateLbPerWeek: 0 })).toMatchObject({ target: { kcal: 2480 } });
  expect(run({ rateLbPerWeek: -0.5 })).toMatchObject({ target: { kcal: 2730 } });
});

test('loss is limited to 1% of body weight', () => {
  const limit = maxLossLbPerWeek(80);
  expect(limit).toBeCloseTo(1.7637, 4);
  expect(run({ rateLbPerWeek: limit, burnKcal: 3000 }).ok).toBe(true);
  expect(kinds(run({ rateLbPerWeek: limit + 0.01, burnKcal: 3000 }))).toEqual(['loss_rate']);
  expect(closest({ rateLbPerWeek: 3, burnKcal: 3000 }).rateLbPerWeek).toBe(1.76);
});

test('and to 2 lb a week for a heavy person', () => {
  const heavy = { weightKg: 130, burnKcal: 3500 };
  expect(run({ ...heavy, rateLbPerWeek: 2 }).ok).toBe(true);
  expect(kinds(run({ ...heavy, rateLbPerWeek: 2.01 }))).toEqual(['loss_rate']);
});

test.each([
  ['male', 1500],
  ['female', 1200],
] as const)('the %s floor of %i kcal', (sex, floor) => {
  expect(run({ sex, burnKcal: floor + 500 }).ok).toBe(true);
  expect(kinds(run({ sex, burnKcal: floor + 490 }))).toEqual(['floor']);
  const plan = closest({ sex, burnKcal: floor + 250 });
  expect(plan.rateLbPerWeek).toBe(0.5);
});

test('a burn below the floor suggests eating the floor', () => {
  const plan = closest({ burnKcal: 1400, rateLbPerWeek: 1 });
  expect(computeTarget(plan)).toMatchObject({ target: { kcal: 1500 } });
  expect(plan.rateLbPerWeek).toBeLessThan(0);
});

test('a goal below BMI 18.5', () => {
  const min = minGoalWeightKg(180);
  expect(run({ goalWeightKg: min }).ok).toBe(true);
  expect(kinds(run({ goalWeightKg: min - 0.01 }))).toEqual(['goal_weight']);
  expect(closest({ goalWeightKg: 50 }).goalWeightKg).toBeCloseTo(lbToKg(132.2), 6);
});

test('the suggestion for someone already under the minimum has no deficit', () => {
  const plan = closest({ weightKg: 55, goalWeightKg: 50, rateLbPerWeek: 1 });
  expect(plan.rateLbPerWeek).toBe(0);
});

test('under 18 has no suggestion', () => {
  expect(run({ age: 18 }).ok).toBe(true);
  expect(run({ age: 17 })).toMatchObject({ ok: false, closest: null });
  expect(kinds(run({ age: 17 }))).toEqual(['age']);
});

test('negative carbs are refused', () => {
  const big = { weightKg: 200, goalWeightKg: 100, burnKcal: 2100, proteinGPerLb: 1, fatPct: 30 };
  expect(kinds(run({ ...big, rateLbPerWeek: 0.5 }))).toEqual(['carbs']);
  const plan = closest({ ...big, rateLbPerWeek: 0.5 });
  expect(plan.proteinGPerLb).toBeLessThanOrEqual(1);
});

test('protein and fat must be in range', () => {
  expect(kinds(run({ proteinGPerLb: 0.69 }))).toEqual(['protein']);
  expect(kinds(run({ proteinGPerLb: 1.01 }))).toEqual(['protein']);
  expect(kinds(run({ fatPct: 24 }))).toEqual(['fat']);
  expect(kinds(run({ fatPct: 31 }))).toEqual(['fat']);
});

test('calories set by hand replace the calculation but keep the floor', () => {
  expect(run({ manualKcal: 1800 })).toMatchObject({ ok: true, target: { kcal: 1800 } });
  // The pace is not what decides the number here.
  expect(run({ manualKcal: 1800, rateLbPerWeek: 5 }).ok).toBe(true);
  expect(kinds(run({ manualKcal: 1499 }))).toEqual(['floor']);
  expect(closest({ manualKcal: 1000 }).manualKcal).toBe(1500);
});

test('the goal date follows the pace, and only in the right direction', () => {
  const today = '2026-03-07';
  expect(estimatedGoalDay(today, lbToKg(180), lbToKg(170), 1)).toBe('2026-05-16');
  expect(estimatedGoalDay(today, lbToKg(170), lbToKg(180), -1)).toBe('2026-05-16');
  expect(estimatedGoalDay(today, 80, 75, 0)).toBeNull();
  expect(estimatedGoalDay(today, 80, 75, -1)).toBeNull();
  expect(estimatedGoalDay(today, 75, 75, 1)).toBeNull();
});

test('height survives the trip through feet and inches', () => {
  expect(cmToFeetInches(feetInchesToCm(5, 11))).toEqual({ feet: 5, inches: 11 });
  expect(cmToFeetInches(182.87)).toEqual({ feet: 6, inches: 0 });
});
