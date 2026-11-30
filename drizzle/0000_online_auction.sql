CREATE TABLE rooms (
  code TEXT PRIMARY KEY NOT NULL,
  version INTEGER NOT NULL,
  state TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE sessions (
  digest TEXT PRIMARY KEY NOT NULL,
  subject TEXT NOT NULL,
  name TEXT NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX sessions_expires ON sessions(expires);
--> statement-breakpoint
CREATE TABLE join_limits (
  subject TEXT PRIMARY KEY NOT NULL,
  window INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
