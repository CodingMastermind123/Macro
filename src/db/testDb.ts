// The same `Db` over Node's built-in SQLite, so tests run the real SQL.
// Imported by tests only.
import { DatabaseSync } from 'node:sqlite';

import { createDb, type Db, type SqlParams } from './createDb';
import { migrate } from './migrations';

export function openRawTestDb(path = ':memory:'): Db {
  const sqlite = new DatabaseSync(path);
  // Copies each row, because node:sqlite returns objects without a prototype.
  const plain = <T>(row: unknown) => ({ ...(row as object) }) as T;
  const db = createDb({
    run: async (sql, params: SqlParams = []) => {
      sqlite.prepare(sql).run(...params);
    },
    get: async <T>(sql: string, params: SqlParams = []) => {
      const row = sqlite.prepare(sql).get(...params);
      return row === undefined ? null : plain<T>(row);
    },
    all: async <T>(sql: string, params: SqlParams = []) =>
      sqlite
        .prepare(sql)
        .all(...params)
        .map((row) => plain<T>(row)),
    exec: async (sql) => sqlite.exec(sql),
  });
  return db;
}

export async function openTestDb(): Promise<Db> {
  const db = openRawTestDb();
  await db.exec('PRAGMA foreign_keys = ON;');
  await migrate(db);
  return db;
}
