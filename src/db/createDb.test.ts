import { openTestDb } from './testDb';

const count = async (db: Awaited<ReturnType<typeof openTestDb>>) =>
  (await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM app_state'))?.n;

const insert = 'INSERT INTO app_state (key, value) VALUES (?, ?)';

test('rolls back the whole transaction on failure, and keeps working', async () => {
  const db = await openTestDb();
  await expect(
    db.transaction(async (tx) => {
      await tx.run(insert, ['a', '1']);
      await tx.run(insert, ['a', 'duplicate']);
    }),
  ).rejects.toThrow();
  expect(await count(db)).toBe(0);

  await db.run(insert, ['b', '2']);
  expect(await count(db)).toBe(1);
});

test('a write started during a transaction waits, and survives its rollback', async () => {
  const db = await openTestDb();
  const failing = db.transaction(async (tx) => {
    await tx.run(insert, ['inside', '1']);
    await new Promise((resolve) => setTimeout(resolve, 5));
    throw new Error('stop');
  });
  const outside = db.run(insert, ['outside', '2']);

  await expect(failing).rejects.toThrow('stop');
  await outside;
  expect(await db.all('SELECT key FROM app_state')).toEqual([{ key: 'outside' }]);
});
