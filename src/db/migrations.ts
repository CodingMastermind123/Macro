// Append only. A released migration is never edited; fix mistakes with a new one.
import type { Db } from './createDb';

export const MIGRATIONS: string[] = [
  `
  CREATE TABLE foods (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    brand TEXT,
    source TEXT NOT NULL CHECK (source IN ('manual', 'usda', 'open_food_facts', 'ai_estimate')),
    source_id TEXT,
    barcode TEXT,
    basis TEXT NOT NULL CHECK (basis IN ('per_100g', 'per_100ml', 'per_serving')),
    kcal REAL NOT NULL CHECK (kcal >= 0),
    protein_g REAL NOT NULL CHECK (protein_g >= 0),
    carbs_g REAL NOT NULL CHECK (carbs_g >= 0),
    fat_g REAL NOT NULL CHECK (fat_g >= 0),
    serving_label TEXT,
    serving_size REAL CHECK (serving_size > 0),
    serving_size_unit TEXT CHECK (serving_size_unit IN ('g', 'ml')),
    is_saved INTEGER NOT NULL DEFAULT 0 CHECK (is_saved IN (0, 1)),
    is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX foods_source ON foods (source, source_id) WHERE source_id IS NOT NULL;
  CREATE INDEX foods_barcode ON foods (barcode);

  CREATE TABLE log_entries (
    id TEXT PRIMARY KEY NOT NULL,
    day TEXT NOT NULL CHECK (day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    logged_at TEXT NOT NULL,
    food_id TEXT REFERENCES foods (id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    brand TEXT,
    source TEXT NOT NULL CHECK (source IN ('manual', 'usda', 'open_food_facts', 'ai_estimate')),
    basis TEXT NOT NULL CHECK (basis IN ('per_100g', 'per_100ml', 'per_serving')),
    base_kcal REAL NOT NULL CHECK (base_kcal >= 0),
    base_protein_g REAL NOT NULL CHECK (base_protein_g >= 0),
    base_carbs_g REAL NOT NULL CHECK (base_carbs_g >= 0),
    base_fat_g REAL NOT NULL CHECK (base_fat_g >= 0),
    serving_label TEXT,
    serving_size REAL CHECK (serving_size > 0),
    serving_size_unit TEXT CHECK (serving_size_unit IN ('g', 'ml')),
    amount REAL NOT NULL CHECK (amount > 0),
    unit TEXT NOT NULL CHECK (unit IN ('g', 'ml', 'serving')),
    kcal REAL NOT NULL CHECK (kcal >= 0),
    protein_g REAL NOT NULL CHECK (protein_g >= 0),
    carbs_g REAL NOT NULL CHECK (carbs_g >= 0),
    fat_g REAL NOT NULL CHECK (fat_g >= 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX log_entries_day ON log_entries (day);

  CREATE TABLE app_state (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
  `
  CREATE TABLE profile (
    id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
    sex TEXT NOT NULL CHECK (sex IN ('male', 'female')),
    birth_date TEXT NOT NULL CHECK (birth_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    height_cm REAL NOT NULL CHECK (height_cm > 0),
    activity_factor REAL NOT NULL CHECK (activity_factor > 0)
  );

  CREATE TABLE goals (
    id TEXT PRIMARY KEY NOT NULL,
    start_weight_kg REAL NOT NULL CHECK (start_weight_kg > 0),
    goal_weight_kg REAL NOT NULL CHECK (goal_weight_kg > 0),
    rate_lb_per_week REAL NOT NULL,
    protein_g_per_lb REAL NOT NULL CHECK (protein_g_per_lb > 0),
    fat_pct REAL NOT NULL CHECK (fat_pct > 0),
    created_at TEXT NOT NULL,
    is_active INTEGER NOT NULL CHECK (is_active IN (0, 1))
  );
  CREATE UNIQUE INDEX goals_active ON goals (is_active) WHERE is_active = 1;

  CREATE TABLE targets (
    effective_day TEXT PRIMARY KEY NOT NULL
      CHECK (effective_day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    kcal REAL NOT NULL CHECK (kcal > 0),
    protein_g REAL NOT NULL CHECK (protein_g >= 0),
    carbs_g REAL NOT NULL CHECK (carbs_g >= 0),
    fat_g REAL NOT NULL CHECK (fat_g >= 0),
    burn_kcal REAL NOT NULL CHECK (burn_kcal > 0),
    method TEXT NOT NULL CHECK (method IN ('formula', 'healthkit', 'adaptive', 'manual'))
  );

  CREATE TABLE weight_entries (
    id TEXT PRIMARY KEY NOT NULL,
    day TEXT NOT NULL UNIQUE CHECK (day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    weight_kg REAL NOT NULL CHECK (weight_kg > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  `,
];

export class NewerDatabaseError extends Error {
  constructor(found: number, supported: number) {
    super(
      `This data was saved by a newer version of Macro (schema ${found}, this build reads ${supported}). ` +
        'Install the newer build again. Your data has not been changed.',
    );
    this.name = 'NewerDatabaseError';
  }
}

export async function migrate(db: Db, migrations = MIGRATIONS): Promise<void> {
  const row = await db.get<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version > migrations.length) throw new NewerDatabaseError(version, migrations.length);

  for (let next = version + 1; next <= migrations.length; next++) {
    await db.transaction(async (tx) => {
      await tx.exec(migrations[next - 1]);
      await tx.exec(`PRAGMA user_version = ${next}`);
    });
  }
}
