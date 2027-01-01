import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

/** The part of the D1 API this app uses, backed by in-memory SQLite and the real migration. */
export function testDb(): D1Database {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('migrations/0001_init.sql', 'utf8'));
  const prepare = (sql: string) => {
    let values: any[] = [];
    const statement = {
      bind: (...next: unknown[]) => { values = next; return statement; },
      first: async () => db.prepare(sql).get(...values) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...values) }),
      run: async () => db.prepare(sql).run(...values),
    };
    return statement;
  };
  return { prepare } as unknown as D1Database;
}
