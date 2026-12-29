import type { Nutrients } from '@/domain/types';

import type { Tx } from '../createDb';

export type TargetMethod = 'formula' | 'healthkit' | 'adaptive' | 'manual';

export interface Target extends Nutrients {
  effectiveDay: string;
  burnKcal: number;
  method: TargetMethod;
}

/**
 * The target in force on `day`: the latest one set on or before it. A newer target
 * therefore never changes what an earlier day showed.
 */
export function getTargetForDay(db: Tx, day: string): Promise<Target | null> {
  return db.get<Target>(
    `SELECT effective_day AS effectiveDay, kcal, protein_g AS proteinG, carbs_g AS carbsG,
       fat_g AS fatG, burn_kcal AS burnKcal, method
     FROM targets WHERE effective_day <= ? ORDER BY effective_day DESC LIMIT 1`,
    [day],
  );
}

/** A second target on the same day replaces the first. */
export async function saveTarget(db: Tx, target: Target): Promise<void> {
  await db.run(
    `INSERT OR REPLACE INTO targets (effective_day, kcal, protein_g, carbs_g, fat_g, burn_kcal, method)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      target.effectiveDay,
      target.kcal,
      target.proteinG,
      target.carbsG,
      target.fatG,
      target.burnKcal,
      target.method,
    ],
  );
}
