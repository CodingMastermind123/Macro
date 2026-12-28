import type { FoodDraft, Nutrients, PartialNutrients, Unit } from './types';

type Serving = Pick<FoodDraft, 'basis' | 'servingSize' | 'servingSizeUnit'>;
type Food = Serving & PartialNutrients;

const UNITS: Unit[] = ['serving', 'g', 'ml'];
const MISMATCH_RATIO = 0.25;
const MISMATCH_KCAL = 20;

/**
 * How many times the stated nutrients are eaten, or `null` when the unit cannot
 * be converted. ml is never turned into g or the other way round, because that
 * needs a density we do not have.
 */
function factor(food: Serving, amount: number, unit: Unit): number | null {
  const size = food.servingSize !== null && food.servingSize > 0 ? food.servingSize : null;
  if (food.basis === 'per_serving') {
    if (unit === 'serving') return amount;
    return size !== null && food.servingSizeUnit === unit ? amount / size : null;
  }
  const measure = food.basis === 'per_100g' ? 'g' : 'ml';
  if (unit === measure) return amount / 100;
  if (unit === 'serving' && size !== null && food.servingSizeUnit === measure) {
    return (amount * size) / 100;
  }
  return null;
}

/** Only the units that `computeTotals` can convert. */
export function availableUnits(food: Serving): Unit[] {
  return UNITS.filter((unit) => factor(food, 1, unit) !== null);
}

/** Unrounded totals, or `null` when the unit is not available for this food. */
export function computeTotals(food: Food & Nutrients, amount: number, unit: Unit): Nutrients | null;
export function computeTotals(food: Food, amount: number, unit: Unit): PartialNutrients | null;
export function computeTotals(food: Food, amount: number, unit: Unit): PartialNutrients | null {
  const f = factor(food, amount, unit);
  if (f === null) return null;
  const scale = (value: number | null) => (value === null ? null : value * f);
  return {
    kcal: scale(food.kcal),
    proteinG: scale(food.proteinG),
    carbsG: scale(food.carbsG),
    fatG: scale(food.fatG),
  };
}

export const isValidAmount = (value: number | null): value is number =>
  value !== null && Number.isFinite(value) && value > 0;

export const isValidNutrient = (value: number | null): value is number =>
  value !== null && Number.isFinite(value) && value >= 0;

/** A decimal typed with either "." or ",". `null` for anything else. */
export function parseDecimal(text: string): number | null {
  const trimmed = text.trim();
  if (!/^(\d+([.,]\d*)?|[.,]\d+)$/.test(trimmed)) return null;
  const value = Number(trimmed.replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

/**
 * True when the calories are far from what the macros add up to. It is a
 * warning only, since fiber and alcohol cause real gaps.
 */
export function hasEnergyMismatch({ kcal, proteinG, carbsG, fatG }: PartialNutrients): boolean {
  if (kcal === null || proteinG === null || carbsG === null || fatG === null) return false;
  const expected = 4 * proteinG + 4 * carbsG + 9 * fatG;
  const gap = Math.abs(kcal - expected);
  return gap > MISMATCH_KCAL && gap > MISMATCH_RATIO * expected;
}
