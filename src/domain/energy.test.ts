import { ageOn, formulaBurn, restingKcal } from './energy';

test('resting burn matches the fixed cases', () => {
  expect(restingKcal('male', 80, 180, 25)).toBe(1805);
  expect(restingKcal('female', 60, 165, 30)).toBe(1320.25);
  expect(formulaBurn(1805, 1.375)).toBe(2481.875);
});

test('age counts whole years, changing on the birthday', () => {
  expect(ageOn('2000-06-15', '2025-06-14')).toBe(24);
  expect(ageOn('2000-06-15', '2025-06-15')).toBe(25);
  expect(ageOn('2000-02-29', '2025-02-28')).toBe(24);
  expect(ageOn('2000-02-29', '2025-03-01')).toBe(25);
});
