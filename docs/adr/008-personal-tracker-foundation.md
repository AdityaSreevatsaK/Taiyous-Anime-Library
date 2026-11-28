# ADR-008: Personal anime tracker foundation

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
