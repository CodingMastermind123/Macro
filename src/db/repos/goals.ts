import { randomUUID } from 'expo-crypto';

import type { Db, Tx } from '../createDb';
import { type Profile, saveProfile } from './profile';
import { saveTarget, type Target } from './targets';
import { saveWeight } from './weights';

export interface Goal {
  startWeightKg: number;
  goalWeightKg: number;
  rateLbPerWeek: number;
  proteinGPerLb: number;
  fatPct: number;
}

export function getActiveGoal(db: Tx): Promise<Goal | null> {
  return db.get<Goal>(
    `SELECT start_weight_kg AS startWeightKg, goal_weight_kg AS goalWeightKg,
       rate_lb_per_week AS rateLbPerWeek, protein_g_per_lb AS proteinGPerLb, fat_pct AS fatPct
     FROM goals WHERE is_active = 1`,
  );
}

export interface GoalPlan {
  profile: Profile;
  goal: Goal;
  target: Target;
  /** Set when the weight was typed on the goal screen. */
  weighIn?: { day: string; weightKg: number };
}

/** The profile, the new active goal and its target, all or nothing. */
export async function saveGoalPlan(db: Db, plan: GoalPlan, now = new Date()): Promise<void> {
  const { profile, goal, target, weighIn } = plan;
  await db.transaction(async (tx) => {
    await saveProfile(tx, profile);
    if (weighIn) await saveWeight(tx, weighIn.day, weighIn.weightKg, now);
    await tx.run('UPDATE goals SET is_active = 0 WHERE is_active = 1');
    await tx.run(
      `INSERT INTO goals (id, start_weight_kg, goal_weight_kg, rate_lb_per_week, protein_g_per_lb,
         fat_pct, created_at, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        randomUUID(),
        goal.startWeightKg,
        goal.goalWeightKg,
        goal.rateLbPerWeek,
        goal.proteinGPerLb,
        goal.fatPct,
        now.toISOString(),
      ],
    );
    await saveTarget(tx, target);
  });
}
