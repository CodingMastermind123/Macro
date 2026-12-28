import { mergeDailyTotals } from './dailyTotals';

const bucket = (day: number, quantity?: number) => ({
  startDate: new Date(2026, 5, day),
  sumQuantity: quantity === undefined ? undefined : { quantity },
});

test('matches buckets by date and leaves missing values null', () => {
  const rows = mergeDailyTotals('2026-06-01', '2026-06-03', {
    // Out of order, with a gap on the 2nd.
    steps: [bucket(3, 300), bucket(1, 100)],
    distanceMi: [bucket(2, 0)],
    activeKcal: [bucket(1)],
    restingKcal: [],
  });

  expect(rows).toEqual([
    { day: '2026-06-01', steps: 100, distanceMi: null, activeKcal: null, restingKcal: null },
    { day: '2026-06-02', steps: null, distanceMi: 0, activeKcal: null, restingKcal: null },
    { day: '2026-06-03', steps: 300, distanceMi: null, activeKcal: null, restingKcal: null },
  ]);
});

test('ignores buckets outside the range or without a start date', () => {
  const rows = mergeDailyTotals('2026-06-02', '2026-06-02', {
    steps: [bucket(1, 1), bucket(3, 3), { sumQuantity: { quantity: 9 } }],
    distanceMi: [],
    activeKcal: [],
    restingKcal: [],
  });

  expect(rows).toEqual([
    { day: '2026-06-02', steps: null, distanceMi: null, activeKcal: null, restingKcal: null },
  ]);
});
