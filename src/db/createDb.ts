// One connection, shared through a queue, so that nothing can run in the middle
// of a transaction. `expo-sqlite`'s `withExclusiveTransactionAsync` is not used
// because it opens a second connection, where `foreign_keys` is off.

export type SqlValue = string | number | null;
export type SqlParams = SqlValue[];

export interface Tx {
  run(sql: string, params?: SqlParams): Promise<void>;
  get<T>(sql: string, params?: SqlParams): Promise<T | null>;
  all<T>(sql: string, params?: SqlParams): Promise<T[]>;
  /** Several statements, without parameters. */
  exec(sql: string): Promise<void>;
}

export interface Db extends Tx {
  /**
   * Inside `fn`, use only `tx`. Calling the outer `db` there would wait for the
   * transaction that is waiting for it.
   */
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}

export function createDb(connection: Tx): Db {
  let tail: Promise<unknown> = Promise.resolve();

  function queue<T>(task: () => Promise<T>): Promise<T> {
    const result = tail.then(task);
    tail = result.catch(() => {});
    return result;
  }

  return {
    run: (sql, params) => queue(() => connection.run(sql, params)),
    get: <T>(sql: string, params?: SqlParams) => queue(() => connection.get<T>(sql, params)),
    all: <T>(sql: string, params?: SqlParams) => queue(() => connection.all<T>(sql, params)),
    exec: (sql) => queue(() => connection.exec(sql)),
    transaction: (fn) =>
      queue(async () => {
        await connection.exec('BEGIN');
        try {
          const result = await fn(connection);
          await connection.exec('COMMIT');
          return result;
        } catch (error) {
          await connection.exec('ROLLBACK');
          throw error;
        }
      }),
  };
}
