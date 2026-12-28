import { randomUUID } from 'expo-crypto';

import type { Basis, FoodSource, ResolvedFood } from '@/domain/types';

import type { Db, Tx } from '../createDb';

export interface Food extends ResolvedFood {
  id: string;
  isSaved: boolean;
  isArchived: boolean;
}

export interface FoodRecord {
  id: string;
  name: string;
  brand: string | null;
  source: FoodSource;
  source_id: string | null;
  barcode: string | null;
  basis: Basis;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  serving_label: string | null;
  serving_size: number | null;
  serving_size_unit: 'g' | 'ml' | null;
  is_saved: number;
  is_archived: number;
}

export const toFood = (row: FoodRecord): Food => ({
  id: row.id,
  name: row.name,
  brand: row.brand,
  source: row.source,
  sourceId: row.source_id,
  barcode: row.barcode,
  basis: row.basis,
  kcal: row.kcal,
  proteinG: row.protein_g,
  carbsG: row.carbs_g,
  fatG: row.fat_g,
  servingLabel: row.serving_label,
  servingSize: row.serving_size,
  servingSizeUnit: row.serving_size_unit,
  isSaved: row.is_saved === 1,
  isArchived: row.is_archived === 1,
});

const values = (food: ResolvedFood) => [
  food.name,
  food.brand,
  food.source,
  food.sourceId,
  food.barcode,
  food.basis,
  food.kcal,
  food.proteinG,
  food.carbsG,
  food.fatG,
  food.servingLabel,
  food.servingSize,
  food.servingSizeUnit,
];

export async function getFood(db: Tx, id: string): Promise<Food | null> {
  const row = await db.get<FoodRecord>('SELECT * FROM foods WHERE id = ?', [id]);
  return row && toFood(row);
}

/** The owner's copy of a food from an outside source, with their corrections. */
export async function findFoodBySource(
  db: Tx,
  source: FoodSource,
  sourceId: string,
): Promise<Food | null> {
  const row = await db.get<FoodRecord>('SELECT * FROM foods WHERE source = ? AND source_id = ?', [
    source,
    sourceId,
  ]);
  return row && toFood(row);
}

export async function createFood(
  db: Tx,
  food: ResolvedFood,
  isSaved: boolean,
  now = new Date(),
): Promise<string> {
  const id = randomUUID();
  const at = now.toISOString();
  await db.run(
    `INSERT INTO foods (name, brand, source, source_id, barcode, basis, kcal, protein_g, carbs_g,
       fat_g, serving_label, serving_size, serving_size_unit, id, is_saved, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [...values(food), id, isSaved ? 1 : 0, at, at],
  );
  return id;
}

/** Also brings an archived food back, because it is in use again. */
export async function updateFood(
  db: Tx,
  id: string,
  food: ResolvedFood,
  isSaved: boolean,
  now = new Date(),
): Promise<void> {
  await db.run(
    `UPDATE foods SET name = ?, brand = ?, source = ?, source_id = ?, barcode = ?, basis = ?,
       kcal = ?, protein_g = ?, carbs_g = ?, fat_g = ?, serving_label = ?, serving_size = ?,
       serving_size_unit = ?, is_saved = ?, is_archived = 0, updated_at = ?
     WHERE id = ?`,
    [...values(food), isSaved ? 1 : 0, now.toISOString(), id],
  );
}

/** Hides a food from recents and saved foods. Past entries keep their snapshot. */
export async function archiveFood(db: Db, id: string, now = new Date()): Promise<void> {
  await db.run('UPDATE foods SET is_archived = 1, updated_at = ? WHERE id = ?', [
    now.toISOString(),
    id,
  ]);
}

export async function getSavedFoods(db: Tx): Promise<Food[]> {
  const rows = await db.all<FoodRecord>(
    'SELECT * FROM foods WHERE is_saved = 1 AND is_archived = 0 ORDER BY name COLLATE NOCASE',
  );
  return rows.map(toFood);
}
