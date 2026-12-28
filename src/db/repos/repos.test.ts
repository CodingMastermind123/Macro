import type { ResolvedFood } from '@/domain/types';

import type { Db } from '../createDb';
import { openTestDb } from '../testDb';
import { archiveFood, findFoodBySource, getFood, getSavedFoods, updateFood } from './foods';
import {
  deleteEntry,
  getDay,
  getDayTotals,
  getEntry,
  getRecentFoods,
  insertEntry,
  logFood,
  type NewEntry,
  relog,
  updateEntryAmount,
} from './logEntries';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const DAY = '2026-03-08';
const at = (minute: number) => new Date(2026, 2, 8, 12, minute);

const oats: ResolvedFood = {
  name: 'Oats',
  brand: null,
  source: 'manual',
  sourceId: null,
  barcode: null,
  basis: 'per_100g',
  kcal: 380,
  proteinG: 13,
  carbsG: 66,
  fatG: 7,
  servingLabel: '1 cup',
  servingSize: 80,
  servingSizeUnit: 'g',
};

const entry = (over: Partial<NewEntry> = {}): NewEntry => ({
  food: oats,
  foodId: null,
  isSaved: false,
  amount: 50,
  unit: 'g',
  day: DAY,
  ...over,
});

let db: Db;
beforeEach(async () => {
  db = await openTestDb();
});

test('logs a food with a snapshot and unrounded totals', async () => {
  const id = await logFood(db, entry({ amount: 33 }), at(0));
  const saved = await getEntry(db, id);
  expect(saved).toMatchObject({ day: DAY, amount: 33, unit: 'g', food: { name: 'Oats' } });
  expect(saved?.totals.kcal).toBeCloseTo(125.4, 10);
  expect(await getFood(db, saved!.foodId!)).toMatchObject({ name: 'Oats', isSaved: false });
});

test('editing, archiving and deleting a food leave past entries unchanged', async () => {
  const id = await logFood(db, entry(), at(0));
  const before = await getEntry(db, id);
  const foodId = before!.foodId!;

  await updateFood(db, foodId, { ...oats, name: 'Changed', kcal: 1 }, true);
  expect(await getEntry(db, id)).toEqual(before);

  await archiveFood(db, foodId);
  expect(await getEntry(db, id)).toEqual(before);

  await db.run('DELETE FROM foods WHERE id = ?', [foodId]);
  expect(await getEntry(db, id)).toEqual({ ...before, foodId: null });
});

test('editing an amount uses the snapshot, not the food as it is now', async () => {
  const id = await logFood(db, entry(), at(0));
  await updateFood(db, (await getEntry(db, id))!.foodId!, { ...oats, kcal: 1 }, false);

  await updateEntryAmount(db, id, 2, 'serving');

  expect(await getEntry(db, id)).toMatchObject({
    amount: 2,
    unit: 'serving',
    totals: { kcal: 608 },
  });
});

test('rejects a unit or amount that cannot be saved, writing nothing', async () => {
  await expect(logFood(db, entry({ unit: 'ml' }))).rejects.toThrow('cannot be measured');
  await expect(logFood(db, entry({ amount: 0 }))).rejects.toThrow('above 0');
  expect(await db.all('SELECT * FROM foods')).toEqual([]);

  const id = await logFood(db, entry(), at(0));
  await expect(updateEntryAmount(db, id, 1, 'ml')).rejects.toThrow('cannot be measured');
  expect(await getEntry(db, id)).toMatchObject({ amount: 50, unit: 'g' });
});

test('a failed entry insert also rolls back the food', async () => {
  await expect(logFood(db, entry({ day: 'yesterday' }))).rejects.toThrow();
  expect(await db.all('SELECT * FROM foods')).toEqual([]);
});

test('reuses the stored food by id, or by source id', async () => {
  const usda = { ...oats, source: 'usda' as const, sourceId: '173904' };
  const first = await getEntry(db, await logFood(db, entry({ food: usda, isSaved: true }), at(0)));
  await logFood(db, entry({ food: { ...usda, kcal: 400 }, isSaved: true }), at(1));
  await logFood(db, entry({ food: usda, foodId: first!.foodId, isSaved: true }), at(2));

  expect(await db.all('SELECT * FROM foods')).toHaveLength(1);
  expect(await findFoodBySource(db, 'usda', '173904')).toMatchObject({ id: first!.foodId });
});

test('logging an archived food brings it back', async () => {
  const id = await logFood(db, entry({ isSaved: true }), at(0));
  const foodId = (await getEntry(db, id))!.foodId!;
  await archiveFood(db, foodId);
  expect(await getSavedFoods(db)).toEqual([]);

  await logFood(db, entry({ foodId, isSaved: true }), at(1));
  expect(await getSavedFoods(db)).toHaveLength(1);
});

test('day totals add up one day only, and an empty day is null', async () => {
  await logFood(db, entry({ amount: 100 }), at(0));
  await logFood(db, entry({ amount: 50 }), at(1));
  await logFood(db, entry({ day: '2026-03-07' }), at(2));

  expect(await getDay(db, DAY)).toHaveLength(2);
  expect(await getDayTotals(db, DAY)).toEqual({ kcal: 570, proteinG: 19.5, carbsG: 99, fatG: 10.5 });
  expect(await getDayTotals(db, '2026-01-01')).toBeNull();
});

test('recents list each food once, by last use, without archived foods', async () => {
  const oatsId = (await getEntry(db, await logFood(db, entry(), at(0))))!.foodId!;
  await logFood(db, entry({ food: { ...oats, name: 'Rice' } }), at(1));
  const egg = await getEntry(db, await logFood(db, entry({ food: { ...oats, name: 'Egg' } }), at(2)));
  await logFood(db, entry({ foodId: oatsId, amount: 75 }), at(3));

  const recents = await getRecentFoods(db, 10);
  expect(recents.map((r) => [r.food.name, r.lastEntry.amount])).toEqual([
    ['Oats', 75],
    ['Egg', 50],
    ['Rice', 50],
  ]);
  expect(await getRecentFoods(db, 1)).toHaveLength(1);

  await archiveFood(db, egg!.foodId!);
  expect((await getRecentFoods(db, 10)).map((r) => r.food.name)).toEqual(['Oats', 'Rice']);
});

test('relog repeats the amount on the given day', async () => {
  const id = await logFood(db, entry({ amount: 75 }), at(0));
  const copy = await relog(db, id, '2026-03-09', at(5));

  expect(copy).not.toBe(id);
  expect(await getEntry(db, copy)).toMatchObject({
    day: '2026-03-09',
    loggedAt: at(5).toISOString(),
    amount: 75,
    totals: (await getEntry(db, id))!.totals,
  });
});

test('a deleted entry can be put back as it was', async () => {
  const id = await logFood(db, entry(), at(0));
  const before = (await getEntry(db, id))!;

  await deleteEntry(db, id);
  expect(await getDay(db, DAY)).toEqual([]);

  await insertEntry(db, before);
  expect(await getEntry(db, id)).toEqual(before);
});
