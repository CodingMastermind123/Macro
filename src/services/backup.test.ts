import { getDocumentAsync } from 'expo-document-picker';
import { shareAsync } from 'expo-sharing';

import type { Db } from '@/db/createDb';
import {
  BACKUP_TABLES,
  readAllTables,
  replaceAllTables,
  TABLE_NAMES,
  type Tables,
} from '@/db/repos/backup';
import { saveGoalPlan } from '@/db/repos/goals';
import { logFood } from '@/db/repos/logEntries';
import { openTestDb } from '@/db/testDb';
import { emptyDraft } from '@/services/drafts';

import {
  buildBackup,
  entriesCsv,
  exportBackup,
  exportCsv,
  parseBackup,
  pickBackup,
  restoreBackup,
  SCHEMA_VERSION,
} from './backup';

const mockFiles = new Map<string, string>();

jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: class {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    create() {}
    async write(content: string) {
      mockFiles.set(this.uri, content);
    }
    async text() {
      return mockFiles.get(this.uri);
    }
  },
}));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => {}) }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const NOW = new Date(2026, 2, 8, 12);

async function addFood(db: Db, name: string) {
  await logFood(
    db,
    {
      food: { ...emptyDraft(), name, kcal: 200.25, proteinG: 10, carbsG: 20, fatG: 8 },
      foodId: null,
      isSaved: true,
      amount: 1.5,
      unit: 'serving',
      day: '2026-03-08',
    },
    NOW,
  );
}

async function filled() {
  const db = await openTestDb();
  await addFood(db, 'Toast');
  await addFood(db, 'Egg');
  await db.run("INSERT INTO app_state (key, value) VALUES ('a', '1')");
  await saveGoalPlan(
    db,
    {
      profile: { sex: 'female', birthDate: '2000-01-01', heightCm: 165, activityFactor: 1.2 },
      goal: { startWeightKg: 70, goalWeightKg: 62, rateLbPerWeek: 0.5, proteinGPerLb: 0.8, fatPct: 28 },
      target: {
        effectiveDay: '2026-03-08',
        kcal: 1500,
        proteinG: 123,
        carbsG: 147,
        fatG: 47,
        burnKcal: 1750.5,
        method: 'formula',
      },
      weighIn: { day: '2026-03-08', weightKg: 70 },
    },
    NOW,
  );
  return db;
}

const empty = () => Object.fromEntries(TABLE_NAMES.map((name) => [name, []])) as unknown as Tables;

test('the backup covers every table and column in the database', async () => {
  const db = await openTestDb();
  const tables = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  );
  expect([...TABLE_NAMES].sort()).toEqual(tables.map((t) => t.name).sort());

  for (const table of TABLE_NAMES) {
    const columns = await db.all<{ name: string; type: string; notnull: number }>(
      `PRAGMA table_info(${table})`,
    );
    expect(BACKUP_TABLES[table]).toEqual(
      Object.fromEntries(
        columns.map((c) => [c.name, `${c.type === 'TEXT' ? 'text' : 'number'}${c.notnull ? '' : '?'}`]),
      ),
    );
  }
});

test('export, wipe and restore give identical rows', async () => {
  const db = await filled();
  const before = await readAllTables(db);
  await exportBackup(db, NOW);
  const json = mockFiles.get('cache/macro-backup-2026-03-08.json')!;
  expect(shareAsync).toHaveBeenCalledWith('cache/macro-backup-2026-03-08.json', expect.anything());

  await replaceAllTables(db, empty());
  expect(await db.all('SELECT * FROM log_entries')).toEqual([]);
  await restoreBackup(db, parseBackup(json));

  expect(await readAllTables(db)).toEqual(before);
});

test('restore replaces what was there', async () => {
  const backup = await buildBackup(await filled());
  const other = await openTestDb();
  await addFood(other, 'Only on the other phone');

  await restoreBackup(other, backup);

  expect(await readAllTables(other)).toEqual(backup.tables);
});

test.each<[string, (backup: any) => unknown, RegExp]>([
  ['wrong format version', (b) => (b.formatVersion = 2), /unknown format/],
  ['a newer schema', (b) => (b.schemaVersion = SCHEMA_VERSION + 1), /newer version/],
  ['no schema version', (b) => delete b.schemaVersion, /schema version/],
  ['a missing table', (b) => delete b.tables.foods, /missing table foods/],
  ['a row that is not a record', (b) => b.tables.foods.push(3), /not a record/],
  ['text in a number', (b) => (b.tables.log_entries[1].kcal = 'lots'), /bad kcal/],
  ['a missing column', (b) => delete b.tables.foods[0].name, /bad name/],
  ['NULL where it is not allowed', (b) => (b.tables.foods[0].fat_g = null), /bad fat_g/],
])('rejects %s', async (_, damage, message) => {
  const backup = JSON.parse(JSON.stringify(await buildBackup(await filled())));
  damage(backup);
  expect(() => parseBackup(JSON.stringify(backup))).toThrow(message);
});

test('a version 1 backup restores, with the newer tables left empty', async () => {
  const old = await buildBackup(await filled());
  const { foods, log_entries, app_state } = old.tables;
  const json = JSON.stringify({ ...old, schemaVersion: 1, tables: { foods, log_entries, app_state } });

  const db = await filled();
  await restoreBackup(db, parseBackup(json));

  expect(await readAllTables(db)).toEqual({ ...empty(), foods, log_entries, app_state });
});

test('a current backup must have every table', async () => {
  const backup = JSON.parse(JSON.stringify(await buildBackup(await filled())));
  delete backup.tables.weight_entries;
  expect(() => parseBackup(JSON.stringify(backup))).toThrow(/missing table weight_entries/);
});

test('rejects text that is not JSON', () => {
  expect(() => parseBackup('{"tables":')).toThrow(/not valid JSON/);
});

test.each<[string, (backup: any) => void]>([
  ['a repeated id', (b) => b.tables.log_entries.push(b.tables.log_entries[0])],
  ['an entry for an unknown food', (b) => (b.tables.log_entries[1].food_id = 'nope')],
  ['a negative value', (b) => (b.tables.log_entries[1].kcal = -1)],
])('a file with %s changes nothing', async (_, damage) => {
  const db = await filled();
  const before = await readAllTables(db);
  const backup = parseBackup(JSON.stringify(await buildBackup(db)));
  damage(backup);

  await expect(restoreBackup(db, backup)).rejects.toThrow();

  expect(await readAllTables(db)).toEqual(before);
});

test('CSV quotes text and defuses formulas, but not numbers', () => {
  const base = {
    day: '2026-03-08',
    logged_at: 'b',
    brand: null,
    source: 'manual',
    amount: -1,
    unit: 'g',
    kcal: 1.5,
    protein_g: 0,
    carbs_g: 0,
    fat_g: 0,
  };
  const csv = entriesCsv([
    { ...base, name: '=1+1' },
    { ...base, name: 'Ham, "smoked"', logged_at: 'a' },
    ...['+a', '-a', '@a'].map((name) => ({ ...base, name, logged_at: 'c' })),
  ]).split('\r\n');

  expect(csv[0]).toBe('day,logged_at,name,brand,source,amount,unit,kcal,protein_g,carbs_g,fat_g');
  expect(csv[1]).toBe('"2026-03-08","a","Ham, ""smoked""",,"manual",-1,"g",1.5,0,0,0');
  expect(csv.slice(2, 6).map((line) => line.split(',')[2])).toEqual([
    `"'=1+1"`,
    `"'+a"`,
    `"'-a"`,
    `"'@a"`,
  ]);
});

test('CSV export writes the log', async () => {
  await exportCsv(await filled(), NOW);
  expect(mockFiles.get('cache/macro-log-2026-03-08.csv')).toContain('"Toast"');
});

test('picking a file reads and checks it, and cancelling gives nothing', async () => {
  const picker = jest.mocked(getDocumentAsync);
  picker.mockResolvedValueOnce({ canceled: true, assets: null });
  expect(await pickBackup()).toBeNull();

  mockFiles.set('picked', '{}');
  picker.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'picked' } as never] });
  await expect(pickBackup()).rejects.toThrow(/unknown format/);
});
