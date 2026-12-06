# ADR-008: Personal anime tracker foundation

> Historical implementation log. D1, OAuth, workbook import and private deployment are now live; current data contracts and release status supersede pending statements below.


Status: Product direction owner-approved 29 November 2026; live configuration and provider integration pending.

## Decisions

- Group seasons under franchise-level entries with independent season status and integer 1–10 ratings. Existing franchise annotations and explicit watched episode IDs remain independent. Season progress derives from the IDs in that season; no inferred backfill.
- Start with Excel/CSV list import and manual additions. JSON is the canonical versioned backup format, not a substitute for the upcoming spreadsheet importer.
- Use Cloudflare D1 as canonical private storage and same-origin Pages Functions. Evaluate an opt-in IndexedDB adapter for local development/offline support; do not store private data in the public demo.
- Prefer the owner's existing Hugging Face account via its OAuth/OpenID Connect flow, not shared cookies or copied Novel/Manga secrets. Confirm a dedicated client registration, exact redirect URL, owner subject, state/PKCE, secure HttpOnly session, CSRF, revocation and least-privilege openid/profile scopes. No HF dataset access is required.
- Metadata enrichment remains optional, with manual overrides and documented provider permission, attribution and artwork usage before calls. No automatic AniList integration.
- Dark navy, restrained warm gold, editorial typography and responsive layout. No video infrastructure.
 
## Foundation implemented in this branch

Version 1 snapshot, strict runtime decoding, bounded JSON backup import/export, collection and edition reference/cycle checks, independent season annotations, memory and opt-in IndexedDB repository adapters with revision checks. Unknown watched IDs remain intact. No automatic migration or overwrite of existing private records: there is no persisted production schema today.

## Acceptance and follow-up

Unit tests cover round trips, malformed and oversized data, duplicate IDs, cross-franchise references, cycles, unsafe URLs and stale writes. Browser transaction, spreadsheet preview, collection CRUD, film representation, D1 integration, tombstones, metadata provenance, authenticated API, actual backup restoration UI and end-to-end private access remain follow-up work. The public synthetic interface is unchanged. Existing v1 reader rejects unsupported versions rather than guessing a migration. Restore requires a validated preview and a current revision, not trusting imported revision as authority. Do not deploy or configure secrets without explicit owner approval.

## Follow-up foundation commit
Adds immutable catalogue commands, bounded CSV parsing and mapped import preview with explicit selection and duplicate rejection. Includes a proposed D1 SQL migration and a server-side revision-guarded snapshot adapter with mock tests. Neither D1 migration nor auth has been activated; XLSX parsing, UI and real D1 integration are pending. This snapshot design intentionally caps exports at 1.5 MB; larger libraries will need a reviewed partitioning migration rather than silent truncation.

## Journal interface increment
The public demo remains explicitly fictional and in memory; localhost-only ?local=1 opens an empty independent IndexedDB journal. Explicit saves use the repository revision guard and unsaved navigation warnings. The interface supports catalogue creation, renaming, season and episode additions, independent season annotations, collection creation/assignment, aggregate statistics, sorting, CSV preview and selected rows, and local JSON backup/restore. Native XLSX, deletion workflows, full film modelling, authenticated cloud transport and metadata artwork remain follow-ups. No real file input is exposed in the public demo. Browser tests verify local save/reload and demo separation.

## Private cloud implementation increment
Adds same-origin Pages API, dedicated D1 auth migration, Hugging Face OAuth state/PKCE and owner-subject verification, hashed expiring/revocable sessions, strict origin checks on mutations and client cloud repository. Private mode starts empty and requires authenticated GET before showing data. See [private setup](../PRIVATE_SETUP.md). No actual OAuth registration, D1 database, configuration or live integration tests have occurred. Rate limiting and real staging verification remain required before activation.

## Spreadsheet and database validation increment
Native XLSX uses pinned read-excel-file 9.3.20 with an authentic Node 22 npm-generated lockfile (temporary dependency resolution run 46181338632, workflow removed from PR). Import files remain local to the device; bounded ZIP preflight and worksheet dimensions restrict inputs. User selects worksheet, maps columns and reviews rows. Actual SQLite migration tests validate constraints and atomic OAuth attempt consumption; these do not prove live Cloudflare D1 acceptance. Static security headers added, live verification remains pending.

## Catalogue recovery and metadata increment
Reversible archive keeps complete franchise data and personal annotations; no irreversible deletion. Optional season formats and episode kinds support films, specials and OVAs. Manual aliases, genres, year and synopsis editing are implemented. Authenticated, user-initiated TVmaze search offers animation results only, requires a confirmed match, fills blank year/genres only, retains provider IDs and attribution. TVmaze documents CC BY-SA use (https://www.tvmaze.com/api#licensing); source data remain licensed separately from owner annotations. No automatic remote artwork or unverified provider matching. TVmaze coverage for anime and films is incomplete; broader metadata/provider evaluation remains open.

## Final review refinements
Explicit distinct season rows can be grouped under a uniquely identified franchise after preview. Season-specific ratings and status are imported independently; ambiguous/duplicate rows are blocked, never overwritten. Added compressed workbook regression, strict season format decoding and separate re-release/special statistics. Real private services still require setup and acceptance in PRIVATE_SETUP.md. The prior ADR-006 and ADR-007 proposals are superseded for this implementation only where ADR-008 explicitly records a selected approach.
