// Every table and column, for export and restore. A new table or column must be
// added here in the same commit as its migration; a test compares this with the
// database.
import type { Db, SqlValue, Tx } from '../createDb';

/** "?" means the column may be NULL. */
export type ColumnType = 'text' | 'text?' | 'number' | 'number?';

/** Listed parents first, so inserting in this order satisfies foreign keys. */
export const BACKUP_TABLES = {
  foods: {
    id: 'text',
    name: 'text',
    brand: 'text?',
    source: 'text',
    source_id: 'text?',
    barcode: 'text?',
    basis: 'text',
    kcal: 'number',
    protein_g: 'number',
    carbs_g: 'number',
    fat_g: 'number',
    serving_label: 'text?',
    serving_size: 'number?',
    serving_size_unit: 'text?',
    is_saved: 'number',
    is_archived: 'number',
    created_at: 'text',
    updated_at: 'text',
  },
  log_entries: {
    id: 'text',
    day: 'text',
    logged_at: 'text',
    food_id: 'text?',
    name: 'text',
    brand: 'text?',
    source: 'text',
    basis: 'text',
    base_kcal: 'number',
    base_protein_g: 'number',
    base_carbs_g: 'number',
    base_fat_g: 'number',
    serving_label: 'text?',
    serving_size: 'number?',
    serving_size_unit: 'text?',
    amount: 'number',
    unit: 'text',
    kcal: 'number',
    protein_g: 'number',
    carbs_g: 'number',
    fat_g: 'number',
    created_at: 'text',
    updated_at: 'text',
  },
  app_state: { key: 'text', value: 'text' },
  profile: {
    id: 'number',
    sex: 'text',
    birth_date: 'text',
    height_cm: 'number',
    activity_factor: 'number',
  },
  goals: {
    id: 'text',
    start_weight_kg: 'number',
    goal_weight_kg: 'number',
    rate_lb_per_week: 'number',
    protein_g_per_lb: 'number',
    fat_pct: 'number',
    created_at: 'text',
    is_active: 'number',
  },
  targets: {
    effective_day: 'text',
    kcal: 'number',
    protein_g: 'number',
    carbs_g: 'number',
    fat_g: 'number',
    burn_kcal: 'number',
    method: 'text',
  },
  weight_entries: {
    id: 'text',
    day: 'text',
    weight_kg: 'number',
    created_at: 'text',
    updated_at: 'text',
  },
} satisfies Record<string, Record<string, ColumnType>>;

export type TableName = keyof typeof BACKUP_TABLES;
export type Row = Record<string, SqlValue>;
export type Tables = Record<TableName, Row[]>;

export const TABLE_NAMES = Object.keys(BACKUP_TABLES) as TableName[];

/** The schema version that added each table. Older backups do not have it. */
export const TABLE_SINCE: Record<TableName, number> = {
  foods: 1,
  log_entries: 1,
  app_state: 1,
  profile: 2,
  goals: 2,
  targets: 2,
  weight_entries: 2,
};

/** All tables as of one moment. */
export function readAllTables(db: Db): Promise<Tables> {
  return db.transaction(async (tx) => {
    const tables = {} as Tables;
    for (const table of TABLE_NAMES) {
      tables[table] = await tx.all<Row>(`SELECT * FROM ${table} ORDER BY rowid`);
    }
    return tables;
  });
}

async function insertRows(tx: Tx, table: TableName, rows: Row[]) {
  // Column names come from the list above, never from the file.
  const columns = Object.keys(BACKUP_TABLES[table]);
  const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`;
  for (const row of rows) {
    await tx.run(
      sql,
      columns.map((column) => row[column]),
    );
  }
}

/** Replaces everything, or nothing if any row is refused. */
export function replaceAllTables(db: Db, tables: Tables): Promise<void> {
  return db.transaction(async (tx) => {
    for (const table of TABLE_NAMES.toReversed()) await tx.run(`DELETE FROM ${table}`);
    for (const table of TABLE_NAMES) await insertRows(tx, table, tables[table]);
  });
}
