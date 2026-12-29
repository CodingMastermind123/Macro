// Export and restore. API keys and tokens are never part of a backup: they are
// not stored in the database.
import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import type { Db } from '@/db/createDb';
import { MIGRATIONS } from '@/db/migrations';
import {
  BACKUP_TABLES,
  type ColumnType,
  readAllTables,
  replaceAllTables,
  type Row,
  TABLE_NAMES,
  TABLE_SINCE,
  type Tables,
} from '@/db/repos/backup';
import { toDayKey } from '@/domain/dates';

const FORMAT_VERSION = 1;
export const SCHEMA_VERSION = MIGRATIONS.length;

export interface Backup {
  formatVersion: number;
  schemaVersion: number;
  exportedAt: string;
  tables: Tables;
}

export async function buildBackup(db: Db, now = new Date()): Promise<Backup> {
  return {
    formatVersion: FORMAT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    tables: await readAllTables(db),
  };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function matches(value: unknown, type: ColumnType): boolean {
  if (value === null) return type.endsWith('?');
  return type.startsWith('text') ? typeof value === 'string' : Number.isFinite(value);
}

function fail(reason: string): never {
  throw new Error(`This is not a usable Macro backup: ${reason}.`);
}

/** Checks the whole file before anything is written. */
export function parseBackup(json: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    fail('it is not valid JSON');
  }
  if (!isObject(data) || data.formatVersion !== FORMAT_VERSION) fail('unknown format');
  const { schemaVersion, exportedAt, tables } = data;
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) {
    fail('missing schema version');
  }
  if (schemaVersion > SCHEMA_VERSION) {
    fail('it was made by a newer version of Macro. Install that version first');
  }
  if (typeof exportedAt !== 'string') fail('missing export date');
  if (!isObject(tables)) fail('missing tables');

  for (const table of TABLE_NAMES) {
    // Upgrades an older backup: a table that did not exist yet was empty. A
    // migration that changes an existing table must upgrade its rows here too.
    if (TABLE_SINCE[table] > schemaVersion) tables[table] = [];
    const rows = tables[table];
    if (!Array.isArray(rows)) fail(`missing table ${table}`);
    const columns = Object.entries(BACKUP_TABLES[table]) as [string, ColumnType][];
    rows.forEach((row: unknown, index) => {
      if (!isObject(row)) fail(`${table} row ${index + 1} is not a record`);
      for (const [column, type] of columns) {
        if (!matches(row[column], type)) fail(`${table} row ${index + 1} has a bad ${column}`);
      }
    });
  }
  return data as unknown as Backup;
}

export const restoreBackup = (db: Db, backup: Backup) => replaceAllTables(db, backup.tables);

const CSV_COLUMNS = [
  'day',
  'logged_at',
  'name',
  'brand',
  'source',
  'amount',
  'unit',
  'kcal',
  'protein_g',
  'carbs_g',
  'fat_g',
];

function csvCell(value: Row[string]): string {
  if (value === null) return '';
  if (typeof value === 'number') return String(value);
  // A spreadsheet would run text that starts like a formula.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function entriesCsv(entries: Row[]): string {
  const lines = [...entries]
    .sort((a, b) => String(a.logged_at).localeCompare(String(b.logged_at)))
    .sort((a, b) => String(a.day).localeCompare(String(b.day)))
    .map((entry) => CSV_COLUMNS.map((column) => csvCell(entry[column])).join(','));
  return [CSV_COLUMNS.join(','), ...lines].join('\r\n') + '\r\n';
}

async function share(name: string, content: string, mimeType: string, UTI: string) {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(content);
  await shareAsync(file.uri, { mimeType, UTI });
}

export async function exportBackup(db: Db, now = new Date()): Promise<void> {
  const backup = await buildBackup(db, now);
  await share(
    `macro-backup-${toDayKey(now)}.json`,
    JSON.stringify(backup),
    'application/json',
    'public.json',
  );
}

export async function exportCsv(db: Db, now = new Date()): Promise<void> {
  const { log_entries } = await readAllTables(db);
  await share(
    `macro-log-${toDayKey(now)}.csv`,
    entriesCsv(log_entries),
    'text/csv',
    'public.comma-separated-values-text',
  );
}

/** The chosen and checked file, or `null` if the picker was cancelled. */
export async function pickBackup(): Promise<Backup | null> {
  const result = await getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
  if (result.canceled) return null;
  return parseBackup(await new File(result.assets[0].uri).text());
}
