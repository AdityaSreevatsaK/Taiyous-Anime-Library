-- Dedicated private Anime Library database only. Keys are HMAC digests, not raw IPs or owner identities.
CREATE TABLE IF NOT EXISTS anime_rate_limits (
  key TEXT PRIMARY KEY NOT NULL,
  count INTEGER NOT NULL CHECK(count >= 1),
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS anime_rate_expiry ON anime_rate_limits(expires_at);
