# Architecture and ownership boundaries

The Anime Library is independent of the Novel, Manga, Movies & TV and Hub applications. No sibling credentials, storage or runtime backend are shared. The hub only links to the application.

## Current runtime

- `/` and allowlisted bookmarkable routes: the private production application, owner-authenticated Hugging Face OAuth via same-origin Cloudflare Pages Functions. The canonical versioned journal is stored in its dedicated D1 database. Cookies are secure, HttpOnly and origin-scoped. See [private setup](PRIVATE_SETUP.md).
- Local `/?local=1` and synthetic `/?demo=1`: independent development fixtures available only on the localhost development server, never in production.
- Catalogue: React/TypeScript, native opaque fragment links, continuous responsive grid/list (six desktop columns maximum), full-catalogue and advanced local search, progressive detail disclosure and explicit watching/episode semantics. Private state is loaded only after authorised API access; catalogue IDs in URL fragments are not sent to the server.
- Persistence: guarded revision writes, autosave, explicit manual save and bounded three-way reconciliation of independent concurrent edits. A visibility refresh only replaces a clean journal; conflicts preserve unsaved drafts for export or explicit reload. Edits made during a save are rebased onto its confirmed result and saved next. Only temporary failures retry automatically (four attempts, honouring `Retry-After`); conflicts and sign-in failures never do. Library requests time out after 90 seconds, including the reply body, and count as temporary failures; sign-out times out after 15 seconds. When a session ends, a clean tab clears its journal and a tab with unsaved edits keeps them. Sign-out sends other same-origin tabs a fixed `BroadcastChannel` signal containing no account or journal data. Private offline edits remain in the open tab, not a durable offline cache.
- Metadata: pinned compact reference scores, on-demand full reference, allowlisted TVmaze covers and source attribution. The scheduled GitHub workflow updates only missing approved reference links, years, artwork and linked-provider season summaries via revision-guarded checkpoints. See [ADR-010](adr/010-catalogue-enrichment.md).

## Domain invariants

Franchise, season and episode identifiers are stable and independent of display titles. Alternate titles, OVAs, specials, release numbering and re-releases are represented separately. Watching progress is a set of stable episode IDs; provider counts do not imply watched episodes. Ratings and other personal fields remain separate from provider metadata. Schema validation and snapshot size limits apply at import and save.

## Deployment and quality gates

Cloudflare Pages deploys the GitHub master branch only; preview deployments are disabled by policy. Protected master requires `quality` only. GitHub Actions checks reachable-history credentials, public build policy, locked dependencies, types, tests, builds and browser regressions. PRs verify exact-base synthetic performance and locally built UI; master pushes verify exact deployed assets, live headers and signed-out API rejection. Merge and live verification are distinct gates. See [testing](TESTING.md) and [operations](OPERATIONS.md).

## Deliberately out of scope

Media acquisition, storage, playback, shared authentication, durable private offline caching and storage migrations require separate product and security decisions. No tokens or real journal fixtures belong in public builds or test evidence.

## Authenticated editorial home
The canonical `/` route presents a curated overview of the same authenticated in-memory journal, and `/all-anime` presents its full searchable catalogue. Legacy opaque detail fragments on `/` remain compatible and canonicalise to `/anime` with a client-only ID and readable title label. OAuth return restoration supports both catalogue and title destinations. Home curation is read-only and uses bounded genuine cover candidates, actual watching status, favourites and collection/genre membership. Neither view creates a separate account, database or public catalogue.

All status shelves are fixed pathname routes. Genre, collection, search and combined filter scope are encoded in bounded URL fragments, not request paths or query strings. The title label is non-authoritative, with immutable ID resolution. Route parsing validates local destinations; OAuth only restores an allowlisted path and validated fragment. The same catalogue state is reconstructed on refresh, Back/Forward and new-tab entry.

## Security boundary
API allowlist and fetch-metadata checks reject malformed requests early; owner verification, hashed expiring sessions, Origin validation, rate limits and revision guards remain server-enforced. Explicit all-device sign-out revokes owner sessions. See [security](SECURITY.md) and [release status](RELEASE_STATUS.md). Public shell/assets are not private records. Do not mistake preview fixture interception for actual owner authentication.

## Implementation map
| Layer | Source / responsibility |
| --- | --- |
| Runtime | React 18, TypeScript 5.9, Vite 6; Node 22 quality, Node 24 scheduled enrichment; exact versions in package-lock.json |
| UI | src/App.tsx composes route, authenticated snapshot and save state; src/components owns Home, CoverImage/PosterImage, HeaderMenu/CloudConnection, AdvancedAnimeSearch, TagEditor, CollectionPicker, SeasonGuide and import/maintenance panels; styles.css, themes.css, scroll-spine.css and editorial-home.css handle layout |
| Domain | src/domain/library.ts strict v1 validation, libraryRoutes/journalEntry validated routes and OAuth return, progress/catalogueCommands immutable updates, reconcileLibrary three-way merge, advancedSearch and search pure local filters |
| Transport | CloudLibraryRepository GET/PUT /api/library (same-origin, no-store); sign-out POST endpoints; IndexedDbLibraryRepository only in explicit localhost development |
| Server | functions/api/[[path]].ts entry, src/server/animeApi.ts auth and request guards, d1LibraryRepository.ts compare-and-swap, rateLimit.ts fixed-window guards; migrations 0001–0003 |
| Import | read-excel-file 9.3.20, personalWorkbook/excelImport/csvImport/personalImport; bounded local parsing and explicit conflict review |
| Metadata | animeReference, metadata/metadataClient, seasonGuide; pinned compressed reference and TVmaze; coverQueue limits native image admission; no per-title metadata API fan-out |
| Verification | Vitest 5, Node test runner, Playwright 1.56; scripts/verify-release.mjs exact-base benchmark, verify-pages.mjs local-build or live master verification; .github/workflows/ci.yml and enrich.yml |

Advanced search is a dedicated authenticated route; the shared title query is fragment-only, remaining criteria are in component state and reset on unmount. Match any applies to optional filters only. Retired cataloguePage and CataloguePagination modules are inert compatibility paths, not active pagination. The Hub and Novel reference are navigation/design integrations only; no shared runtime dependency.
