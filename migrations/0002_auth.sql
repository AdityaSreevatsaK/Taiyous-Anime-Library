-- Apply only to the dedicated approved Anime Library D1 database.
CREATE TABLE IF NOT EXISTS anime_oauth_attempts (
  state_hash TEXT PRIMARY KEY NOT NULL,
  verifier TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS anime_oauth_expiry ON anime_oauth_attempts(expires_at);
CREATE TABLE IF NOT EXISTS anime_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  owner_subject TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS anime_sessions_expiry ON anime_sessions(expires_at);
