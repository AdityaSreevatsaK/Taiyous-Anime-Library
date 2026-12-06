# Architecture and ownership boundaries

The Anime Library is independent of the Novel, Manga, Movies & TV and Hub applications. No sibling credentials, storage or runtime backend are shared. The hub only links to the application.

## Current runtime

- `/`: the sole production entry, owner-authenticated Hugging Face OAuth via same-origin Cloudflare Pages Functions. The canonical versioned journal is stored in its dedicated D1 database. Cookies are secure, HttpOnly and origin-scoped. See [private setup](PRIVATE_SETUP.md).
- Local `/?local=1` and synthetic `/?demo=1`: independent development fixtures available only on the localhost development server, never in production.
- Catalogue: React/TypeScript, native opaque fragment links, bounded card batches, full-catalogue search, progressive detail disclosure and explicit watching/episode semantics. Private state is loaded only after authorised API access; catalogue IDs in URL fragments are not sent to the server.
- Persistence: guarded revision writes, autosave and explicit manual save. A visibility refresh only replaces a clean journal; conflicts preserve unsaved drafts for export or explicit reload. Private offline edits remain in the open tab, not a durable offline cache.
- Metadata: pinned compact reference scores, on-demand full reference, allowlisted TVmaze covers and source attribution. The scheduled GitHub workflow updates only missing approved reference links, years, artwork and linked-provider season summaries via revision-guarded checkpoints. See [ADR-010](adr/010-catalogue-enrichment.md).

## Domain invariants

Franchise, season and episode identifiers are stable and independent of display titles. Alternate titles, OVAs, specials, release numbering and re-releases are represented separately. Watching progress is a set of stable episode IDs; provider counts do not imply watched episodes. Ratings and other personal fields remain separate from provider metadata. Schema validation and snapshot size limits apply at import and save.

## Deployment and quality gates

Cloudflare Pages deploys the GitHub master branch and exact PR previews. Protected master requires `quality` and `Cloudflare Pages` checks. GitHub Actions independently checks credential scans, public build policy, locked dependencies, types, tests, builds, browser regressions, synthetic performance, deployed assets and public security boundaries. A deployment may finish independently of CI, so both exact-commit checks must pass. See [testing](TESTING.md) and [operations](OPERATIONS.md).

## Deliberately out of scope

Media acquisition, storage, playback, shared authentication, durable private offline caching and storage migrations require separate product and security decisions. No tokens or real journal fixtures belong in public builds or test evidence.

## Authenticated editorial home
The canonical `/` route presents a curated overview of the same authenticated in-memory journal, and `/all-anime` presents its full searchable catalogue. Legacy opaque detail fragments on `/` remain compatible and canonicalise to `/anime` with a client-only ID and readable title label. OAuth return restoration supports both catalogue and title destinations. Home curation is read-only and uses bounded genuine cover candidates, actual watching status, favourites and collection/genre membership. Neither view creates a separate account, database or public catalogue.

All status shelves are fixed pathname routes. Genre, collection, search and combined filter scope are encoded in bounded URL fragments, not request paths or query strings. The title label is non-authoritative, with immutable ID resolution. Route parsing validates local destinations; OAuth only restores an allowlisted path and validated fragment. The same catalogue state is reconstructed on refresh, Back/Forward and new-tab entry.

## Security boundary
API allowlist and fetch-metadata checks reject malformed requests early; owner verification, hashed expiring sessions, Origin validation, rate limits and revision guards remain server-enforced. Explicit all-device sign-out revokes owner sessions. See [security](SECURITY.md) and [release status](RELEASE_STATUS.md). Public shell/assets are not private records. Do not mistake preview fixture interception for actual owner authentication.
