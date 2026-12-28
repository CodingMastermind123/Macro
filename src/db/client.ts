import { openDatabaseAsync } from 'expo-sqlite';

import { createDb, type Db } from './createDb';
import { migrate } from './migrations';

async function open(): Promise<Db> {
  const sqlite = await openDatabaseAsync('macro.db');
  const db = createDb({
    run: async (sql, params = []) => {
      await sqlite.runAsync(sql, params);
    },
    get: <T>(sql: string, params: (string | number | null)[] = []) =>
      sqlite.getFirstAsync<T>(sql, params),
    all: <T>(sql: string, params: (string | number | null)[] = []) =>
      sqlite.getAllAsync<T>(sql, params),
    exec: (sql) => sqlite.execAsync(sql),
  });
  await db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  await migrate(db);
  return db;
}

let opened: Promise<Db> | null = null;

/** The app's one database, opened and migrated on first use. */
export function openAppDb(): Promise<Db> {
  opened ??= open();
  return opened;
}
