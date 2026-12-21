-- #45: optional D1 cloud sync. One row per sync key (one bucket per user).
-- key_hash is SHA-256(key); the raw key never reaches the database.
CREATE TABLE IF NOT EXISTS sync (
  key_hash   TEXT PRIMARY KEY,
  rev        INTEGER NOT NULL DEFAULT 1,
  payload    TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
