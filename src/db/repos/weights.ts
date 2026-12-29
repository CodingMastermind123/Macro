import { randomUUID } from 'expo-crypto';

import type { Weight } from '@/domain/trend';

import type { Db, Tx } from '../createDb';

export interface WeightEntry extends Weight {
  id: string;
}

/** A second entry on the same day replaces the first. */
export async function saveWeight(
  db: Tx,
  day: string,
  weightKg: number,
  now = new Date(),
): Promise<void> {
  const at = now.toISOString();
  await db.run(
    `INSERT INTO weight_entries (id, day, weight_kg, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (day) DO UPDATE SET weight_kg = excluded.weight_kg, updated_at = excluded.updated_at`,
    [randomUUID(), day, weightKg, at, at],
  );
}

export async function deleteWeight(db: Db, id: string): Promise<void> {
  await db.run('DELETE FROM weight_entries WHERE id = ?', [id]);
}

/** Newest first. */
export function getWeights(db: Tx): Promise<WeightEntry[]> {
  return db.all<WeightEntry>(
    'SELECT id, day, weight_kg AS weightKg FROM weight_entries ORDER BY day DESC',
  );
}
