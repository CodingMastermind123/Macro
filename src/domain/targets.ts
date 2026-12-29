// Turns a burn and a goal into daily targets. It takes one burn number and knows
// nothing about workouts, so they cannot be counted twice.
import { addDays } from './dates';
import type { Sex } from './energy';
import type { Nutrients } from './types';
import { kgToLb, lbToKg } from './units';

export const KCAL_PER_DAY_PER_LB_WEEK = 500;
export const MAX_LOSS_LB_PER_WEEK = 2;
export const MAX_LOSS_BODY_FRACTION = 0.01;
export const KCAL_FLOOR: Record<Sex, number> = { male: 1500, female: 1200 };
export const MIN_BMI = 18.5;
export const MIN_AGE = 18;
export const PROTEIN_G_PER_LB = { min: 0.7, max: 1, default: 0.8 };
export const FAT_PCT = { min: 25, max: 30, default: 28 };

const RATE_STEP = 0.05;

export interface TargetInput {
  sex: Sex;
  age: number;
  heightCm: number;
  /** The trend weight, or else the latest one. */
  weightKg: number;
  burnKcal: number;
  goalWeightKg: number;
  /** Positive is a loss, 0 is maintenance, negative is a gain. */
  rateLbPerWeek: number;
  proteinGPerLb: number;
  fatPct: number;
  /** Calories chosen by hand. They replace the calculated ones. */
  manualKcal?: number | null;
}

export type ProblemKind =
  | 'age'
  | 'goal_weight'
  | 'loss_rate'
  | 'floor'
  | 'carbs'
  | 'protein'
  | 'fat';

export interface Problem {
  kind: ProblemKind;
  message: string;
}

export type TargetResult =
  | { ok: true; target: Nutrients }
  /** `closest` is the nearest plan that passes, when there is one. */
  | { ok: false; problems: Problem[]; closest: TargetInput | null };

export const minGoalWeightKg = (heightCm: number) => MIN_BMI * (heightCm / 100) ** 2;

export const maxLossLbPerWeek = (weightKg: number) =>
  Math.min(MAX_LOSS_LB_PER_WEEK, MAX_LOSS_BODY_FRACTION * kgToLb(weightKg));

/** Calories to the nearest 10, protein and fat to grams, carbs from those. */
function macros(input: TargetInput): Nutrients {
  const kcal =
    input.manualKcal != null
      ? Math.round(input.manualKcal)
      : Math.round((input.burnKcal - input.rateLbPerWeek * KCAL_PER_DAY_PER_LB_WEEK) / 10) * 10;
  const proteinG = Math.round(input.proteinGPerLb * kgToLb(input.weightKg));
  const fatG = Math.round((kcal * input.fatPct) / 100 / 9);
  const carbsG = Math.round((kcal - 4 * proteinG - 9 * fatG) / 4);
  return { kcal, proteinG, carbsG, fatG };
}

// Shown limits are rounded toward the allowed side.
const roundDown = (value: number, step: number) => Math.floor(value / step + 1e-9) * step;
const shownLb = (kg: number) => (Math.ceil(kgToLb(kg) * 10) / 10).toFixed(1);

function check(input: TargetInput, target: Nutrients): Problem[] {
  const problems: Problem[] = [];
  const add = (kind: ProblemKind, message: string) => problems.push({ kind, message });

  if (input.age < MIN_AGE) add('age', `Targets are only worked out for age ${MIN_AGE} and over.`);
  if (input.goalWeightKg < minGoalWeightKg(input.heightCm)) {
    add(
      'goal_weight',
      `That goal is below a BMI of ${MIN_BMI}. The lowest goal for your height is ${shownLb(minGoalWeightKg(input.heightCm))} lb.`,
    );
  }
  // A hand-picked number is held to the calorie floor rather than to a pace.
  if (input.manualKcal == null && input.rateLbPerWeek > maxLossLbPerWeek(input.weightKg) + 1e-9) {
    add(
      'loss_rate',
      `Losing faster than ${roundDown(maxLossLbPerWeek(input.weightKg), 0.01).toFixed(2)} lb a week is not allowed at your weight.`,
    );
  }
  if (target.kcal < KCAL_FLOOR[input.sex]) {
    add(
      'floor',
      `That would be ${target.kcal} kcal a day, below the minimum of ${KCAL_FLOOR[input.sex]}.`,
    );
  }
  if (target.carbsG < 0) {
    add('carbs', 'Protein and fat alone are more than the calories, leaving less than 0 g of carbs.');
  }
  const { min: pMin, max: pMax } = PROTEIN_G_PER_LB;
  if (input.proteinGPerLb < pMin || input.proteinGPerLb > pMax) {
    add('protein', `Protein must be between ${pMin} and ${pMax} g per lb.`);
  }
  if (input.fatPct < FAT_PCT.min || input.fatPct > FAT_PCT.max) {
    add('fat', `Fat must be between ${FAT_PCT.min}% and ${FAT_PCT.max}% of calories.`);
  }
  return problems;
}

const passes = (input: TargetInput) => check(input, macros(input)).length === 0;

const within = (value: number, { min, max }: { min: number; max: number }) =>
  Math.min(max, Math.max(min, value));

/** The requested plan with as little changed as possible so that it passes. */
function closestPlan(input: TargetInput): TargetInput | null {
  if (input.age < MIN_AGE) return null;
  const base: TargetInput = {
    ...input,
    manualKcal: null,
    // Rounded up to 0.1 lb, so the number shown is itself allowed.
    goalWeightKg:
      input.goalWeightKg < minGoalWeightKg(input.heightCm)
        ? lbToKg(Number(shownLb(minGoalWeightKg(input.heightCm))))
        : input.goalWeightKg,
    proteinGPerLb: within(input.proteinGPerLb, PROTEIN_G_PER_LB),
    fatPct: within(input.fatPct, FAT_PCT),
  };

  // Raising the goal can leave nothing to lose. A deficit would then lead away from it.
  if (base.goalWeightKg > input.goalWeightKg && base.weightKg <= base.goalWeightKg) {
    base.rateLbPerWeek = Math.min(base.rateLbPerWeek, 0);
  }

  // A hand-picked number that is too low is raised to the floor.
  if (input.manualKcal != null) {
    const raised = { ...base, manualKcal: Math.max(input.manualKcal, KCAL_FLOOR[input.sex]) };
    if (passes(raised)) return raised;
  }

  // First a slower pace, then also the least protein and fat.
  const leanest = { ...base, proteinGPerLb: PROTEIN_G_PER_LB.min, fatPct: FAT_PCT.min };
  const fastest = Math.min(base.rateLbPerWeek, maxLossLbPerWeek(base.weightKg));
  for (const plan of [base, leanest]) {
    for (let i = 0; i <= 100; i++) {
      // The first try keeps an already allowed pace exactly as typed.
      const rate =
        i === 0 ? roundDown(fastest, 0.01) : roundDown(fastest, RATE_STEP) - (i - 1) * RATE_STEP;
      const candidate = { ...plan, rateLbPerWeek: Math.round(rate * 100) / 100 };
      if (passes(candidate)) return candidate;
    }
  }
  return null;
}

export function computeTarget(input: TargetInput): TargetResult {
  const target = macros(input);
  const problems = check(input, target);
  if (problems.length === 0) return { ok: true, target };
  return { ok: false, problems, closest: closestPlan(input) };
}

/**
 * The day the goal is reached at this pace, or `null` when the pace does not lead
 * there.
 */
export function estimatedGoalDay(
  today: string,
  weightKg: number,
  goalWeightKg: number,
  rateLbPerWeek: number,
): string | null {
  const toLose = kgToLb(weightKg - goalWeightKg);
  if (rateLbPerWeek === 0 || Math.sign(toLose) !== Math.sign(rateLbPerWeek)) return null;
  return addDays(today, Math.ceil((toLose / rateLbPerWeek) * 7));
}
