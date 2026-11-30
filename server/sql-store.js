export function sqlStore(db) {
  return {
    async putSticker(code,id,type,bytes) {
      await db.prepare('INSERT INTO room_stickers (room_code,id,media_type,media) VALUES (?,?,?,?)').bind(code,id,type,bytes).run();
    },
    async getSticker(code,id) {
      const row = await db.prepare('SELECT media_type,media FROM room_stickers WHERE room_code = ? AND id = ?').bind(code,id).first();
      return row && {body:row.media,type:row.media_type};
    },
    async deleteSticker(code,id) {
      await db.prepare('DELETE FROM room_stickers WHERE room_code = ? AND id = ?').bind(code,id).run();
    },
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
