# Anime Library milestone roadmap

## Milestone 0: Baseline scaffold
- [x] React + TypeScript and independent repo
- [x] GitHub workflow declaration
- [x] Read-only local search
- [x] Resolve initial GitHub runner preflight failure and verify executed CI
- [x] Generate authentic Node 22 lockfile and switch to npm ci

## Milestone 1: Synthetic anime watch tracker (merged, tested and publicly previewable)
- [x] Stable IDs for anime/season/episode, specials, OVAs, ambiguous printed numbers and remasters
- [x] Explicit immutable progress transitions and unit tests
- [x] Three fictional series, multi-season details, watched toggles and status/genre/search filters
- [x] In-memory rating, comment, tags and collections
- [x] Mobile-responsive styles and visible keyboard focus
- [x] Execute Node 22 typecheck, 13 unit tests, build and 9 Chromium browser/viewport tests
- [x] Merge feature PR #2 after passing automated tests
- [x] Publish synthetic app through Cloudflare Pages Git integration at https://taiyous-anime-library.pages.dev/
- [ ] Manual assistive-technology review and owner interface acceptance

## Milestone 2: Honest persistence design
- [ ] Approve storage/auth and metadata ADRs
- [ ] Runtime import schema, quotas, error typing, revision control, backups and restores
- [ ] IndexedDB/offline caching policy and two-device conflict tests

## Milestone 3: Approved private account and catalogue
- [ ] Per-app session with server-side access checks; no shared cookie assumption
- [ ] Owner-approved metadata access with attribution and rights controls
- [ ] Private watched history and sync without forced deployment
- [ ] Verified error, loading, empty and offline states

## Milestone 4: Ecosystem and release
- [ ] Cross-app Shared Core extraction only when proven useful
- [ ] Optional parent Hub link; always standalone
- [ ] Staging, full browser/security checks, rollback and owner release approval

Only the **fictional public Cloudflare Pages UI** has been approved and deployed. Streaming, scraping, paid APIs, private user data, media assets and private cloud backend integration remain out of scope.

## Journal implementation increment (PR #7)
Implemented in branch: versioned bounded snapshots, local and D1 adapters, validated XLSX/CSV import, confirmed multi-season grouping, independent annotations, archive/restore, local and private journal interfaces, OAuth owner-only API, SQLite migration checks and TVmaze metadata lookup with explicit attribution.

Pending live staging: OAuth registration, D1 bindings and actual migration, verified owner identity, rate limiting, real two-device sync, backup/recovery, provider integration smoke tests and deployment approval. Pending product refinements: comprehensive anime-specific metadata coverage, licensed cover artwork, lawful optional links, collection rename/delete, favourites navigation and final visual acceptance.

## Independent refinements before infrastructure setup
Favourites, quick journal views, nested collection creation/rename/reparent/delete, editable season/episode metadata, bounded generation of missing numbered placeholders, watch/runtime statistics, explicit conflict recovery, application rate limits and provider-response size limits. Collection deletion preserves anime, favourites and watch history. Permanent anime deletion, external artwork, rewatch sessions, automatic provider-wide matching and live edge security remain outside this increment.
