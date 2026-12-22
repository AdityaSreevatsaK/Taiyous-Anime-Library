# Deployed anime data contract (version 1)

Authoritative code: `src/domain/types.ts`, `src/domain/library.ts`, `src/domain/progress.ts`, `src/server/d1LibraryRepository.ts` and SQL migrations under `migrations/`. D1 is the canonical private store; this is no longer a pre-persistence proposal.

## Snapshot envelope

`LibrarySnapshot`: `schemaVersion: 1`, `mediaKind: 'anime'`, non-negative `revision`, `entries`, `progress`, `seasonAnnotations`, `collections`, optional `archivedAnimeIds`. Strict runtime decoder rejects unknown fields/unsupported versions, invalid sizes/types, duplicate IDs and invalid references. JSON imports/exports and server saves enforce 1,500,000 UTF-8 bytes. Generic array cap is 20,000; field-specific bounds in the decoder take precedence.

| Record | Fields and meaning |
| --- | --- |
| AnimeEntry | kind, immutable id, title, aliases, genres, synopsis, optional releaseYear, artwork, reference202627, needsMetadataReview, metadataSources, seasons |
| AnimeSeason | immutable id, title, optional format (tv/film/special/ova/ona/other), regularEpisodeTotal (number or null), episodes |
| AnimeEpisode | immutable id, seasonId, title, kind (regular/special/ova), sequence, optional episodeNumber, editionOfEpisodeId, releasedOn, runtimeMinutes |
| AnimeProgress | animeId, watchedEpisodeIds, status, updatedAt, optional rating/comment/favourite/rewatchValue/ending/romance/romanceSource, tags, collectionIds |
| SeasonAnnotation | independently stored season-specific personal annotation (see exact interface in library.ts) |
| AnimeCollection | immutable id, title, optional parentId; no missing parents/cycles |
| MetadataSource | TVmaze provider, externalId, retrievedAt, optional communityRating/listedEpisodeCount/seasonCounts |
| Artwork | URL, source, licence, attribution; allowlisted provider URLs only |

## Invariants

- Identity is opaque and immutable. Titles, printed episode numbers, provider labels and sequence are not identifiers. Validate cross-series episode and season uniqueness and ownership.
- Status values: planned, watching, paused, completed, dropped. UI labels may differ. Optional personal ratings are integers 1–10. Community scores are separate raw provider data; presentation rounds to at most one decimal.
- Watching progress is a set of explicit episode IDs. No inferred watched history from completion or provider totals. Unknown watched IDs survive import and are excluded from known counts. Unwatching a completed entry switches it to watching.
- Regular episode totals exclude specials; null means unknown. Re-releases have independent IDs and edition links. Provider season guide is a display interpretation, not tracked season creation. Reviewed corrections are in `src/domain/seasonGuide.ts`; raw provider fields are retained.
- Archive preserves records and personal annotations; no permanent deletion implied. Collection hierarchy and assignments are validated.
- Reference offsets belong to the exact immutable 2026-27 reference release. Never remap them silently. Missing artwork uses display-only title jackets, not stored fake art.

## Import and persistence

Excel/CSV files are parsed locally. Personal workbook columns: Sl. No, Name, Rewatch Value, Ending, Personal Opinion, Koi Content, Status. All sheets participate; serials ignored; explicit bright yellow indicates favourite; Romance is optional boolean with source text retained. Merge NFKC case-insensitive exact title matches, preview conflicts and require explicit resolution. Missing status on new entries defaults to planned. No episode history inferred. Exact parser limits and supported highlight rules: [private setup](PRIVATE_SETUP.md).

JSON backup restore uses the current revision guard, not the imported revision as overwrite authority. D1 saves compare-and-swap; on a stale revision the client reconciles against its last saved snapshot by stable record ID (entries, progress, season annotations, collections and archive membership). Non-overlapping changes retry against the latest revision (at most three retries); overlapping record changes, invalid combined references/size or exhausted retries preserve the original draft for export or explicit reload. If a save's reply is lost, the tab remembers what it sent. When the stored library is exactly that write (next revision, identical content), later edits reconcile against the draft behind it, so the client's own save is not reported as a conflict. Anything else keeps the ordinary conflict rules. Full JSON replacement restores never auto-reconcile. No durable private offline cache. Earlier strict decoders may reject newer optional fields; use a reviewed compatibility conversion rather than blindly reverting. No destructive migration without approval, backup and disposable restore testing.
