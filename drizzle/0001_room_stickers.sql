CREATE TABLE IF NOT EXISTS room_stickers (
  room_code TEXT NOT NULL,
  id TEXT NOT NULL,
  media_type TEXT NOT NULL,
  media BLOB NOT NULL,
  PRIMARY KEY (room_code,id)
);
