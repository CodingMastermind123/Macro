import { currentWeightKg, trendWeightKg, weeklyChangeKg } from './trend';

const at = (day: string, weightKg: number) => ({ day, weightKg });
const TODAY = '2026-03-14';

test('no entries give no trend and no rate', () => {
  expect(trendWeightKg([], TODAY)).toBeNull();
  expect(currentWeightKg([], TODAY)).toBeNull();
  expect(weeklyChangeKg([], TODAY)).toBeNull();
});

test('the trend is the mean of the last 7 calendar days, gaps and all', () => {
  const entries = [at('2026-03-07', 100), at('2026-03-08', 80), at('2026-03-14', 82)];
  expect(trendWeightKg(entries, TODAY)).toBe(81);
});

test('with nothing recent, the latest weight stands in, never a future one', () => {
  const entries = [at('2026-02-20', 85), at('2026-01-01', 90), at('2026-04-01', 70)];
  expect(trendWeightKg(entries, TODAY)).toBeNull();
  expect(currentWeightKg(entries, TODAY)).toBe(85);
});

test('the rate uses real dates and keeps its sign', () => {
  const losing = [at('2026-03-01', 81), at('2026-03-02', 80.9), at('2026-03-11', 80)];
  expect(weeklyChangeKg(losing, TODAY)).toBeCloseTo(-0.7, 10);
  const gaining = losing.map((e) => ({ ...e, weightKg: 160 - e.weightKg }));
  expect(weeklyChangeKg(gaining, TODAY)).toBeCloseTo(0.7, 10);
});

test('too few entries, too short a span or old entries give no rate', () => {
  expect(weeklyChangeKg([at('2026-03-01', 81), at('2026-03-14', 80)], TODAY)).toBeNull();
  const short = [at('2026-03-08', 81), at('2026-03-10', 80), at('2026-03-14', 80)];
  expect(weeklyChangeKg(short, TODAY)).toBeNull();
  const old = [at('2026-01-01', 81), at('2026-01-10', 80), at('2026-01-20', 80)];
  expect(weeklyChangeKg(old, TODAY)).toBeNull();
});
