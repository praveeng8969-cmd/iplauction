import { createClient } from '@libsql/client/http';

const migration = [
  'CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY NOT NULL, version INTEGER NOT NULL, state TEXT NOT NULL, updated_at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY NOT NULL, subject TEXT NOT NULL, name TEXT NOT NULL, expires INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires)',
  'CREATE TABLE IF NOT EXISTS join_limits (subject TEXT PRIMARY KEY NOT NULL, window INTEGER NOT NULL, attempts INTEGER NOT NULL)'
];

export function libsqlDatabase(client) {
  function prepare(sql,args = []) {
    const statement = {sql,args};
    return {
      statement,
      bind: (...values) => prepare(sql,values),
      first: async () => (await client.execute(statement)).rows[0] ?? null,
      all: async () => ({results:(await client.execute(statement)).rows}),
      run: async () => ({meta:{changes:(await client.execute(statement)).rowsAffected}})
    };
  }
  return {
    prepare,
    async batch(statements) {
      return client.batch(statements.map(statement => statement.statement),'write');
    }
  };
}

let ready;
export function vercelDatabase(env) {
  if (!env.TURSO_DATABASE_URL || !env.TURSO_AUTH_TOKEN) return undefined;
  ready ??= (async () => {
    const client = createClient({url:env.TURSO_DATABASE_URL,authToken:env.TURSO_AUTH_TOKEN});
    await client.batch(migration,'write');
    return libsqlDatabase(client);
  })().catch(error => {
    ready = undefined;
    throw error;
  });
  return ready;
}
