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
  expect(await tables(db)).toEqual(['app_state', 'foods', 'log_entries']);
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
