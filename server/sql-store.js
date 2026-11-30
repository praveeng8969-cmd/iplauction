export function sqlStore(db) {
  return {
    async create(code,room) {
      const result = await db.prepare('INSERT OR IGNORE INTO rooms (code,version,state,updated_at) VALUES (?,0,?,?)')
        .bind(code,JSON.stringify(room),Date.now()).run();
      return Boolean(result.meta.changes);
    },
    async load(code) {
      const row = await db.prepare('SELECT version,state FROM rooms WHERE code = ?').bind(code).first();
      return row && {version:row.version,room:JSON.parse(row.state)};
    },
    async save(code,room,record) {
      const result = await db.prepare('UPDATE rooms SET state = ?, version = version+1, updated_at = ? WHERE code = ? AND version = ?')
        .bind(JSON.stringify(room),Date.now(),code,record.version).run();
      return Boolean(result.meta.changes);
    }
  };
}
