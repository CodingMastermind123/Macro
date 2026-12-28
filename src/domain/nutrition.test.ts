import {
  availableUnits,
  computeTotals,
  hasEnergyMismatch,
  isValidAmount,
  isValidNutrient,
  parseDecimal,
} from './nutrition';
import type { Basis, Unit } from './types';

const food = (
  basis: Basis,
  servingSize: number | null = null,
  servingSizeUnit: 'g' | 'ml' | null = null,
) => ({ basis, servingSize, servingSizeUnit, kcal: 200, proteinG: 10, carbsG: 20, fatG: 8 });

const times = (f: number) => ({ kcal: 200 * f, proteinG: 10 * f, carbsG: 20 * f, fatG: 8 * f });

// Every basis with every unit, for no serving size, one in g and one in ml.
test.each<[Basis, 'g' | 'ml' | null, Unit, number, number | null]>([
  ['per_100g', null, 'g', 150, 1.5],
  ['per_100g', null, 'ml', 150, null],
  ['per_100g', null, 'serving', 2, null],
  ['per_100g', 'g', 'g', 150, 1.5],
  ['per_100g', 'g', 'ml', 150, null],
  ['per_100g', 'g', 'serving', 2, 0.6],
  ['per_100g', 'ml', 'g', 150, 1.5],
  ['per_100g', 'ml', 'ml', 150, null],
  ['per_100g', 'ml', 'serving', 2, null],
  ['per_100ml', null, 'g', 150, null],
  ['per_100ml', null, 'ml', 250, 2.5],
  ['per_100ml', null, 'serving', 2, null],
  ['per_100ml', 'g', 'g', 150, null],
  ['per_100ml', 'g', 'ml', 250, 2.5],
  ['per_100ml', 'g', 'serving', 2, null],
  ['per_100ml', 'ml', 'g', 150, null],
  ['per_100ml', 'ml', 'ml', 250, 2.5],
  ['per_100ml', 'ml', 'serving', 2, 0.6],
  ['per_serving', null, 'g', 60, null],
  ['per_serving', null, 'ml', 60, null],
  ['per_serving', null, 'serving', 2, 2],
  ['per_serving', 'g', 'g', 60, 2],
  ['per_serving', 'g', 'ml', 60, null],
  ['per_serving', 'g', 'serving', 2, 2],
  ['per_serving', 'ml', 'g', 60, null],
  ['per_serving', 'ml', 'ml', 60, 2],
  ['per_serving', 'ml', 'serving', 2, 2],
])('%s, serving in %s, %s %s', (basis, sizeUnit, unit, amount, expected) => {
  const f = food(basis, sizeUnit === null ? null : 30, sizeUnit);
  expect(computeTotals(f, amount, unit)).toEqual(expected === null ? null : times(expected));
  expect(availableUnits(f).includes(unit)).toBe(expected !== null);
});

test('a serving size of zero offers no conversion', () => {
  expect(availableUnits(food('per_serving', 0, 'g'))).toEqual(['serving']);
  expect(availableUnits(food('per_100g', 0, 'g'))).toEqual(['g']);
});

test('unknown nutrients stay unknown, and zero stays zero', () => {
  const f = { ...food('per_100g'), proteinG: null, fatG: 0 };
  expect(computeTotals(f, 50, 'g')).toEqual({ kcal: 100, proteinG: null, carbsG: 10, fatG: 0 });
});

test('totals are not rounded', () => {
  expect(computeTotals(food('per_100g'), 33, 'g')?.proteinG).toBeCloseTo(3.3, 10);
});

test('amounts are above zero, nutrients at least zero, all finite', () => {
  expect([0, -1, NaN, Infinity, null, 0.1].map(isValidAmount)).toEqual([
    false, false, false, false, false, true,
  ]);
  expect([0, -1, NaN, Infinity, null, 0.1].map(isValidNutrient)).toEqual([
    true, false, false, false, false, true,
  ]);
});

test.each([
  ['12', 12],
  ['1.5', 1.5],
  ['1,5', 1.5],
  [',5', 0.5],
  ['3.', 3],
  [' 7 ', 7],
  ['', null],
  ['.', null],
  ['-1', null],
  ['1,000.5', null],
  ['1e3', null],
  ['abc', null],
])('parseDecimal(%j) is %s', (text, expected) => {
  expect(parseDecimal(text)).toBe(expected);
});

test('warns only when the gap is over both 25% and 20 kcal', () => {
  const macros = { proteinG: 10, carbsG: 10, fatG: 0 }; // 80 kcal
  expect(hasEnergyMismatch({ ...macros, kcal: 100 })).toBe(false); // exactly 20 and 25%
  expect(hasEnergyMismatch({ ...macros, kcal: 101 })).toBe(true);
  expect(hasEnergyMismatch({ ...macros, kcal: 59 })).toBe(true);
  // 25 kcal over 800 is above 20 kcal but far under 25%.
  expect(hasEnergyMismatch({ proteinG: 100, carbsG: 100, fatG: 0, kcal: 825 })).toBe(false);
  // 10 kcal over 5 is above 25% but under 20 kcal.
  expect(hasEnergyMismatch({ proteinG: 0, carbsG: 0, fatG: 0, kcal: 10 })).toBe(false);
  expect(hasEnergyMismatch({ ...macros, fatG: null, kcal: 500 })).toBe(false);
});
