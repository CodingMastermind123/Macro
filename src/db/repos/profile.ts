import type { Sex } from '@/domain/energy';

import type { Tx } from '../createDb';

export interface Profile {
  sex: Sex;
  birthDate: string;
  heightCm: number;
  activityFactor: number;
}

export function getProfile(db: Tx): Promise<Profile | null> {
  return db.get<Profile>(
    `SELECT sex, birth_date AS birthDate, height_cm AS heightCm,
       activity_factor AS activityFactor
     FROM profile WHERE id = 1`,
  );
}

export async function saveProfile(db: Tx, profile: Profile): Promise<void> {
  await db.run(
    `INSERT INTO profile (id, sex, birth_date, height_cm, activity_factor) VALUES (1, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET sex = excluded.sex, birth_date = excluded.birth_date,
       height_cm = excluded.height_cm, activity_factor = excluded.activity_factor`,
    [profile.sex, profile.birthDate, profile.heightCm, profile.activityFactor],
  );
}
