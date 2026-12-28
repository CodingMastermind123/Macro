import { randomUUID } from 'expo-crypto';

import { computeTotals, isValidAmount } from '@/domain/nutrition';
import type { Basis, FoodSource, Nutrients, ResolvedFood, Unit } from '@/domain/types';

import type { Db, Tx } from '../createDb';
import {
  createFood,
  findFoodBySource,
  type Food,
  type FoodRecord,
  getFood,
  toFood,
  updateFood,
} from './foods';

/** A food as it was when it was logged, with the amount eaten. */
export interface LogEntry {
  id: string;
  day: string;
  loggedAt: string;
  foodId: string | null;
  food: ResolvedFood;
  amount: number;
  unit: Unit;
  totals: Nutrients;
}

interface EntryRecord {
  id: string;
  day: string;
  logged_at: string;
  food_id: string | null;
  name: string;
  brand: string | null;
  source: FoodSource;
  basis: Basis;
  base_kcal: number;
  base_protein_g: number;
  base_carbs_g: number;
  base_fat_g: number;
  serving_label: string | null;
  serving_size: number | null;
  serving_size_unit: 'g' | 'ml' | null;
  amount: number;
  unit: Unit;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

const toEntry = (row: EntryRecord): LogEntry => ({
  id: row.id,
  day: row.day,
  loggedAt: row.logged_at,
  foodId: row.food_id,
  food: {
    name: row.name,
    brand: row.brand,
    source: row.source,
    sourceId: null,
    barcode: null,
    basis: row.basis,
    kcal: row.base_kcal,
    proteinG: row.base_protein_g,
    carbsG: row.base_carbs_g,
    fatG: row.base_fat_g,
    servingLabel: row.serving_label,
    servingSize: row.serving_size,
    servingSizeUnit: row.serving_size_unit,
  },
  amount: row.amount,
  unit: row.unit,
  totals: { kcal: row.kcal, proteinG: row.protein_g, carbsG: row.carbs_g, fatG: row.fat_g },
});

function totalsFor(food: ResolvedFood, amount: number, unit: Unit): Nutrients {
  if (!isValidAmount(amount)) throw new Error('Amount must be above 0.');
  const totals = computeTotals(food, amount, unit);
  if (!totals) throw new Error(`"${food.name}" cannot be measured in ${unit}.`);
  return totals;
}

/** Writes the entry exactly as given. Also used to undo a delete. */
export async function insertEntry(db: Tx, entry: LogEntry, now = new Date()): Promise<void> {
  const { food, totals } = entry;
  await db.run(
    `INSERT INTO log_entries (id, day, logged_at, food_id, name, brand, source, basis, base_kcal,
       base_protein_g, base_carbs_g, base_fat_g, serving_label, serving_size, serving_size_unit,
       amount, unit, kcal, protein_g, carbs_g, fat_g, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.id,
      entry.day,
      entry.loggedAt,
      entry.foodId,
      food.name,
      food.brand,
      food.source,
      food.basis,
      food.kcal,
      food.proteinG,
      food.carbsG,
      food.fatG,
      food.servingLabel,
      food.servingSize,
      food.servingSizeUnit,
      entry.amount,
      entry.unit,
      totals.kcal,
      totals.proteinG,
      totals.carbsG,
      totals.fatG,
      now.toISOString(),
      now.toISOString(),
    ],
  );
}

export interface NewEntry {
  food: ResolvedFood;
  /** The stored food this came from, if any. */
  foodId: string | null;
  isSaved: boolean;
  amount: number;
  unit: Unit;
  day: string;
}

/** Creates or updates the food and logs it, both or neither. */
export async function logFood(db: Db, input: NewEntry, now = new Date()): Promise<string> {
  const { food, amount, unit, day, isSaved } = input;
  const totals = totalsFor(food, amount, unit);
  return db.transaction(async (tx) => {
    let existing: Food | null = input.foodId ? await getFood(tx, input.foodId) : null;
    if (!existing && food.sourceId) {
      existing = await findFoodBySource(tx, food.source, food.sourceId);
    }
    let foodId: string;
    if (existing) {
      foodId = existing.id;
      await updateFood(tx, foodId, food, isSaved, now);
    } else {
      foodId = await createFood(tx, food, isSaved, now);
    }
    const id = randomUUID();
    await insertEntry(
      tx,
      { id, day, loggedAt: now.toISOString(), foodId, food, amount, unit, totals },
      now,
    );
    return id;
  });
}

export async function getEntry(db: Tx, id: string): Promise<LogEntry | null> {
  const row = await db.get<EntryRecord>('SELECT * FROM log_entries WHERE id = ?', [id]);
  return row && toEntry(row);
}

/** Recomputes from the entry's own snapshot, not from the food as it is now. */
export async function updateEntryAmount(
  db: Db,
  id: string,
  amount: number,
  unit: Unit,
  now = new Date(),
): Promise<void> {
  await db.transaction(async (tx) => {
    const entry = await getEntry(tx, id);
    if (!entry) throw new Error('This entry no longer exists.');
    const totals = totalsFor(entry.food, amount, unit);
    await tx.run(
      `UPDATE log_entries SET amount = ?, unit = ?, kcal = ?, protein_g = ?, carbs_g = ?,
         fat_g = ?, updated_at = ? WHERE id = ?`,
      [amount, unit, totals.kcal, totals.proteinG, totals.carbsG, totals.fatG, now.toISOString(), id],
    );
  });
}

export async function deleteEntry(db: Db, id: string): Promise<void> {
  await db.run('DELETE FROM log_entries WHERE id = ?', [id]);
}

/** Logs the same thing again, with the same amount. */
export async function relog(db: Db, entryId: string, day: string, now = new Date()) {
  return db.transaction(async (tx) => {
    const entry = await getEntry(tx, entryId);
    if (!entry) throw new Error('This entry no longer exists.');
    const id = randomUUID();
    await insertEntry(tx, { ...entry, id, day, loggedAt: now.toISOString() }, now);
    return id;
  });
}

export async function getDay(db: Tx, day: string): Promise<LogEntry[]> {
  const rows = await db.all<EntryRecord>(
    'SELECT * FROM log_entries WHERE day = ? ORDER BY logged_at, rowid',
    [day],
  );
  return rows.map(toEntry);
}

/** `null` for a day with nothing logged, which is not the same as eating 0. */
export async function getDayTotals(db: Tx, day: string): Promise<Nutrients | null> {
  const row = await db.get<Nutrients & { count: number }>(
    `SELECT COUNT(*) AS count, SUM(kcal) AS kcal, SUM(protein_g) AS proteinG,
       SUM(carbs_g) AS carbsG, SUM(fat_g) AS fatG
     FROM log_entries WHERE day = ?`,
    [day],
  );
  if (!row || row.count === 0) return null;
  const { count, ...totals } = row;
  return totals;
}

export interface RecentFood {
  food: Food;
  lastEntry: LogEntry;
}

/** Each food once, most recently logged first. */
export async function getRecentFoods(db: Tx, limit: number): Promise<RecentFood[]> {
  const entries = await db.all<EntryRecord>(
    `SELECT e.* FROM (
       SELECT *, rowid AS seq,
         ROW_NUMBER() OVER (PARTITION BY food_id ORDER BY logged_at DESC, rowid DESC) AS n
       FROM log_entries WHERE food_id IS NOT NULL
     ) e
     JOIN foods f ON f.id = e.food_id
     WHERE e.n = 1 AND f.is_archived = 0
     ORDER BY e.logged_at DESC, e.seq DESC
     LIMIT ?`,
    [limit],
  );
  const recents: RecentFood[] = [];
  for (const row of entries) {
    const food = await db.get<FoodRecord>('SELECT * FROM foods WHERE id = ?', [row.food_id]);
    if (food) recents.push({ food: toFood(food), lastEntry: toEntry(row) });
  }
  return recents;
}
