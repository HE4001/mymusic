CREATE TABLE IF NOT EXISTS library_revisions (
  revision TEXT PRIMARY KEY NOT NULL,
  updated_at TEXT NOT NULL,
  track_count INTEGER NOT NULL CHECK (track_count > 0)
);
CREATE TABLE IF NOT EXISTS tracks (
  revision TEXT NOT NULL REFERENCES library_revisions(revision),
  track_id TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  album TEXT NOT NULL,
  duration REAL CHECK (duration > 0),
  mime_type TEXT NOT NULL,
  object_key TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK (byte_size > 0),
  origin_etag TEXT NOT NULL,
  PRIMARY KEY (revision, track_id),
  UNIQUE (revision, ordinal),
  UNIQUE (revision, object_key)
);
CREATE TABLE IF NOT EXISTS app_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  active_revision TEXT REFERENCES library_revisions(revision),
  session_epoch INTEGER NOT NULL DEFAULT 1
);
INSERT OR IGNORE INTO app_state(id) VALUES (1);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  expires_at INTEGER NOT NULL,
  session_epoch INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
