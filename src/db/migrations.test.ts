import { migrate, MIGRATIONS, NewerDatabaseError } from './migrations';
import { openRawTestDb } from './testDb';

const version = async (db: ReturnType<typeof openRawTestDb>) =>
  (await db.get<{ user_version: number }>('PRAGMA user_version'))?.user_version;

const tables = async (db: ReturnType<typeof openRawTestDb>) =>
  (await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")).map(
    (t) => t.name,
  );

test('migrates an empty database', async () => {
  const db = openRawTestDb();
  await migrate(db);
  expect(await version(db)).toBe(MIGRATIONS.length);
  expect(await tables(db)).toEqual([
    'app_state',
    'foods',
    'goals',
    'log_entries',
    'profile',
    'targets',
    'weight_entries',
  ]);
});

test('upgrades a database with data from version 1', async () => {
  const db = openRawTestDb();
  await migrate(db, MIGRATIONS.slice(0, 1));
  await db.run(
    `INSERT INTO log_entries (id, day, logged_at, name, source, basis, base_kcal, base_protein_g,
       base_carbs_g, base_fat_g, amount, unit, kcal, protein_g, carbs_g, fat_g, created_at, updated_at)
     VALUES ('e', '2026-03-08', 'x', 'Toast', 'manual', 'per_serving', 1, 1, 1, 1, 1, 'serving', 1, 1,
       1, 1, 'x', 'x')`,
  );
  const before = await db.all('SELECT * FROM log_entries');

  await migrate(db);

  expect(await version(db)).toBe(MIGRATIONS.length);
  expect(await db.all('SELECT * FROM log_entries')).toEqual(before);
  expect(await db.all('SELECT * FROM targets')).toEqual([]);
});

test('opening again changes nothing and keeps the data', async () => {
  const db = openRawTestDb();
  await migrate(db);
  await db.run("INSERT INTO app_state (key, value) VALUES ('a', '1')");
  await migrate(db);
  expect(await db.all('SELECT * FROM app_state')).toEqual([{ key: 'a', value: '1' }]);
});

test('a failed migration leaves the previous version and its data', async () => {
  const db = openRawTestDb();
  await migrate(db);
  await db.run("INSERT INTO app_state (key, value) VALUES ('a', '1')");
  const broken = 'CREATE TABLE extra (x); DELETE FROM app_state; NOT SQL;';

  await expect(migrate(db, [...MIGRATIONS, broken])).rejects.toThrow();

  expect(await version(db)).toBe(MIGRATIONS.length);
  expect(await tables(db)).not.toContain('extra');
  expect(await db.all('SELECT * FROM app_state')).toHaveLength(1);
});

test('refuses a newer database without touching it', async () => {
  const db = openRawTestDb();
  await db.exec(`PRAGMA user_version = ${MIGRATIONS.length + 1}`);
  await expect(migrate(db)).rejects.toThrow(NewerDatabaseError);
  expect(await tables(db)).toEqual([]);
});
