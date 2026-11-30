import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function localDatabase(filename=':memory:') {
  const database = new DatabaseSync(filename);
  const migration = readFileSync(new URL('../drizzle/0000_online_auction.sql',import.meta.url),'utf8');
  if (!database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='rooms'").get()) {
    database.exec(migration);
  }
  database.exec(readFileSync(new URL('../drizzle/0001_room_stickers.sql',import.meta.url),'utf8'));
  function prepare(sql,values=[]) {
    return {
      bind: (...next) => prepare(sql,next),
      first: async () => database.prepare(sql).get(...values) ?? null,
      all: async () => ({results:database.prepare(sql).all(...values)}),
      run: async () => ({meta:database.prepare(sql).run(...values)})
    };
  }
  return {
    prepare,
    async batch(statements) {
      database.exec('BEGIN');
      try {
        const output = [];
        for (const statement of statements) output.push(await statement.run());
        database.exec('COMMIT');
        return output;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    }
  };
}
