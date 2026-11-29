-- Proposed D1 schema. Apply only to a dedicated authorised Anime Library database.
-- One revision-guarded bounded snapshot per verified owner, no credentials or public data.
CREATE TABLE IF NOT EXISTS anime_library (
  owner_subject TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 1),
  snapshot TEXT NOT NULL CHECK (json_valid(snapshot) AND json_extract(snapshot, '$.revision') = revision)
);
